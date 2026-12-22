import { pool } from './database'

const platforms: Record<string,number> = {switch:130,ps5:167,steam:6}
export type Task = { platform?: string; query?: string; ids?: number[]; after?: number }
export function configured() {
  return !!(process.env.IGDB_CLIENT_ID && process.env.IGDB_CLIENT_SECRET)
}

export async function metric(name: string, value = 1) {
  await pool.query(`INSERT INTO catalog_metrics(metric,value) VALUES ($1,$2)
    ON CONFLICT(metric) DO UPDATE SET value=catalog_metrics.value+excluded.value`,[name,value])
}

const recent = new Map<string,Map<string,number>>()
function allowed(user: string, key: string) {
  const now = Date.now()
  for (const [id, keys] of recent) {
    for (const [k,t] of keys) if (t < now - 60000) keys.delete(k)
    if (!keys.size) recent.delete(id)
  }
  const keys = recent.get(user) || new Map()
  if (!keys.has(key) && keys.size >= 10) return false
  keys.set(key, now)
  recent.set(user,keys)
  return true
}

export async function enqueue(task: Task, priority = 2, user?: string) {
  if (!configured()) return 'unavailable'
  const key = JSON.stringify(task)
  if (user && !allowed(user,key)) return 'unavailable'
  const { rows } = await pool.query(`
    INSERT INTO catalog_jobs(key,payload,priority)
    SELECT $1,$2,$3 WHERE (SELECT count(*) FROM catalog_jobs WHERE state IN ('queued','running')) < 1000
    ON CONFLICT(key) DO UPDATE SET state='queued',priority=excluded.priority,attempts=0,
      due=now(),updated_at=now(),reason=null,result=null
    WHERE catalog_jobs.state IN ('empty','failed','review') AND catalog_jobs.due<=now()
    RETURNING state`, [key, task, priority])
  if (rows.length) return 'queued'
  const old = await pool.query('SELECT state FROM catalog_jobs WHERE key=$1',[key])
  await metric('merged')
  const state = old.rows[0]?.state
  return !state || state === 'failed' ? 'unavailable' : state === 'running' ? 'queued' : state
}

let token = ''
let expires = 0
const rate = Math.min(4,Math.max(1,Number(process.env.IGDB_RPS) || 3))
const concurrency = Math.min(8,Math.max(1,Math.floor(Number(process.env.IGDB_CONCURRENCY) || 2)))
const size = Math.min(500, Math.max(1, Math.floor(Number(process.env.IGDB_BATCH) || 100)))
export const batchSize = size

// All processes reserve the next slot on the same row, including token requests.
async function reserve() {
  while (true) {
    const slot = await pool.query(`UPDATE catalog_revision SET next_request=clock_timestamp()+$1*interval '1 millisecond'
      WHERE next_request<=clock_timestamp() RETURNING version`,[Math.ceil(1000/rate)])
    if (slot.rowCount) return
    const wait = await pool.query('SELECT extract(epoch from next_request-now())*1000 AS ms FROM catalog_revision')
    const ms = Number(wait.rows[0].ms)
    if (ms > 5000) throw new Retry(ms)
    await new Promise(resolve=>setTimeout(resolve,Math.max(ms,10)))
  }
}

class Retry extends Error {
  constructor(public delay:number, public status=0) { super('外部服务暂不可用') }
}
async function post(url:string,headers:Record<string,string>,body:string) {
  await reserve()
  await metric('requests')
  const response = await fetch(url,{method:'POST',headers,body,signal:AbortSignal.timeout(7500)})
  if (!response.ok) {
    if (response.status===401) expires=0
    const retry = response.headers.get('retry-after')
    let delay = retry && /^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry || '')-Date.now()
    if (response.status===429) {
      await metric('429')
      delay = Math.max(1000,delay || 0)
      await pool.query("UPDATE catalog_revision SET next_request=greatest(next_request,now()+$1*interval '1 millisecond')",[delay])
    }
    throw new Retry(delay || 0,response.status)
  }
  return response.json()
}

let authorizing: Promise<void> | undefined
async function authorize() {
  const body = new URLSearchParams({client_id:process.env.IGDB_CLIENT_ID!,client_secret:process.env.IGDB_CLIENT_SECRET!,grant_type:'client_credentials'})
  const data = await post('https://id.twitch.tv/oauth2/token',{'Content-Type':'application/x-www-form-urlencoded'},body.toString())
  if (!data.access_token || !data.expires_in) throw Error()
  token=data.access_token
  expires=Date.now() + data.expires_in*1000 - 60000
}

async function lookup(task:Task) {
  if (Date.now() >= expires) {
    authorizing ??= authorize().finally(()=>{ authorizing=undefined })
    await authorizing
  }
  const platformsFilter = task.platform ? platforms[task.platform] : '6,130,167'
  const filters = ['game_type = (0,8,9,10)','platforms = ('+platformsFilter+')']
  if (task.ids) filters.push('id = ('+task.ids.join(',')+')')
  if (task.after !== undefined) filters.push('id > '+task.after)
  const fields = task.after !== undefined ? 'name,platforms,first_release_date' :
    'name,platforms,alternative_names.name,game_localizations.name,genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,release_dates.platform,release_dates.date,release_dates.human,language_supports.language.name,language_supports.language_support_type.name,game_modes.name,external_games.uid,external_games.external_game_source,cover.image_id'
  const search = task.query ? 'search '+JSON.stringify(task.query)+'; ' : ''
  const body = search+'fields '+fields+'; where '+filters.join(' & ')+'; '+(search?'':'sort id asc; ')+'limit '+(search?10:size)+';'
  const data = await post('https://api.igdb.com/v4/games',{'Client-ID':process.env.IGDB_CLIENT_ID!,Authorization:'Bearer '+token,'Content-Type':'text/plain'},body)
  if (!Array.isArray(data) || data.some(g=>!Number.isInteger(g.id)||typeof g.name!=='string')) throw Error()
  return data
}
// A single atomic claim serializes the capacity check. The lease survives a worker crash.
export async function consume() {
  if (!configured()) return false
  const client = await pool.connect()
  let job
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(500173)')
    const claim = await client.query(`
      UPDATE catalog_jobs SET state='running',due=now()+interval '90 seconds',attempts=attempts+1
      WHERE key=(SELECT key FROM catalog_jobs WHERE state IN ('queued','running') AND due<=now()
        AND (SELECT count(*) FROM catalog_jobs WHERE state='running' AND due>now())<$1
        ORDER BY priority,due LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING key,payload,attempts,extract(epoch from now()-updated_at)*1000 AS waited`,[concurrency])
    job=claim.rows[0]
    await client.query('COMMIT')
  } catch(error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
  if (!job) return false
  await metric('wait_ms', Math.round(job.waited))
  await metric('claims')
  try {
    const rows = await lookup(job.payload)
    const state = rows.length ? 'review' : 'empty'
    const reason = !rows.length ? '无匹配' : rows.length > 1 ? '多个候选，核对平台、地区及版本' : '待人工核对中文资料与商品'
    await pool.query(`UPDATE catalog_jobs SET state=$2,result=$3,reason=$4,updated_at=now(),
      due=now()+CASE WHEN $2='empty' THEN interval '10 minutes' ELSE interval '30 days' END
      WHERE key=$1 AND attempts=$5`,[job.key,state,JSON.stringify(rows),reason,job.attempts])
  } catch(error) {
    const retry = error instanceof Retry ? error : new Retry(0)
    const failed = job.attempts >= 4 || [400,403].includes(retry.status)
    const ms = Math.max(retry.delay, failed ? 600000 : 1000*2**job.attempts + Math.random()*1000)
    await metric('errors')
    await pool.query(`UPDATE catalog_jobs SET state=$2,reason=$3,updated_at=now(),due=now()+$4*interval '1 millisecond'
      WHERE key=$1 AND attempts=$5`,[job.key,failed?'failed':'queued',retry.status?'HTTP '+retry.status:'连接或响应异常',ms,job.attempts])
  }
  return true
}

export function startWorker() {
  if (!configured()) return () => {}
  let active=0
  const timer=setInterval(()=>{
    if (active>=concurrency) return
    active++
    void consume().catch(()=>console.warn('资料队列暂不可用')).finally(()=>active--)
  },350)
  return () => clearInterval(timer)
}

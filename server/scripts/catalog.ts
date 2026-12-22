import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { readCatalog, validate, compare, type Entry } from '../src/catalog-data'
import { batchSize, configured, consume, enqueue, type Task } from '../src/catalog-jobs'
import { pool, connectDatabase, stopDatabase } from '../src/database'

const root = path.resolve(__dirname,'../..')
const master = path.join(root,'server/seed/catalog.json')
const command = process.argv[2]
const {values:args} = parseArgs({args:process.argv.slice(3),options:{
  input:{type:'string'},output:{type:'string'},platform:{type:'string'},after:{type:'string'},queue:{type:'boolean'},
}})
const platforms = ['switch','ps5','steam']
const json = (data: unknown) => JSON.stringify(data,null,2)+'\n'

function csv(input: string) {
  let quoted=false, field='', row:string[]=[]
  const lines:string[][]=[]
  for (let i=0;i<input.length;i++) {
    const c=input[i]
    if (c==='"') {
      if (quoted && input[i+1]==='"') {field+='"';i++}
      else quoted=!quoted
    } else if (!quoted && (c===',' || c==='\n')) {
      row.push(field.trim())
      field=''
      if (c==='\n') {
        if (row.some(Boolean)) lines.push(row)
        row=[]
      }
    } else field+=c
  }
  const header=lines.shift()
  const allowed='platform title editionId originalTitle igdbId storeId region storeUrl'.split(' ')
  if (quoted || !lines.length || !header?.includes('title') || !header.includes('platform') ||
      new Set(header).size!==header.length || header.some(k=>!allowed.includes(k))) throw Error('CSV 表头或内容无效')
  return lines.map(line=>{
    if (line.length!==header.length) throw Error('CSV 列数不符')
    return Object.fromEntries(header.map((key,i)=>[key,line[i]]).filter(pair=>pair[1])) as Record<string,string>
  })
}

async function fetchBatch(base:Entry[]) {
  const batch=Date.now().toString()
  const target=path.resolve(args.output || path.join(root,'server/catalog.local/'+batch+'.json'))
  if (fs.existsSync(target)) throw Error('请使用新的输出文件')
  const tasks:Task[]=[]
  const ids=new Set<number>()
  const candidates:unknown[]=[]
  const seen=new Set()
  if (args.input) {
    for (const item of csv(fs.readFileSync(args.input,'utf8').trim()+'\n')) {
      const old=base.find(r=>r.id===item.editionId)
      const source={...old?.details,originalTitle:old?.originalTitle,...item}
      const {platform,title,igdbId,editionId,originalTitle,storeId}=source
      const key=editionId || platform+':'+(storeId || originalTitle || title)
      let reason='待核对版本、中文简介和封面'
      if (!platforms.includes(platform) || !title || (editionId && !old) ||
          (igdbId && (!/^[1-9]\d*$/.test(igdbId) || !Number.isSafeInteger(+igdbId)))) reason='编号、平台或名称无效'
      else if (seen.has(key)) reason='重复行'
      else if (old && (old.platform!==platform || old.title!==title || (old.details.storeId && old.details.storeId!==storeId))) reason='原记录冲突'
      else {
        if (platform==='steam' && !storeId) reason='需要 Steam AppID，不能只凭 PC 发行'
        if (igdbId) ids.add(+igdbId)
        else tasks.push({platform,query:(originalTitle || title).toLowerCase()})
      }
      seen.add(key)
      candidates.push({source,reason})
    }
    const sorted=[...ids].sort((a,b)=>a-b)
    for (let i=0;i<sorted.length;i+=batchSize) tasks.push({ids:sorted.slice(i,i+batchSize)})
  } else if (args.platform && platforms.includes(args.platform) && /^\d+$/.test(args.after || '0')) {
    tasks.push({platform:args.platform,after:Number(args.after || 0)})
  } else if (!args.queue) throw Error('指定 --input、--platform 或 --queue')

  const results:unknown[]=[]
  function save() {
    fs.mkdirSync(path.dirname(target),{recursive:true})
    fs.writeFileSync(target,json({batch,candidates,tasks,results}))
  }
  save()
  if (args.queue || configured()) {
    await connectDatabase()
    if (args.queue) {
      results.push(...(await pool.query('SELECT payload,state,reason,result,due FROM catalog_jobs ORDER BY updated_at DESC')).rows)
    } else {
      for (const task of new Map(tasks.map(t=>[JSON.stringify(t),t])).values()) {
        await enqueue(task)
        for (;;) {
          const {rows}=await pool.query('SELECT payload,state,reason,result,due FROM catalog_jobs WHERE key=$1',[JSON.stringify(task)])
          const job=rows[0]
          if (!job || !['running','queued'].includes(job.state) || (job.state==='queued' && job.due.getTime()>Date.now()+5000)) {
            results.push(job || {task,reason:'队列已满或目录已更新'})
            if (task.after!==undefined && job?.result?.length) console.log('下页 --after',job.result.at(-1).id)
            save()
            break
          }
          if (!await consume()) await new Promise(resolve=>setTimeout(resolve,350))
        }
      }
    }
  } else console.log('离线整理，未连接 IGDB')
  save()
  console.log('待审批次',target)
}
async function main() {
  const base=readCatalog(master)
  if (command==='fetch') return fetchBatch(base)
  const incoming=args.input ? readCatalog(args.input) : base
  const merged=new Map(base.map(r=>[r.id,r]))
  const diff=incoming.map(r=>{
    const prev=merged.get(r.id)
    if (!prev && r.status==='archived') throw Error('未知停用编号 '+r.id)
    const action=compare(prev,r)
    merged.set(r.id,r)
    return {id:r.id,platform:r.platform,action}
  })
  const all=validate([...merged.values()].sort((a,b)=>a.id.localeCompare(b.id,'en')))
  for (const r of all) {
    if (r.status!=='active') continue
    if (r.coverImage.startsWith('/')) {
      const bytes=fs.readFileSync(path.join(root,'src',r.coverImage))
      const img=bytes[0]===137 ? require('pngjs').PNG.sync.read(bytes) : require('jpeg-js').decode(bytes)
      if (!img.width || img.width>img.height) throw Error('检查封面方向 '+r.id)
    } else if (!r.coverImage) console.log(r.id,r.details.coverSource)
    else console.log('需人工验证 HTTPS 图片与授权',r.id)
  }
  console.table(diff)
  for (const p of platforms) {
    const n=all.filter(r=>r.platform===p && r.status==='active').length
    console.log(p,'有效',n,'缺口',Math.max(0,15-n))
  }
  if (command==='check') return
  if (command!=='export') throw Error('命令无效')
  const legacy=all.filter(r=>/^db-(sw|ps|st)-(0[1-9]|10)$/.test(r.id) && r.status==='active')
    .map(({id,title,platform,coverColor,coverImage})=>({id,title,platform,coverColor,coverImage}))
  const file=path.join(root,'src/data/game-catalog.ts')
  fs.writeFileSync(file,`// 由 catalog:export 生成，仅用于旧缓存的封面匹配。
import { CURRENT_PLAYER_ID, type Game } from '../types/catalog'

const entries = ${json(legacy).trim()} as const

export const catalogGames: Game[] = entries.map(entry => ({
  ...entry, playerId: CURRENT_PLAYER_ID, status: 'backlog', note: '', journal: [],
  onShelf: false, shelfAt: 0, summary: '', tags: [],
}))
`)
  fs.writeFileSync(master,json(all))
}

main().catch(error=>{
  console.error(error.message)
  process.exitCode=1
}).finally(stopDatabase)

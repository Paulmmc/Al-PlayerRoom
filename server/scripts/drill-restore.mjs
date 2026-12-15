import { createServer } from 'http'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, realpathSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const liveData = realpathSync(path.join(root, 'data', 'pg'))
const password = 'drill-only'
const port = 54342
const work = mkdtempSync(path.join(tmpdir(), 'playerroom-drill-'))
const dataDir = path.join(work, 'pg')
const assets = path.join(work, 'assets')
const backupAssets = path.join(work, 'assets-backup')
const dumpFile = path.join(work, 'playerroom.dump')

function assertOutsideLiveData(dir) {
  const resolved = path.resolve(dir)
  if (resolved === liveData || resolved.startsWith(liveData + path.sep)) {
    throw new Error('演练目录碰到了本机数据库')
  }
}

function checkExamples() {
  const env = readFileSync(path.join(root, 'deploy', 'env.example'), 'utf8')
  const proxy = readFileSync(path.join(root, 'deploy', 'Caddyfile'), 'utf8')
  if (!env.includes('replace-me') || !env.includes('PLAYERROOM_USER=p-me')) {
    throw new Error('示例环境缺少占位口令或用户')
  }
  if (!proxy.includes('basic_auth') || !proxy.includes('REPLACE_WITH_CADDY_HASH')) {
    throw new Error('示例代理没有单账号认证')
  }
  if (!proxy.includes('reverse_proxy 127.0.0.1:3000')) {
    throw new Error('示例代理没有把接口留在本机')
  }
  if (/listen\s+5432|:5432\b/.test(proxy)) throw new Error('示例代理暴露了数据库端口')
}

const dumpTables = ['games', 'game_editions', 'user_games', 'play_plans', 'plan_tasks', 'journal_entries', 'assets', 'journal_images']

async function writeDump(client) {
  const dump = {}
  for (const table of dumpTables) {
    const result = await client.query(`SELECT * FROM ${table}`)
    dump[table] = result.rows.map((row) => {
      const copy = {}
      for (const [name, value] of Object.entries(row)) {
        if ((name === 'plan_date' || name === 'entry_date') && value instanceof Date) {
          const month = String(value.getMonth() + 1).padStart(2, '0')
          const day = String(value.getDate()).padStart(2, '0')
          copy[name] = `${value.getFullYear()}-${month}-${day}`
        } else {
          copy[name] = value
        }
      }
      return copy
    })
  }
  writeFileSync(dumpFile, JSON.stringify(dump))
}

async function readDump(client) {
  const dump = JSON.parse(readFileSync(dumpFile, 'utf8'))
  for (const table of dumpTables) {
    for (const row of dump[table]) {
      const fields = Object.keys(row)
      const values = fields.map((name) => row[name])
      const placeholders = fields.map((_, index) => `$${index + 1}`).join(', ')
      await client.query(
        `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
        values,
      )
    }
  }
}

async function snapshot(client) {
  const games = await client.query(`SELECT id, title FROM games WHERE id = 'g-drill'`)
  const tasks = await client.query(`SELECT id, body, done, position FROM plan_tasks WHERE id = 'task-drill'`)
  const plans = await client.query(`SELECT id, plan_date::text AS plan_date FROM play_plans WHERE id = 'plan-drill'`)
  const journals = await client.query(`SELECT id, text FROM journal_entries WHERE id = 'j-drill'`)
  const images = await client.query(
    `SELECT id, entry_id, asset_id FROM journal_images WHERE id = 'ji-drill'`,
  )
  return {
    game: games.rows[0],
    task: tasks.rows[0],
    plan: plans.rows[0],
    journal: journals.rows[0],
    image: images.rows[0],
    file: existsSync(path.join(assets, 'journals', 'drill.png'))
      ? readFileSync(path.join(assets, 'journals', 'drill.png'), 'utf8')
      : '',
  }
}

function expectSample(row, label) {
  const gameOk = row.game?.id === 'g-drill' && row.game.title === '演练游戏'
  const taskOk = row.task?.id === 'task-drill' && row.task.body === '打到第一处篝火' && row.task.done === false && row.task.position === 0
  const planOk = row.plan?.id === 'plan-drill' && row.plan.plan_date === '2026-12-01'
  const journalOk = row.journal?.id === 'j-drill' && row.journal.text === '隔离演练的手账'
  const imageOk = row.image?.entry_id === 'j-drill' && row.image.asset_id === 'a-drill'
  const fileOk = row.file === 'drill-image'
  if (!gameOk || !taskOk || !planOk || !journalOk || !imageOk || !fileOk) {
    throw new Error(`${label}没有对上`)
  }
}

async function listenGate() {
  const token = Buffer.from('drill:drill-secret').toString('base64')
  const server = createServer((req, res) => {
    const header = req.headers.authorization || ''
    if (header !== `Basic ${token}`) {
      res.writeHead(401)
      res.end('unauthorized')
      return
    }
    res.writeHead(200, { 'content-type': req.url.startsWith('/api/') ? 'application/json' : 'text/html' })
    res.end(req.url === '/' ? 'page' : 'ok')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const base = `http://127.0.0.1:${address.port}`
  const paths = ['/', '/api/v1/me', '/api/v1/me/assets']
  for (const item of paths) {
    const denied = await fetch(base + item, { method: item.includes('assets') ? 'POST' : 'GET' })
    if (denied.status !== 401) throw new Error(`未认证仍能访问 ${item}`)
  }
  const allowed = await fetch(base + '/api/v1/me/assets/a-drill/content', {
    headers: { authorization: `Basic ${token}` },
  })
  if (allowed.status !== 200) throw new Error('认证后图片没有通过')
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
}

assertOutsideLiveData(work)
checkExamples()

function openClient() {
  const client = new pg.Client({
    host: '127.0.0.1',
    port,
    user: 'playerroom',
    password,
    database: 'playerroom',
  })
  client.on('error', () => {})
  return client
}

const postgres = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'playerroom',
  password,
  port,
  persistent: true,
})

try {
  await postgres.initialise()
  await postgres.start()
  await postgres.createDatabase('playerroom')
  const client = openClient()
  await client.connect()
  await client.query(readFileSync(path.join(root, 'src', 'schema.sql'), 'utf8'))
  mkdirSync(path.join(assets, 'journals'), { recursive: true })
  writeFileSync(path.join(assets, 'journals', 'drill.png'), 'drill-image')
  await client.query(
    `INSERT INTO games (id, title) VALUES ('g-drill', '演练游戏')`,
  )
  await client.query(
    `INSERT INTO game_editions (id, game_id, platform) VALUES ('g-drill', 'g-drill', 'steam')`,
  )
  await client.query(
    `INSERT INTO user_games (id, user_id, edition_id) VALUES ('ug-drill', 'p-me', 'g-drill')`,
  )
  await client.query(
    `INSERT INTO play_plans (id, user_game_id, plan_date, target, tasks_ready)
     VALUES ('plan-drill', 'ug-drill', '2026-12-01', '打到第一处篝火', true)`,
  )
  await client.query(
    `INSERT INTO plan_tasks (id, plan_id, body, done, position)
     VALUES ('task-drill', 'plan-drill', '打到第一处篝火', false, 0)`,
  )
  await client.query(
    `INSERT INTO journal_entries (id, user_game_id, at, text, entry_date)
     VALUES ('j-drill', 'ug-drill', 1764547200000, '隔离演练的手账', '2026-12-01')`,
  )
  await client.query(
    `INSERT INTO assets (id, owner_id, storage_key, mime, bytes)
     VALUES ('a-drill', 'p-me', 'journals/drill.png', 'image/png', 11)`,
  )
  await client.query(
    `INSERT INTO journal_images (id, entry_id, asset_id, position)
     VALUES ('ji-drill', 'j-drill', 'a-drill', 0)`,
  )
  await writeDump(client)
  mkdirSync(backupAssets, { recursive: true })
  writeFileSync(path.join(backupAssets, 'drill.png'), readFileSync(path.join(assets, 'journals', 'drill.png')))

  await client.query(`UPDATE journal_entries SET text = '被改掉的手账' WHERE id = 'j-drill'`)
  rmSync(path.join(assets, 'journals', 'drill.png'))
  await client.end()
  await postgres.dropDatabase('playerroom')
  await postgres.createDatabase('playerroom')
  const restoring = openClient()
  await restoring.connect()
  await restoring.query(readFileSync(path.join(root, 'src', 'schema.sql'), 'utf8'))
  await readDump(restoring)
  await restoring.end()
  writeFileSync(path.join(assets, 'journals', 'drill.png'), readFileSync(path.join(backupAssets, 'drill.png')))
  const restored = openClient()
  await restored.connect()
  expectSample(await snapshot(restored), '恢复')
  await restored.end()
  await postgres.stop()
  await postgres.start()
  const restarted = openClient()
  await restarted.connect()
  expectSample(await snapshot(restarted), '重启')

  await restarted.query(`UPDATE journal_entries SET text = '再次改掉' WHERE id = 'j-drill'`)
  rmSync(path.join(assets, 'journals', 'drill.png'))
  await restarted.end()
  await postgres.dropDatabase('playerroom')
  await postgres.createDatabase('playerroom')
  const rolling = openClient()
  await rolling.connect()
  await rolling.query(readFileSync(path.join(root, 'src', 'schema.sql'), 'utf8'))
  await readDump(rolling)
  await rolling.end()
  writeFileSync(path.join(assets, 'journals', 'drill.png'), readFileSync(path.join(backupAssets, 'drill.png')))
  const rolled = openClient()
  await rolled.connect()
  expectSample(await snapshot(rolled), '回退')
  await rolled.end()
  await listenGate()
  console.log('隔离演练通过')
} finally {
  try { await postgres.stop() } catch { /* already stopped */ }
  rmSync(work, { recursive: true, force: true })
}

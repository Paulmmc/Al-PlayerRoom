import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { crc32, deflateSync } from 'zlib'
import pg from 'pg'

const USER = 'p-demo'
const root = path.join(import.meta.dirname, '..')
const assetFile = path.join(root, 'data', 'assets', 'journals', 'demo-dusk.png')

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([length, body, sum])
}

function duskPng(width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < width; x += 1) {
      const t = y / height
      const sun = Math.hypot(x - width * 0.72, y - height * 0.38)
      const glow = Math.max(0, 1 - sun / (width * 0.22))
      const i = row + 1 + x * 3
      raw[i] = Math.min(255, Math.round(40 + t * 150 + glow * 180))
      raw[i + 1] = Math.min(255, Math.round(48 + (1 - t) * 40 + glow * 90))
      raw[i + 2] = Math.min(255, Math.round(90 + (1 - t) * 80))
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const png = duskPng(320, 180)
mkdirSync(path.dirname(assetFile), { recursive: true })
writeFileSync(assetFile, png)

const client = new pg.Client({
  host: '127.0.0.1',
  port: 54329,
  user: 'playerroom',
  password: 'playerroom',
  database: 'playerroom',
})
await client.connect()

const TODAY = '2026-12-14'
const library = [
  { id: 'demo-sw-sekiro', edition: 'db-st-06', until: '2026-06-28', note: '苇名已经打穿', title: '只狼：影逝二度' },
  { id: 'demo-sw-cells', edition: 'db-sw-05', until: '2026-12-07', note: '连着打了好几层', title: '死亡细胞' },
  { id: 'demo-ps-bg3', edition: 'db-ps-10', until: '2026-12-10', note: '营地阵容定下来了', title: '博德之门3' },
  { id: 'demo-ps-tsushima', edition: 'db-ps-03', until: '2026-12-31', note: '还在第一条路上', title: '对马岛之魂' },
  { id: 'demo-st-witcher', edition: 'db-st-02', until: '2026-12-31', note: '男爵线刚收尾', title: '巫师3：狂猎' },
  { id: 'demo-sw-zelda', edition: 'g-zelda-totk', until: '2026-12-31', note: '北边的神庙还在清', title: '塞尔达传说：王国之泪' },
  { id: 'demo-st-hades', edition: 'db-st-09', until: '2026-12-31', note: '想再冲一局', title: '哈迪斯' },
  { id: 'demo-sw-celeste', edition: 'db-sw-04', until: '2026-12-31', note: '卡在第七章', title: '蔚蓝' },
]
const goals = {
  'demo-sw-sekiro': ['把这条路打通', '记住这一刀的时机', '打倒面前这个人'],
  'demo-sw-cells': ['再往下走一层', '把盾用熟', '不掉回起点'],
  'demo-ps-bg3': ['把主线往前推一段', '排好营地站位', '和同伴说完这段对话'],
  'demo-ps-tsushima': ['沿着第一条路往前', '找一处温泉', '清掉路边的营地'],
  'demo-st-witcher': ['接着做委托', '打完眼前这段', '整理背包里的药'],
  'demo-sw-zelda': ['清掉一座神庙', '找一处龙素材', '把地图再点亮一块'],
  'demo-st-hades': ['再冲过一关', '换一套祝福试试', '打到老板面前'],
  'demo-sw-celeste': ['把这一屏过了', '少死两次', '找到那颗草莓'],
}
const sealDay = {
  '2026-06-28': 'demo-sw-sekiro',
  '2026-12-07': 'demo-sw-cells',
  '2026-12-10': 'demo-ps-bg3',
}
const lines = [
  (title, month) => `${month}月又打开《${title}》，比上次顺一些。`,
  (title, month) => `今晚《${title}》打到一个新地方，先记在${month}月。`,
  (title, month) => `${month}月这局《${title}》中途停过一次，后来还是过了。`,
  (title, month) => `把《${title}》的这一段打完，${month}月就到这里。`,
]

function hash(text) {
  let value = 2166136261
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619)
  return value >>> 0
}
function shiftDay(iso, offset) {
  const [year, month, day] = iso.split('-').map((part) => Number(part))
  const date = new Date(Date.UTC(year, month - 1, day + offset))
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${date.getUTCFullYear()}-${m}-${d}`
}
function weekday(iso) {
  const [year, month, day] = iso.split('-').map((part) => Number(part))
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}
function openOn(day) {
  return library.filter((game) => day <= game.until)
}
function choose(day, count, prefer) {
  const pool = openOn(day)
  const chosen = []
  for (const id of prefer) {
    if (chosen.length >= count) break
    if (pool.some((game) => game.id === id)) chosen.push(id)
  }
  let step = 0
  while (chosen.length < count && step < pool.length * 2) {
    const id = pool[(hash(day) + step) % pool.length].id
    if (!chosen.includes(id)) chosen.push(id)
    step += 1
  }
  return chosen
}
function makePlan(gameId, day, played, taskCount, done) {
  const bank = goals[gameId]
  const start = hash(`${gameId}${day}`) % bank.length
  const tasks = []
  for (let index = 0; index < taskCount; index += 1) tasks.push(bank[(start + index) % bank.length])
  return [`demo-plan-${gameId}-${day}`, gameId, day, played, tasks, done]
}

const games = library.map((game) => [
  game.id,
  game.edition,
  game.until < '2026-12-31',
  game.until < '2026-12-31' ? Date.parse(`${game.until}T18:00:00+08:00`) : 0,
  game.note,
])
const plans = []
const journals = []
const photos = []
for (let day = '2026-06-01'; day <= '2026-12-31'; day = shiftDay(day, 1)) {
  if (day === TODAY) {
    plans.push(['demo-plan-demo-ps-tsushima-2026-12-14', 'demo-ps-tsushima', day, false, ['沿着第一条路走到村口', '找一处温泉'], []])
    plans.push(['demo-plan-demo-st-witcher-2026-12-14', 'demo-st-witcher', day, true, ['打完男爵线', '动身去史凯利格'], [0]])
    plans.push(['demo-plan-demo-sw-zelda-2026-12-14', 'demo-sw-zelda', day, true, ['清掉北边三座神庙', '捡一份龙素材'], [0, 1]])
    journals.push(['demo-journal-demo-sw-zelda-2026-12-14', 'demo-sw-zelda', day, 'progress', false, '今天把北边三座神庙清完，龙素材也捡到了。'])
    continue
  }
  const week = weekday(day)
  const rhythm = week === 1 || week === 4 || week === 6
  const forced = sealDay[day]
  if (!rhythm && !forced) continue
  const prefer = forced ? [forced] : []
  const picked = rhythm ? choose(day, week === 6 ? 2 : 1, prefer) : []
  if (forced && !picked.includes(forced)) picked.push(forced)
  const future = day > TODAY
  const secondMonday = week === 1 && day.slice(8, 10) >= '08' && day.slice(8, 10) <= '14'
  const played = !future && !secondMonday
  const taskCount = week === 6 ? 3 : 2
  const done = played ? Array.from({ length: taskCount }, (_, index) => index) : []
  for (const gameId of picked) plans.push(makePlan(gameId, day, played, taskCount, done))
  if (!played) continue
  const game = library.find((item) => item.id === picked[0])
  const month = Number(day.slice(5, 7))
  const photo = (week === 6 && Number(day.slice(8, 10)) <= 7 && [7, 9, 11].includes(month)) || day === '2026-12-10'
  const completion = Boolean(forced)
  const kind = completion ? 'completion' : photo ? 'screenshot' : week === 6 ? 'progress' : 'note'
  const text = completion
    ? `《${game.title}》这段先收到这里。${month}月的进度就停在这一页。`
    : lines[hash(day) % lines.length](game.title, month)
  const id = `demo-journal-${game.id}-${day}`
  journals.push([id, game.id, day, kind, completion || photo || week === 6, text])
  if (photo) photos.push([`demo-img-${id}`, id])
}

try {
  await client.query('BEGIN')
  await client.query(
    `INSERT INTO users (id, nickname, bio, timezone)
     VALUES ($1, '林夏', '把没打完的游戏慢慢收进回忆', 'Asia/Shanghai')
     ON CONFLICT (id) DO UPDATE SET nickname = EXCLUDED.nickname, bio = EXCLUDED.bio`,
    [USER],
  )
  await client.query(
    `DELETE FROM journal_images WHERE entry_id IN (
       SELECT e.id FROM journal_entries e JOIN user_games ug ON ug.id = e.user_game_id WHERE ug.user_id = $1
     )`,
    [USER],
  )
  await client.query(
    `DELETE FROM journal_entries WHERE user_game_id IN (SELECT id FROM user_games WHERE user_id = $1)`,
    [USER],
  )
  await client.query(`DELETE FROM assets WHERE owner_id = $1`, [USER])
  await client.query(
    `DELETE FROM plan_tasks WHERE plan_id IN (
       SELECT p.id FROM play_plans p JOIN user_games ug ON ug.id = p.user_game_id WHERE ug.user_id = $1
     )`,
    [USER],
  )
  await client.query(
    `DELETE FROM play_plans WHERE user_game_id IN (SELECT id FROM user_games WHERE user_id = $1)`,
    [USER],
  )
  await client.query(`DELETE FROM user_games WHERE user_id = $1`, [USER])

  for (const [id, editionId, onShelf, shelfAt, note] of games) {
    await client.query(
      `INSERT INTO user_games (id, user_id, edition_id, note, on_shelf, shelf_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, USER, editionId, note, onShelf, shelfAt],
    )
  }
  for (const [id, gameId, day, played, tasks, done] of plans) {
    await client.query(
      `INSERT INTO play_plans (id, user_game_id, plan_date, played, target, tasks_ready)
       VALUES ($1, $2, $3, $4, '', true)`,
      [id, gameId, day, played],
    )
    for (let index = 0; index < tasks.length; index += 1) {
      await client.query(
        `INSERT INTO plan_tasks (id, plan_id, body, done, position) VALUES ($1, $2, $3, $4, $5)`,
        [`${id}-t${index}`, id, tasks[index], done.includes(index), index],
      )
    }
  }
  for (const [id, gameId, day, kind, featured, text] of journals) {
    const at = Date.parse(`${day}T20:00:00+08:00`)
    await client.query(
      `INSERT INTO journal_entries (id, user_game_id, at, text, entry_date, kind, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, gameId, at, text, day, kind, featured],
    )
  }
  await client.query(
    `INSERT INTO assets (id, owner_id, storage_key, mime, bytes, width, height)
     VALUES ('demo-asset-dusk', $1, 'journals/demo-dusk.png', 'image/png', $2, 320, 180)`,
    [USER, png.length],
  )
  for (const [id, entryId] of photos) {
    await client.query(
      `INSERT INTO journal_images (id, entry_id, asset_id, position)
       VALUES ($1, $2, 'demo-asset-dusk', 0)`,
      [id, entryId],
    )
  }
  await client.query('COMMIT')
  const months = {}
  for (const plan of plans) months[plan[2].slice(0, 7)] = (months[plan[2].slice(0, 7)] || 0) + 1
  console.log(`seeded ${USER}: ${games.length} games, ${plans.length} plans, ${journals.length} journals, ${photos.length} photos`)
  console.log(months)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  await client.end()
}

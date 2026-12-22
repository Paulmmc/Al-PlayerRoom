import { enqueue, metric } from './catalog-jobs'
import { randomUUID } from 'crypto'
import { currentUser } from './actor'
import { pool } from './database'
import { ApiError } from './errors'
import { recentForGames } from './journal'

export { ApiError }

const TARGET_LIMIT = 80

export function shanghaiDate(at: number) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(at))
}

export function shanghaiMidnight(date: string) {
  return new Date(`${date}T00:00:00+08:00`).getTime()
}

export function cleanTarget(value: unknown) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  return Array.from(trimmed).slice(0, TARGET_LIMIT).join('')
}

type OwnedRow = {
  id: string
  edition_id: string
  title: string
  summary: string
  tags: string[]
  platform: string
  original_title: string
  aliases: string[]
  details: Record<string,string>
  cover_path: string
  cover_color: string
  status: string
  note: string
  on_shelf: boolean
  shelf_at: string
  version: number
}

async function plansOf(gameIds: string[]) {
  const result = await pool.query(
    `SELECT id, user_game_id, plan_date::text, played, version FROM play_plans
     WHERE user_game_id = ANY($1::text[]) AND removed_at IS NULL`,
    [gameIds],
  )
  const ids = result.rows.map((row) => row.id)
  const taskRows = ids.length
    ? await pool.query(
      `SELECT id, plan_id, body, done FROM plan_tasks WHERE plan_id = ANY($1::text[]) ORDER BY position, id`,
      [ids],
    )
    : { rows: [] }
  const grouped = new Map<string, { id: string; text: string; done: boolean }[]>()
  for (const row of taskRows.rows) {
    const list = grouped.get(row.plan_id) ?? []
    list.push({ id: row.id, text: row.body, done: row.done })
    grouped.set(row.plan_id, list)
  }
  const plans = result.rows.map((row) => ({
    id: row.id,
    at: shanghaiMidnight(row.plan_date),
    played: row.played,
    version: row.version,
    tasks: grouped.get(row.id) ?? [],
  }))
  const byGame = new Map<string, typeof plans>()
  result.rows.forEach((row, index) => {
    const list = byGame.get(row.user_game_id) ?? []
    list.push(plans[index])
    byGame.set(row.user_game_id, list)
  })
  return byGame
}

async function hydrate(rows: OwnedRow[]) {
  if (!rows.length) return []
  const ids = rows.map(row => row.id)
  const [plans, journals] = await Promise.all([plansOf(ids), recentForGames(ids)])
  return rows.map(row => ({
    id: row.id,
    editionId: row.edition_id,
    title: row.title,
    summary: row.summary,
    tags: row.tags,
    platform: row.platform,
    playerId: currentUser(),
    originalTitle: row.original_title,
    aliases: row.aliases,
    details: row.details,
    coverImage: row.cover_path,
    coverColor: row.cover_color,
    status: row.status,
    note: row.note,
    onShelf: row.on_shelf,
    shelfAt: Number(row.shelf_at),
    version: row.version,
    journal: journals.get(row.id) ?? [],
    plans: plans.get(row.id) ?? [],
  }))
}

const OWNED_SQL = `
  SELECT ug.id, ug.edition_id, g.title, g.original_title, g.aliases, e.details, g.summary, g.tags, e.platform, e.cover_path, e.cover_color,
         ug.status, ug.note, ug.on_shelf, ug.shelf_at, ug.version
  FROM user_games ug
  JOIN game_editions e ON e.id = ug.edition_id
  JOIN games g ON g.id = e.game_id
  WHERE ug.user_id = $1 AND ug.removed_at IS NULL`

export async function listOwned() {
  const result = await pool.query(`${OWNED_SQL} ORDER BY g.title`, [currentUser()])
  return hydrate(result.rows)
}

export async function getOwned(id: string) {
  const result = await pool.query(`${OWNED_SQL} AND ug.id = $2`, [currentUser(), id])
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
  return (await hydrate(result.rows))[0]
}

function editionItem(row: {
  edition_id: string
  game_id: string
  title: string
  summary: string
  tags: string[]
  platform: string
  original_title: string
  aliases: string[]
  details: Record<string,string>
  cover_path: string
  cover_color: string
  status: string
  owned: boolean
  user_game_id: string | null
}) {
  return {
    gameId: row.game_id,
    editionId: row.edition_id,
    title: row.title,
    summary: row.summary,
    tags: row.tags,
    platform: row.platform,
    originalTitle: row.original_title,
    aliases: row.aliases,
    details: row.details,
    coverImage: row.cover_path,
    coverColor: row.cover_color,
    status: row.status,
    owned: row.owned,
    userGameId: row.owned ? row.user_game_id : null,
  }
}

export async function searchCatalog(platform?: string, q?: string, cursor?: string, pageSize = 20, discover = false) {
  if ((platform && !['steam','ps5','switch'].includes(platform)) ||
      (q != null && (typeof q !== 'string' || q.length > 120)) || (cursor && cursor.length > 1024)) {
    throw new ApiError(400,'invalid','搜索条件无效')
  }
  const size = Math.min(20, Math.max(1, Math.floor(pageSize || 20)))
  const term = (q || '').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
  let title = null, id = null
  if (cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
      if (typeof parsed.title !== 'string' || typeof parsed.id !== 'string') throw Error()
      title = parsed.title
      id = parsed.id
    } catch {
      throw new ApiError(400, 'invalid', '分页位置无效')
    }
  }
  const key = JSON.stringify(['zh-CN','all-regions','title',platform || null, term, title, id, size])
  const cached = await pool.query(`SELECT p.ids,p.next_cursor FROM catalog_revision v
    JOIN catalog_pages p ON p.version=v.version WHERE p.key=$1 AND p.expires_at>now()`,[key])
  let page = cached.rows[0]
  if (!page) {
    const result = await pool.query(`
      SELECT v.version,h.id,h.title FROM catalog_revision v LEFT JOIN LATERAL (
        SELECT e.id,g.title FROM game_editions e JOIN games g ON g.id=e.game_id
        WHERE e.status='active' AND ($1::text IS NULL OR e.platform=$1)
          AND ($2='' OR strpos(lower(concat_ws(' ',g.title,g.original_title,array_to_string(g.aliases,' '))),$2)>0)
          AND ($3::text IS NULL OR (g.title,e.id)>($3,$4))
        ORDER BY g.title,e.id LIMIT $5
      ) h ON true ORDER BY h.title,h.id`,[platform || null,term,title,id,size+1])
    const hits = result.rows.slice(0,size).filter(r=>r.id)
    const last = hits.at(-1)
    page = {ids:hits.map(r=>r.id),next_cursor:result.rows.length>size ?
      Buffer.from(JSON.stringify({title:last.title,id:last.id})).toString('base64url') : null}
    await pool.query(`INSERT INTO catalog_pages(key,version,ids,next_cursor,expires_at)
      VALUES($1,$2,$3,$4,now()+interval '24 hours') ON CONFLICT(key) DO UPDATE
      SET version=excluded.version,ids=excluded.ids,next_cursor=excluded.next_cursor,expires_at=excluded.expires_at
      WHERE catalog_pages.version<=excluded.version`,[key,result.rows[0].version,page.ids,page.next_cursor])
    await pool.query('DELETE FROM catalog_pages WHERE expires_at<=now()')
  }
  await metric(page === cached.rows[0] ? 'hits' : 'misses')
  const result = await pool.query(`
    SELECT e.id AS edition_id,g.id AS game_id,g.title,g.original_title,g.aliases,e.details,g.summary,g.tags,
      e.platform,e.cover_path,e.cover_color,e.status,ug.id AS user_game_id
    FROM game_editions e JOIN games g ON g.id=e.game_id
    LEFT JOIN user_games ug ON ug.edition_id=e.id AND ug.user_id=$1 AND ug.removed_at IS NULL
    WHERE e.id=ANY($2::text[]) AND e.status='active' ORDER BY array_position($2::text[],e.id)`,[currentUser(),page.ids])
  const items = result.rows.map(row=>editionItem({...row,owned:!!row.user_game_id}))
  const discovery = discover && !cursor && term && !items.length
    ? await enqueue({platform:platform || undefined,query:term},0,currentUser()).catch(()=>'unavailable')
    : undefined
  return { items, nextCursor:page.next_cursor, discovery }
}

export async function getEdition(editionId: string) {
  const result = await pool.query(
    `SELECT e.id AS edition_id, g.id AS game_id, g.title, g.original_title, g.aliases, e.details, g.summary, g.tags, e.platform,
            e.cover_path, e.cover_color, e.status, coalesce(e.checked_at, 'epoch') < now()-interval '30 days' AS stale, ug.id AS user_game_id
     FROM game_editions e
     JOIN games g ON g.id = e.game_id
     LEFT JOIN user_games ug ON ug.edition_id = e.id AND ug.user_id = $1 AND ug.removed_at IS NULL
     WHERE e.id = $2`,
    [currentUser(), editionId],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
  const row = result.rows[0]
  if (row.stale && row.status === 'active') {
    const task = row.details.igdbId ? {ids:[Number(row.details.igdbId)]}
      : {platform:row.platform,query:(row.original_title || row.title).toLowerCase()}
    await enqueue(task,1).catch(()=>undefined)
  }
  return editionItem({ ...row, owned: !!row.user_game_id })
}

export async function joinEdition(editionId: string) {
  const existing = await pool.query(
    `SELECT id, removed_at FROM user_games WHERE user_id = $1 AND edition_id = $2`,
    [currentUser(), editionId],
  )
  if (existing.rows[0] && !existing.rows[0].removed_at) {
    return { status: 'exists' as const, game: await getOwned(existing.rows[0].id) }
  }
  const edition = await pool.query(`SELECT id FROM game_editions WHERE id = $1 AND status = 'active'`, [editionId])
  if (!edition.rows[0]) throw new ApiError(404, 'not_found', '资料库里没有这个版本')
  if (existing.rows[0]) {
    await pool.query(
      `UPDATE user_games SET removed_at = NULL, on_shelf = false, shelf_at = 0, version = version + 1 WHERE id = $1`,
      [existing.rows[0].id],
    )
    return { status: 'restored' as const, game: await getOwned(existing.rows[0].id) }
  }
  const id = randomUUID()
  try {
    await pool.query(
      `INSERT INTO user_games (id, user_id, edition_id) VALUES ($1, $2, $3)`,
      [id, currentUser(), editionId],
    )
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      const raced = await pool.query(
        `SELECT id, removed_at FROM user_games WHERE user_id = $1 AND edition_id = $2`,
        [currentUser(), editionId],
      )
      if (raced.rows[0] && !raced.rows[0].removed_at) {
        return { status: 'exists' as const, game: await getOwned(raced.rows[0].id) }
      }
    }
    throw error
  }
  return { status: 'created' as const, game: await getOwned(id) }
}

export async function patchOwned(
  id: string,
  patch: { status?: string; note?: string; onShelf?: boolean; version?: number },
) {
  if (!Number.isSafeInteger(patch.version) || !patch.version || patch.version < 1 || patch.version > 2147483647 ||
      (patch.onShelf !== undefined && typeof patch.onShelf !== 'boolean')) {
    throw new ApiError(400, 'invalid', '游戏版本或封盘状态无效')
  }
  const result = await pool.query(
    `UPDATE user_games
     SET status = COALESCE($2, status),
         note = COALESCE($3, note),
         on_shelf = COALESCE($4::boolean, on_shelf),
         shelf_at = CASE
           WHEN $4 IS FALSE THEN 0
           WHEN $4 IS TRUE AND NOT on_shelf THEN floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint
           ELSE shelf_at
         END,
         version = version + 1
     WHERE id = $1 AND user_id = $5 AND removed_at IS NULL AND version = $6
     RETURNING id`,
    [id, patch.status, patch.note == null ? null : String(patch.note).trim().slice(0, 40),
      patch.onShelf, currentUser(), patch.version],
  )
  if (!result.rowCount) {
    const current = await pool.query(
      'SELECT 1 FROM user_games WHERE id = $1 AND user_id = $2 AND removed_at IS NULL', [id, currentUser()],
    )
    if (!current.rowCount) throw new ApiError(404, 'not_found', '没有这款游戏')
    throw new ApiError(409, 'conflict', '内容已更新，请查看最新内容')
  }
  return getOwned(id)
}

export async function removeOwned(id: string) {
  const result = await pool.query(
    `UPDATE user_games SET removed_at = now(), on_shelf = false, shelf_at = 0, version = version + 1
     WHERE id = $1 AND user_id = $2 AND removed_at IS NULL`,
    [id, currentUser()],
  )
  if (!result.rowCount) throw new ApiError(404, 'not_found', '没有这款游戏')
  return { ok: true }
}

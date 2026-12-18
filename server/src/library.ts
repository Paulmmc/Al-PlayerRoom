import { randomUUID } from 'crypto'
import { currentUser } from './actor'
import { pool } from './database'
import { ApiError } from './errors'
import { recentForGame } from './journal'

export { ApiError }

const USER = currentUser()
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
  cover_path: string
  cover_color: string
  status: string
  note: string
  on_shelf: boolean
  shelf_at: string
  version: number
}

async function plansOf(userGameId: string) {
  const result = await pool.query(
    `SELECT id, plan_date::text, played, version FROM play_plans
     WHERE user_game_id = $1 AND removed_at IS NULL`,
    [userGameId],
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
  return result.rows.map((row) => ({
    id: row.id,
    at: shanghaiMidnight(row.plan_date),
    played: row.played,
    version: row.version,
    tasks: grouped.get(row.id) ?? [],
  }))
}

async function journalOf(userGameId: string) {
  return recentForGame(userGameId)
}

export async function toGame(row: OwnedRow) {
  return {
    id: row.id,
    editionId: row.edition_id,
    title: row.title,
    summary: row.summary,
    tags: row.tags,
    platform: row.platform,
    playerId: USER,
    coverImage: row.cover_path,
    coverColor: row.cover_color,
    status: row.status,
    note: row.note,
    onShelf: row.on_shelf,
    shelfAt: Number(row.shelf_at),
    version: row.version,
    journal: await journalOf(row.id),
    plans: await plansOf(row.id),
  }
}

const OWNED_SQL = `
  SELECT ug.id, ug.edition_id, g.title, g.summary, g.tags, e.platform, e.cover_path, e.cover_color,
         ug.status, ug.note, ug.on_shelf, ug.shelf_at, ug.version
  FROM user_games ug
  JOIN game_editions e ON e.id = ug.edition_id
  JOIN games g ON g.id = e.game_id
  WHERE ug.user_id = $1 AND ug.removed_at IS NULL`

export async function listOwned() {
  const result = await pool.query(`${OWNED_SQL} ORDER BY g.title`, [USER])
  return Promise.all(result.rows.map((row) => toGame(row)))
}

export async function getOwned(id: string) {
  const result = await pool.query(`${OWNED_SQL} AND ug.id = $2`, [USER, id])
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
  return toGame(result.rows[0])
}

function editionItem(row: {
  edition_id: string
  game_id: string
  title: string
  summary: string
  tags: string[]
  platform: string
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
    coverImage: row.cover_path,
    coverColor: row.cover_color,
    status: row.status,
    owned: row.owned,
    userGameId: row.owned ? row.user_game_id : null,
  }
}

export async function searchCatalog(platform?: string, q?: string, cursor?: string, pageSize = 20) {
  const size = Math.min(20, Math.max(1, pageSize || 20))
  let afterTitle: string | null = null
  let afterId: string | null = null
  if (cursor) {
    try {
      const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { title?: string; id?: string }
      afterTitle = parsed.title || null
      afterId = parsed.id || null
    } catch {
      throw new ApiError(400, 'invalid', '分页位置无效')
    }
  }
  const result = await pool.query(
    `SELECT e.id AS edition_id, g.id AS game_id, g.title, g.summary, g.tags, e.platform,
            e.cover_path, e.cover_color, e.status,
            ug.id AS user_game_id
     FROM game_editions e
     JOIN games g ON g.id = e.game_id
     LEFT JOIN user_games ug ON ug.edition_id = e.id AND ug.user_id = $1 AND ug.removed_at IS NULL
     WHERE e.status = 'active'
       AND ($2::text IS NULL OR e.platform = $2)
       AND ($3::text IS NULL OR g.title ILIKE '%' || $3 || '%')
       AND ($4::text IS NULL OR (g.title, e.id) > ($4, $5))
     ORDER BY g.title, e.id
     LIMIT $6`,
    [USER, platform || null, q?.trim() || null, afterTitle, afterId, size + 1],
  )
  const rows = result.rows.slice(0, size)
  const items = rows.map((row) => editionItem({ ...row, owned: !!row.user_game_id }))
  const last = rows[rows.length - 1]
  const nextCursor = result.rows.length > size && last
    ? Buffer.from(JSON.stringify({ title: last.title, id: last.edition_id })).toString('base64url')
    : null
  return { items, nextCursor }
}

export async function getEdition(editionId: string) {
  const result = await pool.query(
    `SELECT e.id AS edition_id, g.id AS game_id, g.title, g.summary, g.tags, e.platform,
            e.cover_path, e.cover_color, e.status, ug.id AS user_game_id
     FROM game_editions e
     JOIN games g ON g.id = e.game_id
     LEFT JOIN user_games ug ON ug.edition_id = e.id AND ug.user_id = $1 AND ug.removed_at IS NULL
     WHERE e.id = $2`,
    [USER, editionId],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
  const row = result.rows[0]
  return editionItem({ ...row, owned: !!row.user_game_id })
}

export async function joinEdition(editionId: string) {
  const existing = await pool.query(
    `SELECT id, removed_at FROM user_games WHERE user_id = $1 AND edition_id = $2`,
    [USER, editionId],
  )
  if (existing.rows[0] && !existing.rows[0].removed_at) {
    return { status: 'exists' as const, game: await getOwned(existing.rows[0].id) }
  }
  if (existing.rows[0]) {
    await pool.query(
      `UPDATE user_games SET removed_at = NULL, on_shelf = false, shelf_at = 0, version = version + 1 WHERE id = $1`,
      [existing.rows[0].id],
    )
    return { status: 'restored' as const, game: await getOwned(existing.rows[0].id) }
  }
  const edition = await pool.query(`SELECT id FROM game_editions WHERE id = $1 AND status = 'active'`, [editionId])
  if (!edition.rows[0]) throw new ApiError(404, 'not_found', '资料库里没有这个版本')
  const id = randomUUID()
  try {
    await pool.query(
      `INSERT INTO user_games (id, user_id, edition_id) VALUES ($1, $2, $3)`,
      [id, USER, editionId],
    )
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      const raced = await pool.query(
        `SELECT id, removed_at FROM user_games WHERE user_id = $1 AND edition_id = $2`,
        [USER, editionId],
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
  const current = await pool.query(
    `SELECT ug.version, ug.on_shelf, e.platform FROM user_games ug
     JOIN game_editions e ON e.id = ug.edition_id
     WHERE ug.id = $1 AND ug.user_id = $2 AND ug.removed_at IS NULL`,
    [id, USER],
  )
  if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
  if (patch.version != null && patch.version !== current.rows[0].version) {
    throw new ApiError(409, 'conflict', '内容已更新，请刷新后再保存')
  }
  let onShelf = current.rows[0].on_shelf
  let shelfAt = 0
  if (patch.onShelf === true && !onShelf) {
    onShelf = true
    shelfAt = Date.now()
  }
  if (patch.onShelf === false) {
    onShelf = false
    shelfAt = 0
  }
  const status = patch.status ?? null
  const note = patch.note == null ? null : String(patch.note).trim().slice(0, 40)
  await pool.query(
    `UPDATE user_games
     SET status = COALESCE($2, status),
         note = COALESCE($3, note),
         on_shelf = $4,
         shelf_at = CASE
           WHEN $4 = false THEN 0::bigint
           WHEN $5::bigint > 0 THEN $5::bigint
           ELSE shelf_at
         END,
         version = version + 1
     WHERE id = $1`,
    [id, status, note, onShelf, shelfAt],
  )
  return getOwned(id)
}

export async function removeOwned(id: string) {
  const result = await pool.query(
    `UPDATE user_games SET removed_at = now(), on_shelf = false, shelf_at = 0, version = version + 1
     WHERE id = $1 AND user_id = $2 AND removed_at IS NULL`,
    [id, USER],
  )
  if (!result.rowCount) throw new ApiError(404, 'not_found', '没有这款游戏')
  return { ok: true }
}

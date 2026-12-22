import { createHash, randomUUID } from 'crypto'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import path from 'path'
import type { PoolClient } from 'pg'
import { assetRoot, pool } from './database'
import { ApiError } from './errors'
import { sealedJournalMessage } from './seal'

import { asUser, currentUser } from './actor'

const TEXT_LIMIT = 1000
const PAGE_SIZE = 20
const MONTH_PAGE = 12
const REVIEW_PAGE = 20
const RECENT_ON_GAME = 3

const KINDS = ['note', 'progress', 'completion', 'screenshot'] as const
type Kind = (typeof KINDS)[number]

type ImageRef = {
  id: string
  assetId: string
  url: string
  width: number | null
  height: number | null
}

export type JournalGameBrief = {
  userGameId: string
  gameId: string
  title: string
  platform: string
  coverImage: string
  removed: boolean
}

export type JournalRecord = {
  id: string
  entryDate: string
  at: number
  text: string
  kind: Kind
  featured: boolean
  version: number
  createdAt: string
  updatedAt: string
  images: ImageRef[]
  imageUnavailable: boolean
  editable: boolean
  game: JournalGameBrief
}

function shanghaiToday(now = Date.now()) {
  const shifted = new Date(now + 8 * 3600 * 1000)
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${shifted.getUTCFullYear()}-${month}-${day}`
}

function shanghaiStamp(date: string) {
  return new Date(`${date}T00:00:00+08:00`).getTime()
}

function points(value: string) {
  return Array.from(value).length
}

function cleanText(value: unknown) {
  if (typeof value !== 'string') throw new ApiError(400, 'invalid', '正文格式不正确')
  const text = value.replace(/^\s+|\s+$/g, '')
  if (points(text) > TEXT_LIMIT) throw new ApiError(400, 'invalid', '正文最多 1000 个字')
  return text
}

function cleanDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, 'invalid', '日期不正确')
  }
  const [year, month, day] = value.split('-').map((part) => Number(part))
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new ApiError(400, 'invalid', '日期不正确')
  }
  if (value > shanghaiToday()) throw new ApiError(400, 'invalid', '不能记未来的日期')
  return value
}

function cleanKind(value: unknown, fallback: Kind = 'note'): Kind {
  if (value === undefined) return fallback
  if (typeof value === 'string' && KINDS.includes(value as Kind)) return value as Kind
  throw new ApiError(400, 'invalid', '记录类型不正确')
}

function cleanMonth(value: unknown) {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) throw new ApiError(400, 'invalid', '月份不正确')
  const [year, month] = value.split('-').map((part) => Number(part))
  if (month < 1 || month > 12) throw new ApiError(400, 'invalid', '月份不正确')
  const current = shanghaiToday().slice(0, 7)
  if (value > current) throw new ApiError(400, 'invalid', '不能查看未来的月份')
  return value
}

function assetUrl(id: string) {
  return `/me/assets/${id}/content`
}

function hashPayload(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

async function withClient<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function imagesFor(ids: string[]) {
  const grouped = new Map<string, ImageRef[]>()
  if (!ids.length) return grouped
  const result = await pool.query(
    `SELECT i.id, i.entry_id, i.asset_id, i.position, a.width, a.height
     FROM journal_images i
     JOIN assets a ON a.id = i.asset_id
     WHERE i.entry_id = ANY($1::text[])
     ORDER BY i.position`,
    [ids],
  )
  for (const row of result.rows) {
    const list = grouped.get(row.entry_id) ?? []
    list.push({
      id: row.id,
      assetId: row.asset_id,
      url: assetUrl(row.asset_id),
      width: row.width,
      height: row.height,
    })
    grouped.set(row.entry_id, list)
  }
  return grouped
}

function toRecord(row: Record<string, unknown>, images: ImageRef[]): JournalRecord {
  const removed = row.removed_at != null
  return {
    id: String(row.id),
    entryDate: String(row.entry_date).slice(0, 10),
    at: shanghaiStamp(String(row.entry_date).slice(0, 10)),
    text: String(row.text ?? ''),
    kind: cleanKind(row.kind),
    featured: row.featured === true,
    version: Number(row.version),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    images,
    imageUnavailable: row.legacy_image_lost === true && images.length === 0,
    editable: !removed,
    game: {
      userGameId: String(row.user_game_id),
      gameId: String(row.public_game_id ?? ''),
      title: String(row.title ?? ''),
      platform: String(row.platform ?? ''),
      coverImage: String(row.cover_path ?? ''),
      removed,
    },
  }
}

const ENTRY_SQL = `
  SELECT e.id, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date, e.text, e.kind, e.featured,
         e.version, e.created_at, e.updated_at, e.legacy_image_lost, e.user_game_id,
         ug.removed_at, g.id AS public_game_id, g.title, ed.platform, ed.cover_path
  FROM journal_entries e
  JOIN user_games ug ON ug.id = e.user_game_id
  JOIN game_editions ed ON ed.id = ug.edition_id
  JOIN games g ON g.id = ed.game_id
`

async function recordsFrom(rows: Record<string, unknown>[]) {
  const images = await imagesFor(rows.map((row) => String(row.id)))
  return rows.map((row) => toRecord(row, images.get(String(row.id)) ?? []))
}

function embedded(record: JournalRecord) {
  return {
    id: record.id,
    at: record.at,
    text: record.text,
    image: record.images[0]?.url ?? '',
    entryDate: record.entryDate,
    kind: record.kind,
    featured: record.featured,
    version: record.version,
    images: record.images,
    imageUnavailable: record.imageUnavailable,
  }
}

export async function recentForGames(ids: string[]) {
  const result = await pool.query(
    `SELECT * FROM (
       SELECT entries.*, row_number() OVER (
         PARTITION BY user_game_id ORDER BY entry_date DESC, created_at DESC, id DESC
       ) AS rank
       FROM (${ENTRY_SQL}
         WHERE e.user_game_id = ANY($1::text[]) AND ug.user_id = $2 AND ug.removed_at IS NULL
       ) entries
     ) ranked WHERE rank <= $3 ORDER BY user_game_id, rank`,
    [ids, currentUser(), RECENT_ON_GAME],
  )
  const grouped = new Map<string, ReturnType<typeof embedded>[]>()
  for (const record of await recordsFrom(result.rows)) {
    const id = record.game.userGameId
    const list = grouped.get(id) ?? []
    list.push(embedded(record))
    grouped.set(id, list)
  }
  return grouped
}

function pageSize(value: unknown) {
  const size = Number(value)
  if (!Number.isFinite(size) || size <= 0) return PAGE_SIZE
  return Math.min(PAGE_SIZE, Math.floor(size))
}

function readCursor(value: unknown) {
  if (!value) return null
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8')) as {
      d?: string
      c?: string
      i?: string
    }
    if (!parsed.d || !parsed.c || !parsed.i) throw new Error('cursor')
    return { date: parsed.d, createdAt: parsed.c, id: parsed.i }
  } catch {
    throw new ApiError(400, 'invalid', '分页位置无效')
  }
}

function writeCursor(row: { entry_date: string; created_at: Date | string; id: string }) {
  return Buffer.from(JSON.stringify({
    d: String(row.entry_date).slice(0, 10),
    c: new Date(row.created_at).toISOString(),
    i: row.id,
  })).toString('base64url')
}

export async function journalCount(userGameId: string) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS entries
     FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id AND ug.user_id = $1 AND ug.removed_at IS NULL
     WHERE ug.id = $2`,
    [currentUser(), userGameId],
  )
  return { entries: result.rows[0]?.entries ?? 0 }
}

export async function listJournals(query: {
  userGameId?: string
  month?: string
  kind?: string
  featured?: string
  cursor?: string
  pageSize?: string
}) {
  const month = cleanMonth(query.month)
  const kind = query.kind ? cleanKind(query.kind, 'note') : ''
  if (query.kind && !KINDS.includes(query.kind as Kind)) throw new ApiError(400, 'invalid', '记录类型不正确')
  const featured = query.featured === 'true'
  const cursor = readCursor(query.cursor)
  const limit = pageSize(query.pageSize)
  const result = await pool.query(
    `${ENTRY_SQL}
     WHERE ug.user_id = $1 AND ug.removed_at IS NULL
       AND ($2::text = '' OR e.user_game_id = $2)
       AND (CASE WHEN $3::text = '' THEN true
            ELSE e.entry_date >= ($3 || '-01')::date
             AND e.entry_date < (($3 || '-01')::date + interval '1 month') END)
       AND ($4::text = '' OR e.kind = $4)
       AND ($5::boolean = false OR e.featured = true)
       AND (
         $6::date IS NULL
         OR e.entry_date < $6::date
         OR (e.entry_date = $6::date AND e.created_at < $7::timestamptz)
         OR (e.entry_date = $6::date AND e.created_at = $7::timestamptz AND e.id < $8)
       )
     ORDER BY e.entry_date DESC, e.created_at DESC, e.id DESC
     LIMIT $9`,
    [
      currentUser(),
      query.userGameId || '',
      month,
      query.kind ? kind : '',
      featured,
      cursor?.date ?? null,
      cursor?.createdAt ?? null,
      cursor?.id ?? '',
      limit + 1,
    ],
  )
  const extra = result.rows.length > limit
  const rows = extra ? result.rows.slice(0, limit) : result.rows
  return {
    items: await recordsFrom(rows),
    nextCursor: extra ? writeCursor(rows[rows.length - 1]) : null,
  }
}

export async function journalStats(monthCursor?: string) {
  const totals = await pool.query(
    `SELECT COUNT(*)::int AS entries,
            COUNT(DISTINCT ed.game_id)::int AS games,
            COUNT(*) FILTER (WHERE e.featured)::int AS featured
     FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id AND ug.user_id = $1 AND ug.removed_at IS NULL
     JOIN game_editions ed ON ed.id = ug.edition_id`,
    [currentUser()],
  )
  const months = await pool.query(
    `SELECT to_char(e.entry_date, 'YYYY-MM') AS month, COUNT(*)::int AS count
     FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id AND ug.user_id = $1 AND ug.removed_at IS NULL
     WHERE ($2::text = '' OR to_char(e.entry_date, 'YYYY-MM') < $2)
     GROUP BY 1
     ORDER BY 1 DESC
     LIMIT $3`,
    [currentUser(), monthCursor || '', MONTH_PAGE + 1],
  )
  const extra = months.rows.length > MONTH_PAGE
  const page = extra ? months.rows.slice(0, MONTH_PAGE) : months.rows
  return {
    entries: totals.rows[0]?.entries ?? 0,
    games: totals.rows[0]?.games ?? 0,
    featured: totals.rows[0]?.featured ?? 0,
    months: page.map((row) => ({ month: row.month as string, count: row.count as number })),
    nextMonthCursor: extra ? page[page.length - 1].month : null,
  }
}

export async function reviewMonth(monthValue: unknown) {
  const month = cleanMonth(monthValue)
  if (!month) throw new ApiError(400, 'invalid', '先选择月份')
  const counts = await pool.query(
    `SELECT COUNT(*)::int AS entries,
            COUNT(DISTINCT ed.game_id)::int AS games,
            COUNT(*) FILTER (WHERE e.featured)::int AS featured
     FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id AND ug.user_id = $1 AND ug.removed_at IS NULL
     JOIN game_editions ed ON ed.id = ug.edition_id
     WHERE e.entry_date >= ($2 || '-01')::date
       AND e.entry_date < (($2 || '-01')::date + interval '1 month')`,
    [currentUser(), month],
  )
  const covers = await pool.query(
    `SELECT ug.id AS user_game_id, g.title, ed.cover_path, COUNT(*)::int AS count
     FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id AND ug.user_id = $1 AND ug.removed_at IS NULL
     JOIN game_editions ed ON ed.id = ug.edition_id
     JOIN games g ON g.id = ed.game_id
     WHERE e.entry_date >= ($2 || '-01')::date
       AND e.entry_date < (($2 || '-01')::date + interval '1 month')
     GROUP BY ug.id, g.title, ed.cover_path
     ORDER BY count DESC, g.title
     LIMIT 4`,
    [currentUser(), month],
  )
  const featured = await pool.query(
    `${ENTRY_SQL}
     WHERE ug.user_id = $1 AND ug.removed_at IS NULL AND e.featured = true
       AND e.entry_date >= ($2 || '-01')::date
       AND e.entry_date < (($2 || '-01')::date + interval '1 month')
     ORDER BY e.entry_date DESC, e.created_at DESC, e.id DESC
     LIMIT ${REVIEW_PAGE}`,
    [currentUser(), month],
  )
  let usingRecent = false
  let rows = featured.rows
  if (!rows.length) {
    const recent = await pool.query(
      `${ENTRY_SQL}
       WHERE ug.user_id = $1 AND ug.removed_at IS NULL
         AND e.entry_date >= ($2 || '-01')::date
         AND e.entry_date < (($2 || '-01')::date + interval '1 month')
       ORDER BY e.entry_date DESC, e.created_at DESC, e.id DESC
       LIMIT ${REVIEW_PAGE}`,
      [currentUser(), month],
    )
    rows = recent.rows
    usingRecent = rows.length > 0
  }
  return {
    month,
    entries: counts.rows[0]?.entries ?? 0,
    games: counts.rows[0]?.games ?? 0,
    featured: counts.rows[0]?.featured ?? 0,
    covers: covers.rows.map((row) => ({
      userGameId: row.user_game_id as string,
      title: row.title as string,
      coverImage: row.cover_path as string,
    })),
    items: await recordsFrom(rows),
    usingRecent,
  }
}

export async function getJournal(id: string) {
  const result = await pool.query(
    `${ENTRY_SQL} WHERE e.id = $1 AND ug.user_id = $2`,
    [id, currentUser()],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
  const [record] = await recordsFrom(result.rows)
  return record
}

async function ownedGame(client: PoolClient, userGameId: string) {
  const result = await client.query(
    `SELECT id, on_shelf FROM user_games WHERE id = $1 AND user_id = $2 AND removed_at IS NULL FOR UPDATE`,
    [userGameId, currentUser()],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '这款游戏不在个人库里')
  if (result.rows[0].on_shelf) throw new ApiError(409, 'sealed', sealedJournalMessage)
}

async function assertAssets(client: PoolClient, assetIds: string[]) {
  if (!assetIds.length) return
  const result = await client.query(
    `SELECT id FROM assets WHERE owner_id = $1 AND id = ANY($2::text[])`,
    [currentUser(), assetIds],
  )
  if (result.rows.length !== assetIds.length) throw new ApiError(400, 'invalid', '有图片已失效，请重新选择')
}

function cleanImages(value: unknown) {
  if (!Array.isArray(value)) throw new ApiError(400, 'invalid', '图片格式不正确')
  if (value.length > 3) throw new ApiError(400, 'invalid', '最多 3 张图片')
  const ids: string[] = []
  for (const item of value) {
    const assetId = item && typeof item === 'object' && typeof (item as { assetId?: unknown }).assetId === 'string'
      ? (item as { assetId: string }).assetId
      : ''
    if (!assetId || ids.includes(assetId)) throw new ApiError(400, 'invalid', '图片格式不正确')
    ids.push(assetId)
  }
  return ids
}

async function writeImages(client: PoolClient, entryId: string, assetIds: string[]) {
  await client.query(`DELETE FROM journal_images WHERE entry_id = $1`, [entryId])
  for (let index = 0; index < assetIds.length; index += 1) {
    await client.query(
      `INSERT INTO journal_images (id, entry_id, asset_id, position) VALUES ($1, $2, $3, $4)`,
      [randomUUID(), entryId, assetIds[index], index],
    )
  }
}

async function loadRecord(client: PoolClient, id: string) {
  const result = await client.query(`${ENTRY_SQL} WHERE e.id = $1 AND ug.user_id = $2`, [id, currentUser()])
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
  const images = await client.query(
    `SELECT i.id, i.asset_id, i.position, a.width, a.height
     FROM journal_images i JOIN assets a ON a.id = i.asset_id
     WHERE i.entry_id = $1 ORDER BY i.position`,
    [id],
  )
  const refs: ImageRef[] = images.rows.map((row) => ({
    id: row.id,
    assetId: row.asset_id,
    url: assetUrl(row.asset_id),
    width: row.width,
    height: row.height,
  }))
  return toRecord(result.rows[0], refs)
}

export async function createJournal(
  userGameId: string,
  input: { entryDate?: string; text?: string; kind?: string; images?: unknown; idempotencyKey?: string },
) {
  const key = typeof input.idempotencyKey === 'string' ? input.idempotencyKey.trim() : ''
  if (!key || key.length > 80) throw new ApiError(400, 'invalid', '缺少保存标记')
  const entryDate = cleanDate(input.entryDate)
  const text = cleanText(input.text ?? '')
  const kind = cleanKind(input.kind)
  const assetIds = cleanImages(input.images ?? [])
  if (!text && !assetIds.length) throw new ApiError(400, 'invalid', '写一句或加一张图')
  const payloadHash = hashPayload({ userGameId, entryDate, text, kind, assetIds })
  try {
    return await withClient(async (client) => {
      const prior = await client.query(
        `SELECT payload_hash, result FROM journal_requests
         WHERE owner_id = $1 AND operation = 'create' AND idempotency_key = $2`, [currentUser(), key],
      )
      if (prior.rowCount) {
        if (prior.rows[0].payload_hash !== payloadHash) throw new ApiError(409, 'conflict', '这次保存的内容和上次不一致')
        return prior.rows[0].result as JournalRecord
      }
      await ownedGame(client, userGameId)
      await assertAssets(client, assetIds)
      const id = randomUUID()
      const at = shanghaiStamp(entryDate)
      const image = assetIds[0] ? assetUrl(assetIds[0]) : ''
      await client.query(
        `INSERT INTO journal_entries
           (id, user_game_id, at, text, image, entry_date, kind, featured, created_at, updated_at, legacy_image_lost)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false, now(), now(), false)`,
        [id, userGameId, at, text, image, entryDate, kind],
      )
      await writeImages(client, id, assetIds)
      const record = await loadRecord(client, id)
      await client.query(
        `INSERT INTO journal_requests (owner_id, operation, idempotency_key, payload_hash, result)
         VALUES ($1, 'create', $2, $3, $4::jsonb)`,
        [currentUser(), key, payloadHash, JSON.stringify(record)],
      )
      return record
    })
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code !== '23505') throw error
    const existing = await pool.query(
      `SELECT payload_hash, result FROM journal_requests
       WHERE owner_id = $1 AND operation = 'create' AND idempotency_key = $2`,
      [currentUser(), key],
    )
    if (!existing.rows[0]) throw error
    if (existing.rows[0].payload_hash !== payloadHash) {
      throw new ApiError(409, 'conflict', '这次保存的内容和上次不一致')
    }
    return existing.rows[0].result as JournalRecord
  }
}

async function lockEntryGame(client: PoolClient, id: string) {
  const parent = await client.query(
    `SELECT ug.id FROM user_games ug JOIN journal_entries e ON e.user_game_id = ug.id
     WHERE e.id = $1 AND ug.user_id = $2 FOR UPDATE OF ug`, [id, currentUser()],
  )
  if (!parent.rowCount) throw new ApiError(404, 'not_found', '没有这条手账')
  return parent.rows[0].id as string
}

export async function patchJournal(
  id: string,
  patch: { entryDate?: string; text?: string; kind?: string; images?: unknown; featured?: boolean; version?: number },
) {
  if (patch.version === undefined || !Number.isFinite(Number(patch.version))) {
    throw new ApiError(400, 'invalid', '缺少版本')
  }
  return withClient(async (client) => {
    const gameId = await lockEntryGame(client, id)
    const current = await client.query(
      `SELECT e.text, e.kind, e.featured, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date,
              e.version, e.legacy_image_lost, ug.removed_at, ug.on_shelf
       FROM journal_entries e
       JOIN user_games ug ON ug.id = e.user_game_id
       WHERE e.id = $1 AND ug.user_id = $2 AND ug.id = $3
       FOR UPDATE OF e`,
      [id, currentUser(), gameId],
    )
    if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
    if (current.rows[0].removed_at) throw new ApiError(409, 'removed', '游戏已移出个人库')
    const writing = patch.text !== undefined || patch.entryDate !== undefined || patch.kind !== undefined || patch.images !== undefined
    if (writing && current.rows[0].on_shelf) throw new ApiError(409, 'sealed', sealedJournalMessage)
    if (Number(current.rows[0].version) !== Number(patch.version)) {
      throw new ApiError(409, 'conflict', '这条手账刚被改过，请先查看最新内容')
    }
    const entryDate = patch.entryDate === undefined
      ? String(current.rows[0].entry_date).slice(0, 10)
      : cleanDate(patch.entryDate)
    const text = patch.text === undefined ? String(current.rows[0].text) : cleanText(patch.text)
    const kind = patch.kind === undefined ? cleanKind(current.rows[0].kind) : cleanKind(patch.kind)
    const featured = patch.featured === undefined ? current.rows[0].featured === true : patch.featured === true
    let assetIds: string[] | null = null
    if (patch.images !== undefined) assetIds = cleanImages(patch.images)
    else {
      const existing = await client.query(
        `SELECT asset_id FROM journal_images WHERE entry_id = $1 ORDER BY position`,
        [id],
      )
      assetIds = existing.rows.map((row) => row.asset_id as string)
    }
    if (!text && assetIds.length === 0) throw new ApiError(400, 'invalid', '写一句或加一张图')
    await assertAssets(client, assetIds)
    const image = assetIds[0] ? assetUrl(assetIds[0]) : ''
    const lost = patch.images === undefined ? current.rows[0].legacy_image_lost === true && assetIds.length === 0 : false
    const updated = await client.query(
      `UPDATE journal_entries
       SET text = $2, image = $3, at = $4, entry_date = $5, kind = $6, featured = $7,
           legacy_image_lost = $8, updated_at = now(), version = version + 1
       WHERE id = $1 AND version = $9`,
      [id, text, image, shanghaiStamp(entryDate), entryDate, kind, featured, lost, Number(patch.version)],
    )
    if (!updated.rowCount) throw new ApiError(409, 'conflict', '这条手账刚被改过，请先查看最新内容')
    if (patch.images !== undefined) await writeImages(client, id, assetIds)
    return loadRecord(client, id)
  })
}

export async function deleteJournal(id: string, version: unknown) {
  if (version === undefined || !Number.isFinite(Number(version))) throw new ApiError(400, 'invalid', '缺少版本')
  return withClient(async (client) => {
    const gameId = await lockEntryGame(client, id)
    const current = await client.query(
      `SELECT e.version, e.user_game_id
       FROM journal_entries e
       JOIN user_games ug ON ug.id = e.user_game_id
       WHERE e.id = $1 AND ug.user_id = $2 AND ug.id = $3
       FOR UPDATE OF e`,
      [id, currentUser(), gameId],
    )
    if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
    if (Number(current.rows[0].version) !== Number(version)) {
      throw new ApiError(409, 'conflict', '这条手账刚被改过，请先查看最新内容')
    }
    await client.query(`DELETE FROM journal_entries WHERE id = $1`, [id])
    return { ok: true, userGameId: current.rows[0].user_game_id as string }
  })
}

function sniff(buffer: Buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString('ascii').startsWith('GIF8')) return 'image/gif'
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp'
  }
  return ''
}

function readSize(buffer: Buffer, mime: string) {
  if (mime === 'image/png' && buffer.length >= 24) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
  }
  if (mime === 'image/gif' && buffer.length >= 10) {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) }
  }
  if (mime === 'image/jpeg') {
    let offset = 2
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) break
      const marker = buffer[offset + 1]
      const size = buffer.readUInt16BE(offset + 2)
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) }
      }
      offset += 2 + size
    }
  }
  return { width: null as number | null, height: null as number | null }
}

export async function saveUpload(file?: { buffer?: Buffer; size?: number }, allowLarge = false) {
  const buffer = file?.buffer
  if (!buffer?.length) throw new ApiError(400, 'invalid', '没有收到图片')
  if (buffer.length > 10 * 1024 * 1024) throw new ApiError(400, 'invalid', '单张图片不能超过 10MB')
  if (!allowLarge && buffer.length > 2 * 1024 * 1024) throw new ApiError(400, 'invalid', '请先把图片压到 2MB 以内')
  const mime = sniff(buffer)
  if (!mime) throw new ApiError(400, 'invalid', '只支持 JPG、PNG、GIF 或 WebP')
  const id = randomUUID()
  const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]
  const storageKey = path.join('journals', `${id}.${ext}`)
  const folder = path.join(assetRoot(), 'journals')
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(assetRoot(), storageKey), buffer)
  const size = readSize(buffer, mime)
  await pool.query(
    `INSERT INTO assets (id, owner_id, storage_key, mime, bytes, width, height)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, currentUser(), storageKey.replace(/\\/g, '/'), mime, buffer.length, size.width, size.height],
  )
  return { id, url: assetUrl(id), mime, bytes: buffer.length, width: size.width, height: size.height }
}

export async function readAssetFile(id: string) {
  const result = await pool.query(
    `SELECT storage_key, mime FROM assets WHERE id = $1 AND owner_id = $2`,
    [id, currentUser()],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这张图片')
  const file = path.join(assetRoot(), result.rows[0].storage_key)
  try {
    return { mime: result.rows[0].mime as string, body: readFileSync(file) }
  } catch {
    throw new ApiError(404, 'not_found', '没有这张图片')
  }
}

function dataUrlBuffer(value: string) {
  const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,([a-z0-9+/=\s]+)$/i.exec(value)
  if (!match) return null
  return Buffer.from(match[2].replace(/\s/g, ''), 'base64')
}

export async function prepareJournal() {
  const pending = await pool.query(
    `SELECT e.id, e.image, ug.user_id
     FROM journal_entries e JOIN user_games ug ON ug.id = e.user_game_id
     WHERE e.image <> ''
       AND NOT EXISTS (SELECT 1 FROM journal_images i WHERE i.entry_id = e.id)`,
  )
  for (const row of pending.rows) {
    const image = String(row.image)
    const decoded = image.startsWith('data:image/') ? dataUrlBuffer(image) : null
    if (!decoded) {
      await pool.query(
        `UPDATE journal_entries SET image = '', legacy_image_lost = true WHERE id = $1 AND image = $2`,
        [row.id, image],
      )
      continue
    }
    try {
      const saved = await asUser(row.user_id, () => saveUpload({ buffer: decoded, size: decoded.length }, true))
      await pool.query(
        `INSERT INTO journal_images (id, entry_id, asset_id, position) VALUES ($1, $2, $3, 0)
         ON CONFLICT (entry_id, position) DO NOTHING`,
        [randomUUID(), row.id, saved.id],
      )
      await pool.query(
        `UPDATE journal_entries SET image = $2, legacy_image_lost = false WHERE id = $1`,
        [row.id, saved.url],
      )
    } catch (error) {
      console.error('journal image migration skipped', row.id, error)
      await pool.query(
        `UPDATE journal_entries SET image = '', legacy_image_lost = true WHERE id = $1`,
        [row.id],
      )
    }
  }
  const stale = await pool.query(
    `SELECT id, storage_key FROM assets a
     WHERE a.created_at < now() - interval '7 days'
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.avatar_id = a.id)
       AND NOT EXISTS (SELECT 1 FROM journal_images i WHERE i.asset_id = a.id)`,
  )
  for (const row of stale.rows) {
    try {
      unlinkSync(path.join(assetRoot(), row.storage_key))
    } catch {
      /* file already gone */
    }
    await pool.query(`DELETE FROM assets WHERE id = $1`, [row.id])
  }
}

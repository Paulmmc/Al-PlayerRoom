import { randomUUID } from 'crypto'
import { pool } from './database'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const USER = 'p-me'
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
  const result = await pool.query(
    `SELECT id, at, text, image FROM journal_entries WHERE user_game_id = $1 ORDER BY at DESC`,
    [userGameId],
  )
  return result.rows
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
    const occupied = await pool.query(
      `SELECT count(*)::int AS n FROM user_games ug
       JOIN game_editions e ON e.id = ug.edition_id
       WHERE ug.user_id = $1 AND ug.removed_at IS NULL AND ug.on_shelf AND e.platform = $2`,
      [USER, current.rows[0].platform],
    )
    if (occupied.rows[0].n >= 8) throw new ApiError(409, 'shelf_full', '这个平台的书架最多 8 本')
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

async function requireOwned(id: string) {
  const result = await pool.query(
    `SELECT id FROM user_games WHERE id = $1 AND user_id = $2 AND removed_at IS NULL`,
    [id, USER],
  )
  if (!result.rows[0]) throw new ApiError(404, 'not_found', '没有这款游戏')
}

const TASK_LIMIT = 10
const RANGE_LIMIT = 366

type Sql = { query: typeof pool.query }
type TaskDraft = { id?: string; text: string; done: boolean }
/** new: always mint ids. existing: keep ids that already belong to this plan. restore: keep the ids sent by the client. */
type TaskIdPolicy = 'new' | 'existing' | 'restore'

function readTasks(value: unknown): TaskDraft[] {
  if (!Array.isArray(value)) throw new ApiError(400, 'invalid', '目标格式不正确')
  const tasks: TaskDraft[] = []
  for (const item of value) {
    const text = cleanTarget(typeof item === 'string' ? item : (item as { text?: unknown })?.text)
    if (!text) continue
    if (tasks.length >= TASK_LIMIT) throw new ApiError(400, 'too_many', '一次最多10项目标')
    const source = item && typeof item === 'object' ? (item as { id?: unknown; done?: unknown }) : {}
    tasks.push({
      id: typeof source.id === 'string' ? source.id : undefined,
      text,
      done: source.done === true,
    })
  }
  return tasks
}

function tasksFromBody(body: { tasks?: unknown; target?: string }) {
  if (body.tasks !== undefined) return readTasks(body.tasks)
  const text = cleanTarget(body.target)
  return text ? [{ text, done: false }] : []
}

function newTasks(body: { tasks?: unknown; target?: string }) {
  return tasksFromBody(body).map((task) => ({ text: task.text, done: false }))
}

function taskId(task: TaskDraft, existingIds: Set<string>, policy: TaskIdPolicy) {
  const keepGiven = policy === 'restore' && task.id
  const keepExisting = policy === 'existing' && task.id && existingIds.has(task.id)
  return keepGiven || keepExisting ? task.id : `t-${randomUUID()}`
}

async function writeTasks(client: Sql, planId: string, tasks: TaskDraft[], policy: TaskIdPolicy) {
  const existing = policy === 'new'
    ? { rows: [] as { id: string }[] }
    : await client.query(`SELECT id FROM plan_tasks WHERE plan_id = $1`, [planId])
  const existingIds = new Set(existing.rows.map((row) => row.id))
  await client.query(`DELETE FROM plan_tasks WHERE plan_id = $1`, [planId])
  for (let index = 0; index < tasks.length; index += 1) {
    const task = tasks[index]
    await client.query(
      `INSERT INTO plan_tasks (id, plan_id, body, done, position) VALUES ($1, $2, $3, $4, $5)`,
      [taskId(task, existingIds, policy), planId, task.text, task.done === true, index],
    )
  }
  const legacy = tasks.length === 1 ? tasks[0].text : ''
  await client.query(`UPDATE play_plans SET target = $2, tasks_ready = true WHERE id = $1`, [planId, legacy])
}

async function withTransaction<T>(work: (client: Sql) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

function datesBetween(startAt: number, endAt: number) {
  const start = shanghaiDate(startAt)
  const end = shanghaiDate(endAt)
  if (end < start) throw new ApiError(400, 'inverted', '结束日期不能早于开始日期')
  const days: string[] = []
  const cursor = new Date(`${start}T00:00:00+08:00`)
  const last = new Date(`${end}T00:00:00+08:00`).getTime()
  while (cursor.getTime() <= last) {
    days.push(shanghaiDate(cursor.getTime()))
    if (days.length > RANGE_LIMIT) throw new ApiError(400, 'too_long', '一次最多安排366天')
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return days
}

async function insertPlan(client: Sql, id: string, userGameId: string, date: string) {
  await client.query(
    `INSERT INTO play_plans (id, user_game_id, plan_date, target, tasks_ready) VALUES ($1, $2, $3, '', true)`,
    [id, userGameId, date],
  )
}

async function lockPlan(client: Sql, planId: string) {
  const current = await client.query(
    `SELECT p.id, p.user_game_id, p.plan_date::text, p.played, p.version
     FROM play_plans p
     JOIN user_games ug ON ug.id = p.user_game_id
     WHERE p.id = $1 AND ug.user_id = $2 AND p.removed_at IS NULL AND ug.removed_at IS NULL
     FOR UPDATE OF p`,
    [planId, USER],
  )
  if (!current.rows[0]) throw new ApiError(404, 'missing', '原安排已不存在')
  return current.rows[0]
}

function assertVersion(row: { version: number }, version?: number) {
  if (version != null && Number(version) !== row.version) {
    throw new ApiError(409, 'conflict', '安排刚被改过，请重新打开')
  }
}

async function assertDayFree(client: Sql, userGameId: string, date: string, exceptPlanId: string) {
  const clash = await client.query(
    `SELECT id FROM play_plans WHERE user_game_id = $1 AND plan_date = $2 AND removed_at IS NULL AND id <> $3`,
    [userGameId, date, exceptPlanId],
  )
  if (clash.rows[0]) throw new ApiError(409, 'duplicate', '这一天已经排过这款')
}

async function replaceTasksFromPatch(
  client: Sql,
  planId: string,
  patch: { tasks?: unknown; target?: string },
) {
  if (patch.tasks !== undefined) {
    await writeTasks(client, planId, readTasks(patch.tasks), 'existing')
    return
  }
  if (patch.target === undefined) return
  const existing = await client.query(
    `SELECT id, done FROM plan_tasks WHERE plan_id = $1 ORDER BY position`,
    [planId],
  )
  if (existing.rows.length > 1) throw new ApiError(409, 'tasks_required', '这天有多个目标，请更新后再改')
  const text = cleanTarget(patch.target)
  const only = existing.rows[0]
  const tasks = text ? [{ id: only?.id as string | undefined, text, done: only?.done === true }] : []
  await writeTasks(client, planId, tasks, 'existing')
}

export async function addPlan(userGameId: string, at: number, body: { tasks?: unknown; target?: string } = {}) {
  await requireOwned(userGameId)
  const tasks = newTasks(body)
  const date = shanghaiDate(at)
  const id = `p-${Date.now()}-${randomUUID().slice(0, 8)}`
  await withTransaction(async (client) => {
    await assertDayFree(client, userGameId, date, id)
    await insertPlan(client, id, userGameId, date)
    await writeTasks(client, id, tasks, 'new')
  })
  return getOwned(userGameId)
}

export async function addPlanRange(
  userGameId: string,
  startAt: number,
  endAt: number,
  target?: string,
  taskList?: unknown,
) {
  await requireOwned(userGameId)
  const days = datesBetween(startAt, endAt)
  const tasks = newTasks({ tasks: taskList, target })
  const added = await withTransaction(async (client) => {
    const existing = await client.query(
      `SELECT plan_date::text FROM play_plans WHERE user_game_id = $1 AND removed_at IS NULL AND plan_date = ANY($2::date[])`,
      [userGameId, days],
    )
    const taken = new Set(existing.rows.map((row) => row.plan_date))
    let count = 0
    for (const day of days) {
      if (taken.has(day)) continue
      const id = `p-${Date.now()}-${count}-${randomUUID().slice(0, 6)}`
      await insertPlan(client, id, userGameId, day)
      await writeTasks(client, id, tasks, 'new')
      count += 1
    }
    if (!count) throw new ApiError(409, 'duplicate', '这些日期都已安排过这款')
    return count
  })
  return { game: await getOwned(userGameId), added, skipped: days.length - added }
}

export async function patchPlan(
  planId: string,
  patch: { at?: number; played?: boolean; target?: string; tasks?: unknown; version?: number },
) {
  const userGameId = await withTransaction(async (client) => {
    const row = await lockPlan(client, planId)
    assertVersion(row, patch.version)
    const date = patch.at == null ? row.plan_date : shanghaiDate(patch.at)
    if (date !== row.plan_date) await assertDayFree(client, row.user_game_id, date, planId)
    await replaceTasksFromPatch(client, planId, patch)
    const played = patch.played === undefined ? row.played : patch.played === true
    if (patch.played === true) {
      await client.query(`UPDATE plan_tasks SET done = true WHERE plan_id = $1`, [planId])
    }
    await client.query(
      `UPDATE play_plans SET plan_date = $2, played = $3, version = version + 1 WHERE id = $1`,
      [planId, date, played],
    )
    return row.user_game_id as string
  })
  return getOwned(userGameId)
}

async function syncLegacyTarget(client: Sql, planId: string) {
  const tasks = await client.query(`SELECT body FROM plan_tasks WHERE plan_id = $1 ORDER BY position, id`, [planId])
  const legacy = tasks.rows.length === 1 ? tasks.rows[0].body : ''
  await client.query(`UPDATE play_plans SET target = $2 WHERE id = $1`, [planId, legacy])
}

export async function addPlanTask(planId: string, text: string, version?: number, idempotencyKey?: string) {
  const clean = cleanTarget(text)
  if (!clean) throw new ApiError(400, 'invalid', '先写一点目标')
  const userGameId = await withTransaction(async (client) => {
    const row = await lockPlan(client, planId)
    if (idempotencyKey) {
      const prior = await client.query(
        `SELECT task_id FROM plan_task_requests WHERE plan_id = $1 AND idempotency_key = $2`,
        [planId, idempotencyKey],
      )
      if (prior.rows[0]) return row.user_game_id as string
    }
    assertVersion(row, version)
    const count = await client.query(`SELECT COUNT(*)::int AS count FROM plan_tasks WHERE plan_id = $1`, [planId])
    if (Number(count.rows[0].count) >= TASK_LIMIT) throw new ApiError(400, 'too_many', '一次最多10项目标')
    const id = `t-${randomUUID()}`
    await client.query(
      `INSERT INTO plan_tasks (id, plan_id, body, done, position) VALUES ($1, $2, $3, false, $4)`,
      [id, planId, clean, count.rows[0].count],
    )
    if (idempotencyKey) {
      await client.query(
        `INSERT INTO plan_task_requests (plan_id, idempotency_key, task_id) VALUES ($1, $2, $3)`,
        [planId, idempotencyKey, id],
      )
    }
    await syncLegacyTarget(client, planId)
    await client.query(`UPDATE play_plans SET version = version + 1 WHERE id = $1`, [planId])
    return row.user_game_id as string
  })
  return getOwned(userGameId)
}

export async function patchPlanTask(
  planId: string,
  taskId: string,
  patch: { done?: boolean; text?: string; version?: number },
) {
  if (patch.done !== undefined && typeof patch.done !== 'boolean') {
    throw new ApiError(400, 'invalid', '请明确勾选状态')
  }
  const text = patch.text === undefined ? undefined : cleanTarget(patch.text)
  if (patch.text !== undefined && !text) throw new ApiError(400, 'invalid', '目标不能为空，请删除这项目标')
  if (patch.done === undefined && text === undefined) throw new ApiError(400, 'invalid', '没有要保存的内容')
  const userGameId = await withTransaction(async (client) => {
    const row = await lockPlan(client, planId)
    assertVersion(row, patch.version)
    const current = await client.query(`SELECT done, body FROM plan_tasks WHERE id = $1 AND plan_id = $2`, [taskId, planId])
    if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这项目标')
    await client.query(
      `UPDATE plan_tasks SET done = $3, body = $4 WHERE id = $1 AND plan_id = $2`,
      [taskId, planId, patch.done === undefined ? current.rows[0].done : patch.done, text === undefined ? current.rows[0].body : text],
    )
    await syncLegacyTarget(client, planId)
    await client.query(`UPDATE play_plans SET version = version + 1 WHERE id = $1`, [planId])
    return row.user_game_id as string
  })
  return getOwned(userGameId)
}

export async function deletePlanTask(planId: string, taskId: string, version?: number) {
  const userGameId = await withTransaction(async (client) => {
    const row = await lockPlan(client, planId)
    assertVersion(row, version)
    const removed = await client.query(`DELETE FROM plan_tasks WHERE id = $1 AND plan_id = $2`, [taskId, planId])
    if (!removed.rowCount) throw new ApiError(404, 'not_found', '没有这项目标')
    const left = await client.query(`SELECT id FROM plan_tasks WHERE plan_id = $1 ORDER BY position, id`, [planId])
    for (let index = 0; index < left.rows.length; index += 1) {
      await client.query(`UPDATE plan_tasks SET position = $2 WHERE id = $1`, [left.rows[index].id, index])
    }
    await syncLegacyTarget(client, planId)
    await client.query(`UPDATE play_plans SET version = version + 1 WHERE id = $1`, [planId])
    return row.user_game_id as string
  })
  return getOwned(userGameId)
}

export async function deletePlan(planId: string) {
  const current = await pool.query(
    `SELECT p.user_game_id FROM play_plans p
     JOIN user_games ug ON ug.id = p.user_game_id
     WHERE p.id = $1 AND ug.user_id = $2 AND p.removed_at IS NULL`,
    [planId, USER],
  )
  if (!current.rows[0]) throw new ApiError(404, 'not_found', '原安排已不存在')
  await pool.query(`UPDATE play_plans SET removed_at = now() WHERE id = $1`, [planId])
  return getOwned(current.rows[0].user_game_id)
}

export async function restorePlan(
  userGameId: string,
  plan: { id: string; at: number; played?: boolean; target?: string; tasks?: unknown },
) {
  await requireOwned(userGameId)
  const date = shanghaiDate(plan.at)
  const tasks = plan.tasks !== undefined
    ? readTasks(plan.tasks)
    : cleanTarget(plan.target)
      ? [{ text: cleanTarget(plan.target), done: false }]
      : undefined
  await withTransaction(async (client) => {
    const clash = await client.query(
      `SELECT id FROM play_plans WHERE user_game_id = $1 AND removed_at IS NULL AND (plan_date = $2 OR id = $3)`,
      [userGameId, date, plan.id],
    )
    if (clash.rows[0]) throw new ApiError(409, 'duplicate', '这一天已有安排，无法撤销')
    await client.query(
      `INSERT INTO play_plans (id, user_game_id, plan_date, played, target, removed_at, tasks_ready)
       VALUES ($1, $2, $3, $4, '', NULL, true)
       ON CONFLICT (id) DO UPDATE SET removed_at = NULL, plan_date = EXCLUDED.plan_date, played = EXCLUDED.played, tasks_ready = true`,
      [plan.id, userGameId, date, plan.played === true],
    )
    if (tasks) await writeTasks(client, plan.id, tasks, 'restore')
  })
  return getOwned(userGameId)
}

export async function addJournal(userGameId: string, input: { at: number; text: string; image?: string }) {
  await requireOwned(userGameId)
  const text = input.text?.trim().slice(0, 200) || ''
  const image = input.image || ''
  if (!text && !image) throw new ApiError(400, 'invalid', '先写一点内容')
  const id = `j-${Date.now()}`
  await pool.query(
    `INSERT INTO journal_entries (id, user_game_id, at, text, image) VALUES ($1, $2, $3, $4, $5)`,
    [id, userGameId, input.at, text, image],
  )
  return getOwned(userGameId)
}

export async function patchJournal(entryId: string, patch: { at?: number; text?: string; image?: string }) {
  const current = await pool.query(
    `SELECT e.user_game_id, e.text, e.image, e.at FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id
     WHERE e.id = $1 AND ug.user_id = $2`,
    [entryId, USER],
  )
  if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
  const text = patch.text === undefined ? current.rows[0].text : patch.text.trim().slice(0, 200)
  const image = patch.image === undefined ? current.rows[0].image : patch.image
  if (!text && !image) throw new ApiError(400, 'invalid', '先写一点内容')
  await pool.query(
    `UPDATE journal_entries SET text = $2, image = $3, at = $4, version = version + 1 WHERE id = $1`,
    [entryId, text, image, patch.at ?? current.rows[0].at],
  )
  return getOwned(current.rows[0].user_game_id)
}

export async function deleteJournal(entryId: string) {
  const current = await pool.query(
    `SELECT e.user_game_id FROM journal_entries e
     JOIN user_games ug ON ug.id = e.user_game_id
     WHERE e.id = $1 AND ug.user_id = $2`,
    [entryId, USER],
  )
  if (!current.rows[0]) throw new ApiError(404, 'not_found', '没有这条手账')
  await pool.query(`DELETE FROM journal_entries WHERE id = $1`, [entryId])
  return getOwned(current.rows[0].user_game_id)
}

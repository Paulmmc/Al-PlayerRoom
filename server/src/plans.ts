import { randomUUID } from 'crypto'
import { currentUser } from './actor'
import { pool } from './database'
import { ApiError } from './errors'
import { cleanTarget, getOwned, shanghaiDate } from './library'
import { sealedPlanMessage } from './seal'


async function assertOpen(client: Sql, id: string) {
  const result = await client.query(
    `SELECT on_shelf FROM user_games WHERE id = $1 AND user_id = $2 AND removed_at IS NULL FOR UPDATE`,
    [id, currentUser()],
  )
  if (!result.rowCount) throw new ApiError(404, 'not_found', '没有这款游戏')
  if (result.rows[0].on_shelf) throw new ApiError(409, 'sealed', sealedPlanMessage)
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
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) throw new ApiError(400, 'invalid', '日期不正确')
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
  const parent = await client.query(
    `SELECT ug.id FROM user_games ug JOIN play_plans p ON p.user_game_id = ug.id
     WHERE p.id = $1 AND ug.user_id = $2 AND ug.removed_at IS NULL FOR UPDATE OF ug`,
    [planId, currentUser()],
  )
  if (!parent.rowCount) throw new ApiError(404, 'missing', '原安排已不存在')
  const current = await client.query(
    `SELECT ug.on_shelf, p.id, p.user_game_id, p.plan_date::text, p.played, p.version
     FROM play_plans p
     JOIN user_games ug ON ug.id = p.user_game_id
     WHERE p.id = $1 AND ug.user_id = $2 AND p.removed_at IS NULL AND ug.removed_at IS NULL AND ug.id = $3
     FOR UPDATE OF p`,
    [planId, currentUser(), parent.rows[0].id],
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
  const tasks = newTasks(body)
  const date = shanghaiDate(at)
  const id = `p-${Date.now()}-${randomUUID().slice(0, 8)}`
  await withTransaction(async (client) => {
    await assertOpen(client, userGameId)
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
  const days = datesBetween(startAt, endAt)
  const tasks = newTasks({ tasks: taskList, target })
  const added = await withTransaction(async (client) => {
    await assertOpen(client, userGameId)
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
    if ((patch.at != null || patch.tasks !== undefined || patch.target !== undefined) && row.on_shelf) {
      throw new ApiError(409, 'sealed', sealedPlanMessage)
    }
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
    if (row.on_shelf) throw new ApiError(409, 'sealed', sealedPlanMessage)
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
    if (text !== undefined && row.on_shelf) throw new ApiError(409, 'sealed', sealedPlanMessage)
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
  const gameId = await withTransaction(async client => {
    const row = await lockPlan(client, planId)
    await client.query('UPDATE play_plans SET removed_at = now() WHERE id = $1', [planId])
    return row.user_game_id as string
  })
  return getOwned(gameId)
}

export async function restorePlan(
  userGameId: string,
  plan: { id: string; at: number; played?: boolean; target?: string; tasks?: unknown },
) {
  const date = shanghaiDate(plan.at)
  const tasks = plan.tasks !== undefined
    ? readTasks(plan.tasks)
    : cleanTarget(plan.target)
      ? [{ text: cleanTarget(plan.target), done: false }]
      : undefined
  await withTransaction(async (client) => {
    await assertOpen(client, userGameId)
    const clash = await client.query(
      `SELECT id FROM play_plans WHERE user_game_id = $1 AND removed_at IS NULL AND (plan_date = $2 OR id = $3)`,
      [userGameId, date, plan.id],
    )
    if (clash.rows[0]) throw new ApiError(409, 'duplicate', '这一天已有安排，无法撤销')
    const restored = await client.query(
      `INSERT INTO play_plans (id, user_game_id, plan_date, played, target, removed_at, tasks_ready)
       VALUES ($1, $2, $3, $4, '', NULL, true)
       ON CONFLICT (id) DO UPDATE SET removed_at = NULL, plan_date = EXCLUDED.plan_date, played = EXCLUDED.played, tasks_ready = true
       WHERE play_plans.user_game_id = EXCLUDED.user_game_id AND play_plans.removed_at IS NOT NULL`,
      [plan.id, userGameId, date, plan.played === true],
    )
    if (!restored.rowCount) throw new ApiError(409, 'conflict', '无法恢复这条安排')
    if (tasks) await writeTasks(client, plan.id, tasks, 'restore')
  })
  return getOwned(userGameId)
}


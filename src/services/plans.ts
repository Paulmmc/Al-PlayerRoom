import type { Game } from '../types/catalog'
import { api } from './api'
import type { ApiFailure } from './api'
import { replaceOwned } from './game-store'

export { explainPlanRange, newerPlanFirst, dateInputText, parseDateInput } from './plan-range'

async function owned(path: string, method: string, body?: unknown) {
  const game = await api<Game>(method, path, body)
  replaceOwned(game)
  return game
}

function failCode(error: unknown) {
  return (error as ApiFailure).code || 'failed'
}

function taskFailure(error: unknown) {
  const code = failCode(error)
  if (code === 'sealed') return 'sealed' as const
  if (code === 'conflict') return 'conflict' as const
  if (code === 'too_many') return 'too_many' as const
  if (code === 'invalid') return 'invalid' as const
  if (code === 'missing' || code === 'not_found') return 'missing' as const
  return 'failed' as const
}

async function patchPlanTask(planId: string, body: { done?: boolean; text?: string; version?: number }, taskId?: string) {
  const path = taskId ? `/me/plans/${planId}/tasks/${taskId}` : `/me/plans/${planId}/tasks`
  try {
    return await owned(path, 'PATCH', body)
  } catch (error) {
    return taskFailure(error)
  }
}

export async function addPlayPlan(gameId: string, at: number, tasks: string[] = []) {
  try {
    return await owned(`/me/games/${gameId}/plans`, 'POST', { at, tasks })
  } catch (error) {
    const code = failCode(error)
    if (code === 'sealed' || code === 'duplicate' || code === 'invalid' || code === 'too_many') return code
    return 'failed' as const
  }
}

export async function addPlayPlans(gameId: string, startAt: number, endAt: number, tasks: string[] = []) {
  try {
    const result = await api<{ game: Game; added: number; skipped: number }>('POST', `/me/games/${gameId}/plans/batch`, { startAt, endAt, tasks })
    replaceOwned(result.game)
    return { status: 'saved' as const, added: result.added, skipped: result.skipped }
  } catch (error) {
    const code = failCode(error)
    if (code === 'sealed') return { status: 'sealed' as const }
    if (code === 'duplicate') return { status: 'duplicate' as const }
    if (code === 'invalid') return { status: 'invalid' as const }
    if (code === 'inverted') return { status: 'inverted' as const }
    if (code === 'too_long') return { status: 'too-long' as const }
    if (code === 'too_many') return { status: 'too-many' as const }
    if (code === 'not_found') return { status: 'missing' as const }
    return { status: 'failed' as const }
  }
}

export async function setPlanPlayed(gameId: string, planId: string, played: boolean, version?: number) {
  try {
    return await owned(`/me/plans/${planId}`, 'PATCH', { played, version })
  } catch (error) {
    const code = failCode(error)
    if (code === 'conflict') return 'conflict' as const
    if (code === 'missing' || code === 'not_found') return 'missing' as const
    return 'failed' as const
  }
}

export async function setPlanTask(gameId: string, planId: string, taskId: string, done: boolean, version?: number) {
  return patchPlanTask(planId, { done, version }, taskId)
}

export async function addPlanTask(gameId: string, planId: string, text: string, version: number | undefined, idempotencyKey: string) {
  try {
    return await owned(`/me/plans/${planId}/tasks`, 'POST', { text, version, idempotencyKey })
  } catch (error) {
    return taskFailure(error)
  }
}

export async function updatePlanTaskText(gameId: string, planId: string, taskId: string, text: string, version?: number) {
  return patchPlanTask(planId, { text, version }, taskId)
}

export async function removePlanTask(gameId: string, planId: string, taskId: string, version?: number) {
  try {
    return await owned(`/me/plans/${planId}/tasks/${taskId}`, 'DELETE', { version })
  } catch (error) {
    return taskFailure(error)
  }
}

export async function updatePlayPlan(
  gameId: string,
  planId: string,
  patch: { at?: number; played?: boolean; tasks?: { id?: string; text: string; done?: boolean }[]; version?: number },
) {
  try {
    return await owned(`/me/plans/${planId}`, 'PATCH', patch)
  } catch (error) {
    const code = failCode(error)
    if (code === 'sealed') return 'sealed' as const
    if (code === 'duplicate') return 'duplicate' as const
    if (code === 'invalid' || code === 'too_many') return 'invalid' as const
    if (code === 'conflict') return 'conflict' as const
    if (code === 'missing' || code === 'not_found') return 'missing' as const
    return 'failed' as const
  }
}

export async function reschedulePlayPlan(gameId: string, planId: string, at: number, version?: number) {
  const result = await updatePlayPlan(gameId, planId, { at, version })
  if (result === 'missing') return undefined
  return result
}

export async function removePlayPlan(gameId: string, planId: string) {
  try {
    await owned(`/me/plans/${planId}`, 'DELETE')
    return true
  } catch {
    return false
  }
}

export async function restorePlayPlan(gameId: string, plan: { id: string; at: number; played?: boolean; tasks?: { id?: string; text: string; done?: boolean }[] }) {
  try {
    return await owned(`/me/plans/${plan.id}/restore`, 'POST', { userGameId: gameId, at: plan.at, played: plan.played, tasks: plan.tasks ?? [] })
  } catch (error) {
    const code = failCode(error)
    if (code === 'sealed') return 'sealed' as const
    if (code === 'duplicate') return 'duplicate' as const
    return 'failed' as const
  }
}

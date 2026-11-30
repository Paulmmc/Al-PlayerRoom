import type { Game, PlayPlan } from '../types/catalog'
import { findMyGameIndex, getGames, reloadFromStorage, saveGames, setGames } from './game-store'
import { localMidnight, normalizePlans, normalizeTarget } from './normalize'
import { calendarDays, explainPlanRange, freshPlans } from './plan-range'

export { explainPlanRange, newerPlanFirst, dateInputText, parseDateInput } from './plan-range'

function planList(game: Game): PlayPlan[] {
  return game.plans ? [...game.plans] : []
}

function writePlans(index: number, plans: PlayPlan[]): Game | 'failed' {
  const before = getGames()
  const nextGame: Game = { ...before[index], plans: normalizePlans(plans) }
  setGames([...before.slice(0, index), nextGame, ...before.slice(index + 1)])
  try {
    saveGames()
  } catch {
    setGames(before)
    return 'failed'
  }
  return nextGame
}

function locateGame(gameId: string): number {
  let index = findMyGameIndex(gameId)
  if (index < 0) {
    reloadFromStorage()
    index = findMyGameIndex(gameId)
  }
  return index
}

let planSerial = 0

function nextPlanId() {
  planSerial += 1
  return `p-${Date.now()}-${planSerial}`
}

function planDay(at: number) {
  if (typeof at !== 'number' || !Number.isFinite(at)) return null
  const day = localMidnight(at)
  return Number.isFinite(day) ? day : null
}

export function addPlayPlan(
  gameId: string,
  at: number,
  target?: string,
): Game | 'duplicate' | 'invalid' | 'failed' | undefined {
  const index = locateGame(gameId)
  if (index < 0) return undefined
  const day = planDay(at)
  if (day == null) return 'invalid'
  const plans = planList(getGames()[index])
  if (plans.some((plan) => plan.at === day)) return 'duplicate'
  return writePlans(index, [{ id: nextPlanId(), at: day, played: false, target: normalizeTarget(target) }, ...plans])
}

export type PlanBatchResult =
  | { status: 'saved'; added: number; skipped: number }
  | { status: 'duplicate' | 'invalid' | 'inverted' | 'too-long' | 'missing' | 'failed' }

export function addPlayPlans(
  gameId: string,
  startAt: number,
  endAt: number,
  target?: string,
): PlanBatchResult {
  const start = planDay(startAt)
  const end = planDay(endAt)
  if (start == null || end == null) return { status: 'invalid' }
  if (end < start) return { status: 'inverted' }
  const days = calendarDays(start, end)
  if (days === 'too-long') return { status: 'too-long' }
  const index = locateGame(gameId)
  if (index < 0) return { status: 'missing' }
  const existing = planList(getGames()[index])
  const taken = new Set(existing.map((plan) => plan.at))
  const fresh = freshPlans(days, taken, nextPlanId, normalizeTarget(target))
  if (!fresh.length) return { status: 'duplicate' }
  const written = writePlans(index, [...fresh, ...existing])
  if (written === 'failed') return { status: 'failed' }
  return { status: 'saved', added: fresh.length, skipped: days.length - fresh.length }
}

export function togglePlayPlan(gameId: string, planId: string): Game | 'failed' | undefined {
  const index = locateGame(gameId)
  if (index < 0) return undefined
  const plans = planList(getGames()[index])
  if (!plans.some((plan) => plan.id === planId)) return undefined
  return writePlans(
    index,
    plans.map((plan) => (plan.id === planId ? { ...plan, played: !plan.played } : plan)),
  )
}

export function updatePlayPlan(
  gameId: string,
  planId: string,
  patch: { at?: number; target?: string },
): Game | 'duplicate' | 'invalid' | 'failed' | 'missing' | undefined {
  const index = locateGame(gameId)
  if (index < 0) return undefined
  const plans = planList(getGames()[index])
  const current = plans.find((plan) => plan.id === planId)
  if (!current) return 'missing'
  const day = patch.at === undefined ? current.at : planDay(patch.at)
  if (day == null) return 'invalid'
  if (day !== current.at && plans.some((plan) => plan.id !== planId && plan.at === day)) return 'duplicate'
  const target = patch.target === undefined ? normalizeTarget(current.target) : normalizeTarget(patch.target)
  if (day === current.at && target === normalizeTarget(current.target)) return getGames()[index]
  return writePlans(
    index,
    plans.map((plan) => (plan.id === planId ? { ...plan, at: day, target } : plan)),
  )
}

export function reschedulePlayPlan(
  gameId: string,
  planId: string,
  at: number,
): Game | 'duplicate' | 'invalid' | 'failed' | undefined {
  const result = updatePlayPlan(gameId, planId, { at })
  if (result === 'missing') return undefined
  return result
}

export function removePlayPlan(gameId: string, planId: string): boolean {
  const index = locateGame(gameId)
  if (index < 0) return false
  const plans = planList(getGames()[index])
  if (!plans.some((plan) => plan.id === planId)) return false
  return writePlans(
    index,
    plans.filter((plan) => plan.id !== planId),
  ) !== 'failed'
}

export function restorePlayPlan(gameId: string, plan: PlayPlan): Game | 'duplicate' | 'invalid' | 'failed' | undefined {
  const index = locateGame(gameId)
  if (index < 0) return undefined
  const day = planDay(plan.at)
  if (day == null || !plan.id) return 'invalid'
  const plans = planList(getGames()[index])
  if (plans.some((item) => item.at === day || item.id === plan.id)) return 'duplicate'
  return writePlans(index, [...plans, { ...plan, at: day }])
}

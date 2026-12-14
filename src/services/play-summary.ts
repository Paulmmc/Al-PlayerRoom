import type { Game, Platform } from '../types/catalog'
import { shanghaiToday } from './journal-date'

export const SHELF_LIMIT = 8

export type YearFilter = 'all' | 'open' | 'played'

export type ShelfGame = {
  id: string
  title: string
  platform: Platform
  coverImage: string
  coverColor: string
  count: number
  played: number
  open: number
}

export type MonthShelf = {
  month: number
  days: number[]
  games: ShelfGame[]
  blocks: ShelfGame[]
  extra: number
}

export type YearShelf = {
  arrangedDays: number
  played: number
  open: number
  months: MonthShelf[]
}

export type PlatformSummary = {
  games: number
  onShelf: number
  waiting: number
  goals: number
  days: number
}

type PlanRow = {
  game: Game
  at: number
  played: boolean
}

function kept(played: boolean, filter: YearFilter): boolean {
  if (filter === 'open') return !played
  if (filter === 'played') return played
  return true
}

function byCount(a: ShelfGame, b: ShelfGame): number {
  if (b.count !== a.count) return b.count - a.count
  return a.title.localeCompare(b.title, 'zh')
}

export function buildYearShelf(games: Game[], year: number, filter: YearFilter): YearShelf {
  const rows: PlanRow[] = []
  for (const game of games) {
    for (const plan of game.plans ?? []) {
      if (new Date(plan.at).getFullYear() !== year) continue
      if (!kept(plan.played, filter)) continue
      rows.push({ game, at: plan.at, played: plan.played })
    }
  }
  const days = new Set(rows.map((row) => row.at))
  return {
    arrangedDays: days.size,
    played: rows.filter((row) => row.played).length,
    open: rows.filter((row) => !row.played).length,
    months: Array.from({ length: 12 }, (_, month) => monthShelf(rows, year, month)),
  }
}

function monthShelf(rows: PlanRow[], year: number, month: number): MonthShelf {
  const start = new Date(year, month, 1).getTime()
  const end = new Date(year, month + 1, 1).getTime()
  const inMonth = rows.filter((row) => row.at >= start && row.at < end)
  const byGame = new Map<string, ShelfGame>()
  const days = new Set<number>()
  for (const row of inMonth) {
    days.add(row.at)
    const current = byGame.get(row.game.id) ?? {
      id: row.game.id,
      title: row.game.title,
      platform: row.game.platform,
      coverImage: row.game.coverImage,
      coverColor: row.game.coverColor,
      count: 0,
      played: 0,
      open: 0,
    }
    current.count += 1
    if (row.played) current.played += 1
    else current.open += 1
    byGame.set(row.game.id, current)
  }
  const games = [...byGame.values()].sort(byCount)
  return {
    month,
    days: [...days].sort((a, b) => a - b),
    games,
    blocks: games.slice(0, 4),
    extra: Math.max(0, games.length - 4),
  }
}

/** Where week view should land after leaving a month on the year shelf. */
export function weekLanding(year: number, month: number, today: number, days: number[]): number {
  const date = new Date(today)
  if (date.getFullYear() === year && date.getMonth() === month) return today
  return days[0] ?? new Date(year, month, 1).getTime()
}

/** 已勾选的目标条数。同一句话在不同日期或不同记录里各算一条。取消勾选或删除后随之减少。 */
export function doneGoalCount(game: Game): number {
  let goals = 0
  for (const plan of game.plans ?? []) {
    for (const task of plan.tasks ?? []) if (task.done) goals += 1
  }
  return goals
}

export function platformSummary(games: Game[], platform: Platform, today: number): PlatformSummary {
  const mine = games.filter((game) => game.platform === platform)
  const playDays = new Set<number>()
  let waiting = 0
  let goals = 0
  for (const game of mine) {
    for (const plan of game.plans ?? []) {
      if (plan.at >= today && !plan.played) waiting += 1
      if (plan.played) playDays.add(plan.at)
    }
    goals += doneGoalCount(game)
  }
  return {
    games: mine.length,
    onShelf: mine.filter((game) => game.onShelf).length,
    waiting,
    goals,
    days: playDays.size,
  }
}

export function playedDayCount(game: Game): number {
  const days = new Set<number>()
  for (const plan of game.plans ?? []) if (plan.played) days.add(plan.at)
  return days.size
}

export function earliestPlayedAt(game: Game): number | null {
  let earliest: number | null = null
  for (const plan of game.plans ?? []) {
    if (!plan.played) continue
    if (earliest == null || plan.at < earliest) earliest = plan.at
  }
  return earliest
}

export function scheduleLoadSummary(games: Game[], now = Date.now()) {
  const today = shanghaiToday(now)
  let todayOpen = 0
  let futureOpen = 0
  for (const game of games) {
    for (const plan of game.plans ?? []) {
      if (plan.played) continue
      const day = shanghaiToday(plan.at)
      if (day === today) todayOpen += 1
      else if (day > today) futureOpen += 1
    }
  }
  return { todayOpen, futureOpen }
}

export function gamePlayLine(game: Game): string {
  return `达成 ${doneGoalCount(game)} · ${playedDayCount(game)} 天`
}

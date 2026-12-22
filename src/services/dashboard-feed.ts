import type { Game, JournalRecord } from '../types/catalog'
import { shanghaiToday } from './journal-date'
import { newerPlanFirst, parseDateInput } from './plan-range'

export type AdventureMoment = {
  key: string
  gameId: string
  kind: 'journal' | 'goal'
  journalId: string
  planId: string
  taskId: string
  entryDate: string
  text: string
  snippet: boolean
  imageUrl: string
  imageUnavailable: boolean
  at: number
}

export type TodayPlanTask = { id: string; text: string; done: boolean }

export type TodayPlanPreview = {
  gameId: string
  planId: string
  version?: number
  played: boolean
  tasks: TodayPlanTask[]
}

type AdventureSession = {
  picks: AdventureMoment[]
  recentGameIds: string[]
  scrollTop: number
}

let session: AdventureSession | null = null

export function clearAdventureSession() {
  session = null
}

export function adventureSession() {
  return session
}

export function saveAdventureSession(next: AdventureSession) {
  session = {
    picks: next.picks.map((item) => ({ ...item })),
    recentGameIds: [...next.recentGameIds],
    scrollTop: next.scrollTop,
  }
}

export function rememberAdventureScroll(scrollTop: number) {
  if (!session) return
  session.scrollTop = scrollTop
}

/** 今天按上海日期确定，再换成排期使用的当天零点，避免和设备本地的「现在」直接比。 */
export function shanghaiDayKey(now = Date.now()) {
  return parseDateInput(shanghaiToday(now))
}

export function collectMoments(games: Game[], journals: JournalRecord[], options?: { requireOwnership?: boolean }): AdventureMoment[] {
  const requireOwnership = options?.requireOwnership !== false
  const owned = new Set(games.map((game) => game.id))
  const seen = new Set<string>()
  const moments: AdventureMoment[] = []
  for (const journal of journals) {
    if (seen.has(journal.id) || journal.game.removed) continue
    if (requireOwnership && !owned.has(journal.game.userGameId)) continue
    const text = journal.text.trim()
    const image = journal.images.find((item) => item.url)
    const imageUnavailable = journal.imageUnavailable || !image
    if (!text && imageUnavailable) continue
    seen.add(journal.id)
    moments.push({
      key: `journal:${journal.id}`,
      gameId: journal.game.userGameId,
      kind: 'journal',
      journalId: journal.id,
      planId: '',
      taskId: '',
      entryDate: journal.entryDate,
      text,
      snippet: countPoints(text) > 42 || text.includes('\n'),
      imageUrl: imageUnavailable ? '' : image?.url || '',
      imageUnavailable,
      at: journal.at,
    })
  }
  for (const game of games) {
    for (const plan of game.plans || []) {
      for (const task of plan.tasks || []) {
        if (!task.done || !task.text.trim()) continue
        moments.push({
          key: `goal:${plan.id}:${task.id}`,
          gameId: game.id,
          kind: 'goal',
          journalId: '',
          planId: plan.id,
          taskId: task.id,
          entryDate: '',
          text: task.text.trim(),
          snippet: countPoints(task.text.trim()) > 42 || task.text.includes('\n'),
          imageUrl: '',
          imageUnavailable: false,
          at: 0,
        })
      }
    }
  }
  return moments
}

export function pickAdventures(options: {
  moments: AdventureMoment[]
  recentGameIds?: string[]
  previousGameIds?: string[]
  random?: () => number
  limit?: number
}): AdventureMoment[] {
  const random = options.random || Math.random
  const limit = options.limit ?? 3
  const recent = new Set(options.recentGameIds || [])
  const previous = options.previousGameIds || []
  const byGame = new Map<string, AdventureMoment[]>()
  for (const moment of options.moments) {
    const list = byGame.get(moment.gameId) || []
    list.push(moment)
    byGame.set(moment.gameId, list)
  }
  const ids = [...byGame.keys()]
  if (!ids.length || limit <= 0) return []
  let chosen = drawGames(ids, recent, random, Math.min(limit, ids.length))
  const same = sameIds(chosen, previous)
  if (same && ids.length > chosen.length) {
    const others = ids.filter((id) => !previous.includes(id))
    if (others.length >= limit) chosen = drawGames(others, recent, random, limit)
    else if (others.length) {
      const rest = drawGames(ids.filter((id) => !others.includes(id)), recent, random, limit - others.length)
      chosen = [...others, ...rest]
    }
  }
  const picked = chosen.map((id) => pickOne(byGame.get(id) || [], random)).filter((item): item is AdventureMoment => !!item)
  const hero = picked.findIndex((item) => item.imageUrl)
  if (hero > 0) {
    const [main] = picked.splice(hero, 1)
    picked.unshift(main)
  }
  return picked
}

export function reconcileAdventures(
  current: AdventureMoment[],
  moments: AdventureMoment[],
  games: Game[],
  options?: { ownershipKnown?: boolean },
) {
  const ownershipKnown = options?.ownershipKnown !== false
  const owned = new Set(games.map((game) => game.id))
  const byKey = new Map(moments.map((item) => [item.key, item]))
  const kept: AdventureMoment[] = []
  const missingJournalIds: string[] = []
  for (const item of current) {
    if (ownershipKnown && !owned.has(item.gameId)) continue
    const fresh = byKey.get(item.key)
    if (fresh) {
      kept.push(fresh)
      continue
    }
    if (item.kind === 'journal' && item.journalId) missingJournalIds.push(item.journalId)
    else if (!ownershipKnown) kept.push(item)
  }
  return { kept, missingJournalIds }
}

/** 候选里还有当前没在展示的内容时才值得换一组。 */
export function canSwapAdventures(moments: AdventureMoment[], current: AdventureMoment[]) {
  const shown = new Set(current.map((item) => item.key))
  return moments.some((item) => !shown.has(item.key))
}

export function fillAdventureHoles(kept: AdventureMoment[], moments: AdventureMoment[], random: () => number = Math.random) {
  const used = new Set(kept.map((item) => item.gameId))
  const holes = Math.max(0, Math.min(3, moments.length) - kept.length)
  if (!holes) return kept
  const extra = pickAdventures({
    moments: moments.filter((item) => !used.has(item.gameId)),
    previousGameIds: [],
    recentGameIds: [...used],
    random,
    limit: 3 - kept.length,
  })
  return [...kept, ...extra].slice(0, 3)
}

export function todayPlanPreviews(games: Game[], todayAt: number): TodayPlanPreview[] {
  const rows: TodayPlanPreview[] = []
  for (const game of games) {
    for (const plan of game.plans || []) {
      if (plan.at !== todayAt) continue
      const tasks = (plan.tasks || [])
        .filter((task) => task.text.trim())
        .map((task) => ({ id: task.id, text: task.text.trim(), done: task.done }))
      rows.push({
        gameId: game.id,
        planId: plan.id,
        version: plan.version,
        played: plan.played,
        tasks,
      })
    }
  }
  const rank = (row: TodayPlanPreview) => {
    if (!row.played) return 0
    if (row.tasks.some((task) => !task.done)) return 1
    return 2
  }
  rows.sort((left, right) => {
    const group = rank(left) - rank(right)
    return group || newerPlanFirst(left.planId, right.planId)
  })
  return rows
}

export function todayOpenGoals(rows: TodayPlanPreview[]) {
  return rows.reduce((sum, row) => sum + row.tasks.filter((task) => !task.done).length, 0)
}

export function todayAllDone(rows: TodayPlanPreview[]) {
  return rows.length > 0 && rows.every((row) => row.played && row.tasks.every((task) => task.done))
}

function drawGames(ids: string[], recent: Set<string>, random: () => number, count: number) {
  const pool = [...ids]
  const chosen: string[] = []
  while (chosen.length < count && pool.length) {
    const next = takeWeighted(pool, (id) => (recent.has(id) ? 0.35 : 1), random)
    if (!next) break
    chosen.push(next)
    pool.splice(pool.indexOf(next), 1)
  }
  return chosen
}

function pickOne(list: AdventureMoment[], random: () => number) {
  const journals = list.filter((item) => item.kind === 'journal').sort((left, right) => right.at - left.at)
  const goals = list.filter((item) => item.kind === 'goal')
  if (goals.length && (!journals.length || random() < 0.45)) {
    return goals[Math.floor(random() * goals.length)]
  }
  if (!journals.length) return goals[0]
  if (journals.length === 1) return journals[0]
  const split = Math.ceil(journals.length / 2)
  const pool = random() < 0.45 ? journals.slice(split) : journals.slice(0, split)
  return pool[Math.floor(random() * pool.length)] || journals[0]
}

function takeWeighted<T>(items: T[], weight: (item: T) => number, random: () => number) {
  const weights = items.map((item) => weight(item))
  const total = weights.reduce((sum, value) => sum + value, 0)
  if (!items.length || total <= 0) return items[0]
  let cursor = random() * total
  for (let index = 0; index < items.length; index += 1) {
    cursor -= weights[index]
    if (cursor <= 0) return items[index]
  }
  return items[items.length - 1]
}

function sameIds(left: string[], right: string[]) {
  if (!right.length || left.length !== right.length) return false
  const other = new Set(right)
  return left.every((id) => other.has(id))
}

function countPoints(value: string) {
  return Array.from(value).length
}

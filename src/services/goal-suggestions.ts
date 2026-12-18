import { GOAL_TEMPLATES, type GoalTemplate } from '../data/goal-templates'
import { localMidnight } from './normalize'

export const GOAL_LIMIT = 10
const PAGE = 3

export type GoalSource = 'general' | 'edition' | 'continue'

export type GoalDraft = { key: string; id?: string; text: string; done: boolean }

export type GoalSuggestion = {
  id: string
  text: string
  spoiler: boolean
  repeatable: boolean
}

type HistoryPlan = {
  id: string
  at: number
  tasks?: { id: string; text: string; done: boolean }[]
}

export type SuggestionEmpty = '' | 'no-game' | 'no-edition' | 'single-day' | 'no-history' | 'history-failed'

export type SuggestionView = {
  items: GoalSuggestion[]
  spoilers: GoalSuggestion[]
  group: number
  groupCount: number
  canShuffle: boolean
  empty: SuggestionEmpty
  sourceAt?: number
}

export function normalizeGoalText(value: string) {
  return Array.from(value.trim()).slice(0, 80).join('')
}

export function goalRoom(tasks: { text: string }[]) {
  const used = tasks.filter((task) => task.text.trim()).length
  return Math.max(0, GOAL_LIMIT - used)
}

export function goalAlready(tasks: { text: string }[], text: string) {
  const next = normalizeGoalText(text)
  return !!next && tasks.some((task) => normalizeGoalText(task.text) === next)
}

/** 先填已有空行，再新开一行。相同文字只加一次。 */
export function acceptGoalText(tasks: GoalDraft[], raw: string, now = Date.now()) {
  const text = normalizeGoalText(raw)
  if (!text) return { tasks, status: 'full' as const }
  if (goalAlready(tasks, text)) return { tasks, status: 'duplicate' as const }
  const empty = tasks.find((task) => !task.text.trim())
  if (empty) {
    return {
      tasks: tasks.map((task) => (task.key === empty.key ? { ...task, text } : task)),
      status: 'added' as const,
      key: empty.key,
    }
  }
  if (tasks.length >= GOAL_LIMIT) return { tasks, status: 'full' as const }
  const key = `d-${now}-${tasks.length}`
  return { tasks: [...tasks, { key, text, done: false }], status: 'added' as const, key }
}

function allows(item: { repeatable: boolean }, mode: 'day' | 'range') {
  return mode === 'day' || item.repeatable
}

function pageOf<T>(items: T[], group: number) {
  const groupCount = Math.ceil(items.length / PAGE)
  if (!groupCount) return { items: [] as T[], group: 0, groupCount: 0 }
  const index = ((group % groupCount) + groupCount) % groupCount
  return { items: items.slice(index * PAGE, index * PAGE + PAGE), group: index, groupCount }
}

function fromTemplate(item: GoalTemplate): GoalSuggestion {
  return { id: item.id, text: item.text, spoiler: item.spoiler, repeatable: item.repeatable }
}

function previousOpen(plans: HistoryPlan[], before: number | undefined) {
  if (!Number.isFinite(before)) return undefined
  const day = localMidnight(before as number)
  return plans
    .filter((plan) => localMidnight(plan.at) < day && (plan.tasks ?? []).some((task) => !task.done && task.text.trim()))
    .sort((left, right) => right.at - left.at)[0]
}

export function goalSuggestions(input: {
  source: GoalSource
  mode: 'day' | 'range'
  hasGame: boolean
  editionId?: string
  plans?: HistoryPlan[]
  before?: number
  historyFailed?: boolean
  group?: number
}): SuggestionView {
  const group = input.group ?? 0
  if (input.source === 'general') {
    const open = GOAL_TEMPLATES.filter((item) => !item.editions.length && !item.spoiler && allows(item, input.mode)).map(fromTemplate)
    const spoilers = GOAL_TEMPLATES.filter((item) => !item.editions.length && item.spoiler && allows(item, input.mode)).map(fromTemplate)
    const paged = pageOf(open, group)
    return { ...paged, spoilers, canShuffle: paged.groupCount > 1, empty: '' }
  }

  if (!input.hasGame) {
    return { items: [], spoilers: [], group: 0, groupCount: 0, canShuffle: false, empty: 'no-game' }
  }

  if (input.source === 'edition') {
    const mine = GOAL_TEMPLATES.filter((item) => input.editionId && item.editions.includes(input.editionId))
    const open = mine.filter((item) => !item.spoiler && allows(item, input.mode)).map(fromTemplate)
    const spoilers = mine.filter((item) => item.spoiler && allows(item, input.mode)).map(fromTemplate)
    const hiddenByMode = mine.some((item) => !allows(item, input.mode))
    const paged = pageOf(open, group)
    let empty: SuggestionEmpty = ''
    if (!open.length && !spoilers.length) empty = hiddenByMode ? 'single-day' : 'no-edition'
    return { ...paged, spoilers, canShuffle: paged.groupCount > 1, empty }
  }

  if (input.historyFailed) {
    return { items: [], spoilers: [], group: 0, groupCount: 0, canShuffle: false, empty: 'history-failed' }
  }
  const plan = previousOpen(input.plans ?? [], input.before)
  if (!plan) {
    return { items: [], spoilers: [], group: 0, groupCount: 0, canShuffle: false, empty: 'no-history' }
  }
  const copied = (plan.tasks ?? [])
    .filter((task) => !task.done && task.text.trim())
    .map((task) => ({
      id: `continue-${plan.id}-${task.id}`,
      text: task.text.trim(),
      spoiler: false,
      repeatable: false,
    }))
  const open = copied.filter((item) => allows(item, input.mode))
  const paged = pageOf(open, group)
  return {
    ...paged,
    spoilers: [],
    canShuffle: paged.groupCount > 1,
    empty: open.length ? '' : 'single-day',
    sourceAt: plan.at,
  }
}

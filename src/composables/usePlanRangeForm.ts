import { sealedPlanMessage } from '../services/seal'
import { reactive } from 'vue'
import {
  addPlayPlan,
  addPlayPlans,
  dateInputText,
  explainPlanRange,
  localMidnight,
  parseDateInput,
} from '../services/catalog'
import type { Game, PlayPlan } from '../types/catalog'
import { acceptGoalText } from '../services/goal-suggestions'

export const planModes = [
  { value: 'day', label: '单日' },
  { value: 'range', label: '连续日期' },
]

type PlanGame = { id: string; plans?: PlayPlan[] }
type Preview = { reason: string; total: number | null; added: number | null; skipped: number | null }

function preview(reason: string, extra: Partial<Preview> = {}): Preview {
  return { reason, total: null, added: null, skipped: null, ...extra }
}

const dayMessages: Record<string, string> = {
  duplicate: '这一天已经排过这款',
  invalid: '请选择有效日期',
  too_many: '一次最多10项目标',
  sealed: sealedPlanMessage,
  failed: '保存失败',
}

const rangeMessages: Record<string, string> = {
  duplicate: '这些日期都已安排过这款',
  invalid: '请选择有效日期',
  inverted: '结束日期不能早于开始日期',
  'too-long': '一次最多安排366天',
  'too-many': '一次最多10项目标',
  sealed: sealedPlanMessage,
  failed: '保存失败',
  missing: '没有这款游戏',
}

export type TaskDraft = { key: string; id?: string; text: string; done: boolean }

function trimTask(value: string) {
  const points = Array.from(value)
  return points.length > 80 ? points.slice(0, 80).join('') : value
}

export function isStoredGame(result: unknown): result is Game {
  return !!result && typeof result === 'object' && 'platform' in result && 'title' in result
}

export function usePlanRangeForm() {
  let rangeInitialized = false
  const today = dateInputText(Date.now())
  const state = reactive({
    mode: 'day' as 'day' | 'range',
    dayText: today,
    startText: today,
    endText: today,
    tasks: [] as TaskDraft[],
    saving: false,
  })

  function reset(at = Date.now()) {
    rangeInitialized = false
    const text = dateInputText(at)
    state.mode = 'day'
    state.dayText = text
    state.startText = text
    state.endText = text
    state.tasks = []
    state.saving = false
  }

  function addTask() {
    if (state.tasks.length >= 10) return false
    state.tasks.push({ key: `d-${Date.now()}-${state.tasks.length}`, text: '', done: false })
    return true
  }

  function acceptSuggestion(text: string) {
    if (state.saving) return { status: 'full' as const }
    const result = acceptGoalText(state.tasks, text)
    if (result.status === 'added') state.tasks = result.tasks
    return result
  }

  function removeTask(key: string) {
    state.tasks = state.tasks.filter((task) => task.key !== key)
  }

  function setTaskText(key: string, value: string) {
    const task = state.tasks.find((item) => item.key === key)
    if (task) task.text = trimTask(value)
  }

  function taskPayload() {
    return state.tasks
      .map((task) => ({ id: task.id, text: task.text.trim(), done: task.done }))
      .filter((task) => task.text)
      .slice(0, 10)
      .map((task) => ({ ...task, text: trimTask(task.text) }))
  }

  function setMode(value: string) {
    if (value === 'range' && !rangeInitialized) {
      state.startText = state.dayText
      state.endText = state.dayText
      rangeInitialized = true
    }
    if (value === 'day' || value === 'range') state.mode = value
  }

  function describe(game: PlanGame | undefined) {
    if (state.mode === 'day') {
      if (!game) return preview('先选择一款游戏')
      if (!Number.isFinite(parseDateInput(state.dayText))) return preview('请选择有效日期')
      if (game.plans?.some((plan) => plan.at === parseDateInput(state.dayText))) return preview('这一天已经排过这款')
      return preview('')
    }
    const start = parseDateInput(state.startText)
    const end = parseDateInput(state.endText)
    const known = game ? new Set((game.plans ?? []).map((plan) => localMidnight(plan.at))) : null
    const explained = explainPlanRange(start, end, known)
    if (explained.status === 'invalid') return preview('请选择有效日期')
    if (explained.status === 'inverted') return preview('结束日期不能早于开始日期')
    if (explained.status === 'too-long') return preview('一次最多安排366天')
    if (!game) return preview('先选择一款游戏', { total: explained.total })
    if (explained.status !== 'ready') return preview('没有这款游戏')
    const reason = explained.added === 0 ? '这些日期都已安排过这款' : ''
    return preview(reason, { total: explained.total, added: explained.added, skipped: explained.skipped })
  }

  async function save(game: PlanGame | undefined): Promise<{ close: boolean; toast: string }> {
    if (state.saving) return { close: false, toast: '' }
    const view = describe(game)
    if (view.reason || !game) return { close: false, toast: '' }
    state.saving = true
    try {
      const texts = taskPayload().map((task) => task.text)
      if (state.mode === 'day') {
        const result = await addPlayPlan(game.id, parseDateInput(state.dayText), texts)
        if (isStoredGame(result)) return { close: true, toast: '' }
        return { close: false, toast: dayMessages[String(result)] || '没有这款游戏' }
      }
      const result = await addPlayPlans(game.id, parseDateInput(state.startText), parseDateInput(state.endText), texts)
      if (result.status === 'saved') {
        const toast = result.skipped > 0
          ? `新增${result.added}天，跳过${result.skipped}天`
          : `已安排${result.added}天`
        return { close: true, toast }
      }
      return { close: false, toast: rangeMessages[result.status] || '没有这款游戏' }
    } finally {
      state.saving = false
    }
  }

  return Object.assign(state, { reset, setMode, addTask, removeTask, setTaskText, acceptSuggestion, taskPayload, describe, save })
}

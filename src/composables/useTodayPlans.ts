import { computed, onUnmounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { listMyGames, setPlanPlayed, setPlanTask, updatePlayPlan } from '../services/catalog'
import { todayPlanPreviews } from '../services/dashboard-feed'
import type { TodayPlanPreview, TodayPlanTask } from '../services/dashboard-feed'
import type { Game } from '../types/catalog'
import { useCue } from './useMotion'

type Change = { taskId: string; done: boolean }
type Undo = { before: TodayPlanPreview; version: number; count: number }

export function useTodayPlans(games: Ref<Game[]>, day: Ref<number>, reload: () => Promise<void>) {
  const saved = computed(() => todayPlanPreviews(games.value, day.value))
  const order = ref<string[]>([])
  const expanded = ref<Record<string, boolean>>({})
  const pending = ref<Record<string, Change[]>>({})
  const playing = ref<Record<string, boolean>>({})
  const undo = ref<Undo | null>(null)
  const { cue: tick, play: pulse } = useCue()
  const { cue: completed, play: celebrate, clear: clearCelebration } = useCue()
  let undoTimer: ReturnType<typeof setTimeout> | undefined
  let visit = 0

  function clearUndo() {
    clearTimeout(undoTimer)
    undo.value = null
  }

  function leave() {
    visit++
    clearUndo()
    clearCelebration()
  }
  onUnmounted(leave)
  watch(day, () => {
    leave()
    order.value = []
    expanded.value = {}
  }, { flush: 'sync' })

  // Keep positions stable while progress changes the normal sorting priority.
  watch(saved, rows => {
    const ids = new Set(rows.map(row => row.planId))
    const retained = order.value.filter(id => ids.has(id))
    const known = new Set(retained)
    for (const row of rows) {
      if (known.has(row.planId)) continue
      retained.push(row.planId)
      expanded.value[row.planId] = !row.played || row.tasks.some(task => !task.done)
    }
    order.value = retained
    if (undo.value) {
      const current = rows.find(row => row.planId === undo.value?.before.planId)
      if (current?.version !== undo.value.version) clearUndo()
    }
  }, { immediate: true })

  // Project queued changes onto the last server response, including other rows in flight.
  const todayRows = computed(() => {
    const byId = new Map(saved.value.map(row => [row.planId, row]))
    return order.value.flatMap(id => {
      const row = byId.get(id)
      if (!row) return []
      const changes = pending.value[id] || []
      const played = playing.value[id] ?? row.played
      const tasks = row.tasks.map(task => {
        const change = changes.find(item => item.taskId === task.id)
        const done = playing.value[id] === true || (change?.done ?? task.done)
        return { ...task, done }
      })
      return [{ ...row, played, tasks }]
    })
  })

  function invalidate(id: string) {
    if (undo.value?.before.planId === id) clearUndo()
    if (completed.value === id) clearCelebration()
  }

  async function failed(error: string, token: number) {
    if (token !== visit) return
    if (error === 'conflict' || error === 'missing') {
      uni.showToast({ title: '安排已变化，正在刷新', icon: 'none' })
      await reload()
    } else {
      uni.showToast({ title: '保存失败，请重试', icon: 'none' })
    }
  }

  async function toggleTodayTask(row: TodayPlanPreview, task: TodayPlanTask) {
    const id = row.planId
    if (playing.value[id] !== undefined || pending.value[id]?.length === 0) return
    if (!pending.value[id]) pending.value[id] = []
    const queue = pending.value[id]
    if (queue.some(change => change.taskId === task.id)) return
    invalidate(id)
    queue.push({ taskId: task.id, done: !task.done })
    if (!task.done) pulse(task.id, 190)
    if (queue.length > 1) return
    const token = visit
    while (queue.length) {
      const current = saved.value.find(item => item.planId === id)
      if (!current) break
      const change = queue[0]
      const result = await setPlanTask(row.gameId, id, change.taskId, change.done, current.version)
      queue.shift()
      if (typeof result === 'string') {
        if (result === 'conflict' || result === 'missing') queue.length = 0
        await failed(result, token)
      } else {
        games.value = listMyGames()
        const updated = saved.value.find(item => item.planId === id)
        if (token === visit && !queue.length && change.done && updated?.tasks.length &&
            updated.tasks.every(item => item.done)) celebrate(id, 380)
      }
    }
    delete pending.value[id]
  }

  async function markTodayPlayed(row: TodayPlanPreview, event: unknown) {
    const played = (event as { detail?: { value?: boolean } }).detail?.value
    const id = row.planId
    if (typeof played !== 'boolean' || played === row.played || pending.value[id] ||
        playing.value[id] !== undefined) return
    invalidate(id)
    const token = visit
    playing.value[id] = played
    const result = await setPlanPlayed(row.gameId, id, played, row.version)
    delete playing.value[id]
    if (typeof result === 'string') return failed(result, token)
    games.value = listMyGames()
    const updated = saved.value.find(item => item.planId === id)
    if (token !== visit || !played || !updated?.played || updated.version == null) return
    const count = row.tasks.filter(task => !task.done).length
    if (count) celebrate(id, 380)
    clearUndo()
    undo.value = { before: row, version: updated.version, count }
    undoTimer = setTimeout(clearUndo, 5000)
  }

  async function undoPlayed() {
    if (!undo.value) return
    const { before, version } = undo.value
    const id = before.planId
    invalidate(id)
    const token = visit
    playing.value[id] = before.played
    // A single versioned PATCH restores the original IDs, order and completion flags.
    const result = await updatePlayPlan(before.gameId, id, {
      played: before.played, tasks: before.tasks, version,
    })
    delete playing.value[id]
    if (typeof result === 'string') return failed(result, token)
    games.value = listMyGames()
  }

  return {
    todayRows, expanded, pending, playing, undo, tick, completed,
    toggleTodayTask, markTodayPlayed, undoPlayed, leave,
  }
}

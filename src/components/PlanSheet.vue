<template>
  <view class="overlay" :class="{ animated: !quietMotion, closing }" :style="sheetStyle" @touchmove.stop.prevent @click.self="requestClose">
    <view class="sheet" :style="panelStyle" @click.stop>
      <view class="handle" />
      <view v-if="step === 'choose'" class="heading">
        <button class="back" :disabled="saving" @click="backToForm">‹ 返回安排</button>
        <text class="heading-title">选择游戏</text>
      </view>
      <view v-else class="heading">
        <text class="heading-title">安排游玩</text>
        <button class="close" aria-label="关闭排期面板" :disabled="saving" @click="requestClose">×</button>
      </view>

      <view v-if="loading" class="status">正在读取游戏库</view>
      <view v-else-if="loadError && !library.length" class="status">
        <text>{{ loadError }}</text>
        <button class="link" @click="loadLibrary">重试</button>
      </view>

      <template v-else-if="step === 'choose'">
        <view class="search-row">
          <input v-model="keyword" class="search" placeholder="搜索游戏名称" :disabled="saving" :adjust-position="false" />
          <button v-if="keyword" class="clear" aria-label="清空搜索" @click="keyword = ''">×</button>
        </view>
        <scroll-view class="games" scroll-y :scroll-top="chooseScroll" @scroll="onChooseScroll">
          <view v-for="item in matches" :key="item.id" class="game" @click="pick(item.id)">
            <image v-if="item.coverImage" class="cover" :src="item.coverImage" mode="aspectFill" />
            <view v-else class="cover" :style="{ background: item.coverColor }" />
            <view class="game-copy">
              <text class="name">{{ item.title }}</text>
              <text class="muted">{{ PLATFORM_LABELS[item.platform] }}</text>
            </view>
            <text class="check" :class="{ selected: selectedId === item.id }">{{ selectedId === item.id ? '✓' : '○' }}</text>
          </view>
          <text v-if="library.length && !matches.length" class="hint">没有找到这款游戏</text>
          <view v-if="!playable.length" class="hint">
            <text>{{ library.length ? sealedPlanMessage : '先往游戏库添加一款游戏' }}</text>
            <button v-if="!library.length" class="link" @click="goAdd">去添加</button>
          </view>
        </scroll-view>
      </template>

      <template v-else>
        <scroll-view class="body" scroll-y :scroll-into-view="taskAnchor">
          <view class="picked" @click="openChoose">
            <image v-if="selectedGame?.coverImage" class="cover" :src="selectedGame.coverImage" mode="aspectFill" />
            <view v-else class="cover" :style="{ background: selectedGame?.coverColor || 'var(--track)' }" />
            <view class="game-copy">
              <text class="name">{{ selectedGame ? selectedGame.title : '选择游戏' }}</text>
              <text v-if="selectedGame" class="muted">{{ PLATFORM_LABELS[selectedGame.platform] }}</text>
              <text v-else-if="missingSelection" class="muted">这款游戏已不在库里，请重新选择</text>
            </view>
            <text class="change">{{ selectedGame ? '更换　›' : '›' }}</text>
          </view>
          <text v-if="loadError" class="hint">{{ loadError }}</text>
          <SlidePick :options="planModes" :value="form.mode" v-bind="pickColors" @pick="setMode" />
          <template v-if="form.mode === 'day'">
            <picker mode="date" :value="form.dayText" :disabled="saving" @change="form.dayText = $event.detail.value">
              <view class="date"><text>{{ dayLabel }}</text><text>⌄</text></view>
            </picker>
            <view class="shortcuts">
              <button :class="{ active: form.dayText === todayText }" :disabled="saving" @click="setDay(0)">今天</button>
              <button :class="{ active: form.dayText === tomorrowText }" :disabled="saving" @click="setDay(1)">明天</button>
            </view>
          </template>
          <template v-else>
            <picker mode="date" :value="form.startText" :disabled="saving" @change="form.startText = $event.detail.value"><view class="date"><text>开始日期</text><text>{{ form.startText }}　›</text></view></picker>
            <picker mode="date" :value="form.endText" :disabled="saving" @change="form.endText = $event.detail.value"><view class="date"><text>结束日期</text><text>{{ form.endText }}　›</text></view></picker>
            <text v-if="rangeLine" class="muted">{{ rangeLine }}</text>
          </template>
          <view class="target">
            <text class="muted">{{ form.mode === 'day' ? '本次目标（选填）' : '共同目标（选填）' }}</text>
            <text class="muted">已选 {{ filledGoals }}/10</text>
            <button v-if="!suggestOpen" class="add-task" :disabled="saving" @click="suggestOpen = true">＋ 从推荐中选择</button>
            <view v-else class="suggests">
              <view class="suggest-head">
                <text class="muted">不知道做什么？选一个目标</text>
                <button class="link" :disabled="saving" @click="suggestOpen = false">收起</button>
              </view>
              <view class="suggest-pick">
                <SlidePick :options="goalSources" :value="goalSource" v-bind="pickColors" @pick="setGoalSource" />
              </view>
              <text v-if="suggestion.sourceAt && suggestion.items.length" class="muted">来自{{ monthDay(suggestion.sourceAt) }}</text>
              <text v-if="suggestHint" class="muted">{{ suggestHint }}</text>
              <button v-if="suggestAction" class="link" :disabled="saving" @click="suggestAction.run">{{ suggestAction.label }}</button>
              <view v-for="item in suggestion.items" :key="item.id" class="suggest">
                <text class="suggest-text">{{ item.text }}</text>
                <button class="suggest-add" :disabled="saving || goalLocked(item.text)" @click="takeSuggestion(item.text)">
                  {{ goalAlready(form.tasks, item.text) ? '已加入' : '＋' }}
                </button>
              </view>
              <button v-if="suggestion.canShuffle" class="link" :disabled="saving" @click="shuffleGoals">换一组</button>
              <button v-if="suggestion.spoilers.length" class="link" :disabled="saving" @click="spoilersOpen = !spoilersOpen">
                {{ spoilersOpen ? '收起剧透目标' : '包含剧透的目标' }}
              </button>
              <template v-if="spoilersOpen">
                <view v-for="item in suggestion.spoilers" :key="item.id" class="suggest">
                  <text class="suggest-text">{{ item.text }}</text>
                  <button class="suggest-add" :disabled="saving || goalLocked(item.text)" @click="takeSuggestion(item.text)">
                    {{ goalAlready(form.tasks, item.text) ? '已加入' : '＋' }}
                  </button>
                </view>
              </template>
              <text class="muted">还可加入 {{ goalRoom(form.tasks) }} 项</text>
              <text v-if="!goalRoom(form.tasks)" class="muted">一次最多10项目标</text>
            </view>
            <text v-if="checkGoals" class="muted">这些目标是换游戏前写下的，看看还适不适用</text>
            <view v-for="task in form.tasks" :id="'task-' + task.key" :key="task.key" class="task-edit" :class="{ 'pr-fade': arrived[task.key] && !quietMotion }">
              <input
                class="task-input"
                :value="task.text"
                placeholder="写下这项目标"
                :disabled="saving"
                :focus="focusKey === task.key"
                :adjust-position="true"
                @focus="focusKey = task.key"
                @blur="focusKey = ''"
                @input="onTask(task.key, $event)"
              />
              <text v-if="focusKey === task.key || points(task.text) >= 80" class="count">{{ points(task.text) }}/80</text>
              <button class="remove-task" aria-label="删除目标" :disabled="saving" @click="form.removeTask(task.key)">
                <svg class="trash" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4.5 7h15M9 7V5.2h6V7M7.2 7l.8 12.2h8l.8-12.2" />
                </svg>
              </button>
            </view>
            <button v-if="form.tasks.length < 10" class="add-task" :disabled="saving" @click="addTask">＋ 自己写目标</button>
            <text v-if="form.mode === 'range' && preview.added != null" class="muted">应用到新增的每一天，已有安排保留</text>
          </view>
        </scroll-view>
        <view class="footer">
          <text v-if="reason" class="hint">{{ reason }}</text>
          <button class="submit" :disabled="!!reason || saving" @click="save">加入排期</button>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { quietMotion } from '../composables/useMotion'
import SlidePick from './SlidePick.vue'
import { planModes, usePlanRangeForm } from '../composables/usePlanRangeForm'
import { goalAlready, goalRoom, goalSuggestions, type GoalSource } from '../services/goal-suggestions'
import { dateInputText, libraryError, listMyGames, localMidnight, parseDateInput, reloadFromStorage } from '../services/catalog'
import { appearanceTheme } from '../services/appearance'
import { isSealed, openGames, sealedPlanMessage } from '../services/seal'
import { PLATFORM_LABELS } from '../types/catalog'

const props = defineProps<{
  initialDate: number
  gameId?: string
}>()
const emit = defineEmits<{
  close: []
  saved: [message: string]
}>()

const alive = ref(true)
const closing = ref(false)
let exitTimer: ReturnType<typeof setTimeout> | undefined
function exitSheet() {
  if (closing.value || !alive.value) return
  if (quietMotion.value) return emit('close')
  closing.value = true
  exitTimer = setTimeout(() => { if (alive.value) emit('close') }, 160)
}
const loading = ref(true)
const loadError = ref('')
const ready = ref(false)
const missingSelection = ref(false)
const step = ref<'form' | 'choose'>(props.gameId ? 'form' : 'choose')
const library = ref(listMyGames())
const selectedId = ref(props.gameId ?? '')
const keyword = ref('')
const saving = ref(false)
const keyboardHeight = ref(0)
const focusKey = ref('')
const taskAnchor = ref('')
const chooseTop = ref(0)
const chooseScroll = ref(0)
const form = usePlanRangeForm()
form.reset(props.initialDate)
const goalSources = [
  { value: 'general', label: '通用目标' },
  { value: 'edition', label: '这款游戏' },
  { value: 'continue', label: '继续上次' },
]
const suggestOpen = ref(true)
const goalSource = ref<GoalSource>('general')
const goalGroup = ref({ general: 0, edition: 0, continue: 0 })
const spoilersOpen = ref(false)
const checkGoals = ref(false)
const arrived = ref<Record<string, boolean>>({})

const theme = appearanceTheme
const panelStyle = computed(() => {
  if (keyboardHeight.value > 0) {
    return {
      top: 'auto',
      bottom: `${keyboardHeight.value}px`,
      height: `min(68vh, calc(100vh - ${keyboardHeight.value + 24}px))`,
    }
  }
  return { top: '8vh', bottom: 'auto', height: '68vh' }
})
const sheetStyle = computed(() => ({
  '--card': theme.value.cardBg, '--text': theme.value.text, '--muted': theme.value.muted,
  '--accent': theme.value.accent, '--track': theme.value.tabBg, '--on-accent': theme.value.tabActiveText,
  '--nest': theme.value.nestBg,
}))
const pickColors = computed(() => ({ track: theme.value.tabBg, thumb: theme.value.tabActiveBg, active: theme.value.tabActiveText, muted: theme.value.muted, accent: theme.value.accent }))
const playable = computed(() => openGames(library.value))
const matches = computed(() => playable.value.filter((game) => game.title.toLowerCase().includes(keyword.value.trim().toLowerCase())))
const selectedGame = computed(() => library.value.find((game) => game.id === selectedId.value))
const preview = computed(() => form.describe(selectedGame.value))
const todayText = dateInputText(Date.now())
const tomorrow = new Date()
tomorrow.setDate(tomorrow.getDate() + 1)
const tomorrowText = dateInputText(tomorrow.getTime())
const dayLabel = computed(() => labelDate(form.dayText))
const rangeLine = computed(() => {
  const view = preview.value
  if (view.total == null) return ''
  if (view.added == null) return `共 ${view.total} 天`
  return `共 ${view.total} 天 · 新增 ${view.added} 天 · 跳过 ${view.skipped} 天`
})
const reason = computed(() => {
  if (!ready.value) return loadError.value || '游戏库暂时没有连上'
  if (isSealed(selectedGame.value)) return sealedPlanMessage
  return preview.value.reason
})
const filledGoals = computed(() => form.tasks.filter((task) => task.text.trim()).length)
const goalBefore = computed(() => parseDateInput(form.mode === 'day' ? form.dayText : form.startText))
const suggestion = computed(() => goalSuggestions({
  source: goalSource.value,
  mode: form.mode,
  hasGame: !!selectedGame.value,
  editionId: selectedGame.value?.editionId,
  plans: selectedGame.value?.plans,
  before: goalBefore.value,
  historyFailed: !ready.value && !!loadError.value,
  group: goalGroup.value[goalSource.value],
}))
const suggestHint = computed(() => {
  if (suggestion.value.empty === 'no-game') return '先选择一款游戏'
  if (suggestion.value.empty === 'no-edition') return '这款游戏还没有专属目标'
  if (suggestion.value.empty === 'single-day') {
    return goalSource.value === 'continue' ? '继续上次的目标适合单日安排' : '一次性目标适合单日安排'
  }
  if (suggestion.value.empty === 'no-history') return '还没有可继续的目标'
  if (suggestion.value.empty === 'history-failed') return '上次的目标没有读出来'
  return ''
})
const suggestAction = computed(() => {
  if (suggestion.value.empty === 'no-edition' || suggestion.value.empty === 'no-history') {
    return { label: '看看通用目标', run: () => { goalSource.value = 'general' } }
  }
  if (suggestion.value.empty === 'single-day') return { label: '改用单日', run: () => form.setMode('day') }
  if (suggestion.value.empty === 'history-failed') return { label: '重试', run: () => { void loadLibrary() } }
  return null
})

function points(value: string) {
  return Array.from(value).length
}

function monthDay(at: number) {
  const date = new Date(at)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function setGoalSource(value: string) {
  if (saving.value) return
  if (value === 'general' || value === 'edition' || value === 'continue') {
    goalSource.value = value
    spoilersOpen.value = false
  }
}

function shuffleGoals() {
  if (saving.value) return
  goalGroup.value = { ...goalGroup.value, [goalSource.value]: goalGroup.value[goalSource.value] + 1 }
}

function goalLocked(text: string) {
  return !goalAlready(form.tasks, text) && goalRoom(form.tasks) <= 0
}

function markArrived(key: string) {
  arrived.value = { ...arrived.value, [key]: false }
  nextTick(() => {
    arrived.value = { ...arrived.value, [key]: true }
    taskAnchor.value = ''
    nextTick(() => { taskAnchor.value = `task-${key}` })
  })
}

function takeSuggestion(text: string) {
  if (saving.value) return
  const outcome = form.acceptSuggestion(text)
  if (outcome.status === 'full') uni.showToast({ title: '一次最多10项目标', icon: 'none' })
  if (outcome.status === 'added' && outcome.key) markArrived(outcome.key)
}

function labelDate(text: string) {
  const at = parseDateInput(text)
  if (!Number.isFinite(at)) return '选择日期'
  const date = new Date(at)
  const year = date.getFullYear() !== new Date().getFullYear() ? `${date.getFullYear()}年` : ''
  const weekday = '周' + '日一二三四五六'[date.getDay()]
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${weekday}`
}

function hasDraft() {
  return form.tasks.some((task) => task.text.trim())
}

async function loadLibrary() {
  loading.value = true
  const ok = await reloadFromStorage()
  if (!alive.value) return
  library.value = listMyGames()
  ready.value = ok
  loadError.value = ok ? '' : libraryError() || '游戏库暂时没有连上'
  if (selectedId.value && !library.value.some((game) => game.id === selectedId.value)) {
    selectedId.value = ''
    missingSelection.value = true
    step.value = 'form'
  } else if (!props.gameId && !selectedId.value) {
    step.value = 'choose'
  }
  loading.value = false
}

function pick(id: string) {
  if (saving.value) return
  if (selectedId.value && selectedId.value !== id && hasDraft()) checkGoals.value = true
  selectedId.value = id
  missingSelection.value = false
  spoilersOpen.value = false
  goalGroup.value = { ...goalGroup.value, edition: 0, continue: 0 }
  step.value = 'form'
}

function openChoose() {
  if (saving.value) return
  chooseScroll.value = 0
  nextTick(() => { chooseScroll.value = chooseTop.value })
  step.value = 'choose'
}

function onChooseScroll(event: Event) {
  const top = (event as unknown as { detail?: { scrollTop?: number } }).detail?.scrollTop
  if (typeof top === 'number') chooseTop.value = top
}

function onTask(key: string, event: Event) {
  const value = (event as unknown as { detail?: { value?: string } }).detail?.value ?? ''
  form.setTaskText(key, value)
}

function addTask() {
  if (!form.addTask()) {
    uni.showToast({ title: '一次最多10项目标', icon: 'none' })
    return
  }
  const task = form.tasks[form.tasks.length - 1]
  focusKey.value = task.key
  taskAnchor.value = ''
  nextTick(() => { taskAnchor.value = `task-${task.key}` })
}

function setDay(offset: number) {
  const date = new Date(localMidnight())
  date.setDate(date.getDate() + offset)
  form.dayText = dateInputText(date.getTime())
}

function setMode(value: string) {
  if (!saving.value) form.setMode(value)
}

function backToForm() {
  if (!saving.value) step.value = 'form'
}

function requestClose() {
  if (!alive.value || closing.value || saving.value) return
  if (!hasDraft()) {
    exitSheet()
    return
  }
  uni.showModal({
    title: '放弃本次安排？',
    confirmText: '放弃',
    cancelText: '继续填写',
    success: (result) => {
      if (result.confirm && alive.value) exitSheet()
    },
  })
}

function back() {
  if (!alive.value || closing.value || saving.value) return
  if (step.value === 'choose') {
    step.value = 'form'
    return
  }
  requestClose()
}

function goAdd() {
  if (saving.value) return
  const leave = () => {
    if (!alive.value) return
    emit('close')
    uni.navigateTo({ url: '/pages/catalog/index' })
  }
  if (!hasDraft()) {
    leave()
    return
  }
  uni.showModal({
    title: '放弃本次安排？',
    confirmText: '放弃',
    cancelText: '继续填写',
    success: (result) => {
      if (result.confirm) leave()
    },
  })
}

async function save() {
  if (reason.value || saving.value) return
  saving.value = true
  const ok = await reloadFromStorage()
  if (!alive.value) return
  library.value = listMyGames()
  if (!ok) {
    ready.value = false
    loadError.value = libraryError() || '游戏库暂时没有连上'
    saving.value = false
    return
  }
  ready.value = true
  if (!library.value.some((game) => game.id === selectedId.value)) {
    selectedId.value = ''
    missingSelection.value = true
    saving.value = false
    return
  }
  if (isSealed(selectedGame.value)) {
    saving.value = false
    return
  }
  const outcome = await form.save(selectedGame.value)
  if (!alive.value) return
  saving.value = false
  if (outcome.close) emit('saved', outcome.toast || '已加入排期')
  else uni.showToast({ title: outcome.toast || form.describe(selectedGame.value).reason || '保存失败', icon: 'none' })
}

defineExpose({ back })

function keyboardChange(event: { height: number }) {
  keyboardHeight.value = event.height
}
// #ifdef H5
let previousOverflow = ''
let previousBodyOverflow = ''
const historyKey = `plan-sheet-${Date.now()}`
const openingUrl = window.location.href
function holdHistory() {
  window.history.pushState({ ...window.history.state, planSheet: historyKey }, '')
}
function popState() {
  if (!alive.value) return
  if (saving.value) {
    holdHistory()
    return
  }
  if (step.value === 'choose') {
    step.value = 'form'
    holdHistory()
    return
  }
  if (hasDraft()) {
    holdHistory()
    requestClose()
    return
  }
  exitSheet()
}
function keyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') back()
}
function viewportChange() {
  const viewport = window.visualViewport
  if (!viewport) {
    keyboardHeight.value = 0
    return
  }
  keyboardHeight.value = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
}
// #endif
onMounted(() => {
  loadLibrary()
  // #ifndef H5
  uni.onKeyboardHeightChange(keyboardChange)
  // #endif
  // #ifdef H5
  previousOverflow = document.documentElement.style.overflow
  previousBodyOverflow = document.body.style.overflow
  document.documentElement.style.overflow = 'hidden'
  document.body.style.overflow = 'hidden'
  holdHistory()
  window.addEventListener('popstate', popState)
  window.addEventListener('keydown', keyDown)
  window.visualViewport?.addEventListener('resize', viewportChange)
  window.visualViewport?.addEventListener('scroll', viewportChange)
  viewportChange()
  // #endif
})
onUnmounted(() => {
  clearTimeout(exitTimer)
  alive.value = false
  // #ifndef H5
  uni.offKeyboardHeightChange(keyboardChange)
  // #endif
  // #ifdef H5
  document.documentElement.style.overflow = previousOverflow
  document.body.style.overflow = previousBodyOverflow
  window.removeEventListener('popstate', popState)
  window.removeEventListener('keydown', keyDown)
  window.visualViewport?.removeEventListener('resize', viewportChange)
  window.visualViewport?.removeEventListener('scroll', viewportChange)
  if (window.location.href === openingUrl && window.history.state?.planSheet === historyKey)
    window.history.back()
  // #endif
})
</script>

<style scoped>
@import './panel-motion.css';
.overlay { position: fixed; inset: 0; z-index: 200; background: rgba(0,0,0,.42); color: var(--text); }
.sheet {
  position: absolute; left: 0; right: 0;
  display: flex; flex-direction: column; background: var(--card);
  border-radius: 32rpx 32rpx 0 0; padding-top: 14rpx;
  box-sizing: border-box; overflow: hidden;
}
.handle { width: 76rpx; height: 8rpx; background: var(--muted); opacity: .4; border-radius: 8rpx; margin: 0 auto 12rpx; }
.heading { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; padding: 0 28rpx 16rpx; }
.heading-title { font-size: 34rpx; font-weight: 700; }
button { margin: 0; font-size: 26rpx; line-height: 1.5; padding: 14rpx 20rpx; border-radius: 16rpx; background: var(--track); color: var(--text); }
button::after { border: none; }
.back, .close, .clear, .remove-task, .add-task, .link { background: transparent; color: var(--accent); }
.close { color: var(--text); font-size: 44rpx; padding: 0 16rpx; }
.body, .games { flex: 1; height: 0; min-height: 0; box-sizing: border-box; }
.body { padding: 0 28rpx; }
.search-row { position: relative; margin: 0 28rpx 12rpx; }
.search { background: var(--track); border-radius: 16rpx; padding: 18rpx 64rpx 18rpx 18rpx; font-size: 28rpx; color: var(--text); }
.clear { position: absolute; right: 8rpx; top: 8rpx; color: var(--muted); font-size: 36rpx; padding: 0 12rpx; }
.games { padding: 0 28rpx 24rpx; }
.game, .picked { display: flex; gap: 16rpx; align-items: center; padding: 16rpx 0; }
.picked { margin-bottom: 8rpx; padding: 16rpx; border-radius: 18rpx; background: var(--nest); }
.cover { width: 72rpx; height: 86rpx; border-radius: 10rpx; flex-shrink: 0; }
.game-copy { flex: 1; min-width: 0; }
.name { display: block; font-size: 28rpx; font-weight: 600; line-height: 1.4; white-space: normal; }
.muted { display: block; font-size: 24rpx; color: var(--muted); margin-top: 6rpx; }
.check { font-size: 38rpx; color: var(--muted); padding: 8rpx; }
.check.selected, .change, .link, .add-task { color: var(--accent); }
.change { flex-shrink: 0; font-size: 26rpx; }
.date { display: flex; justify-content: space-between; gap: 16rpx; padding: 22rpx 0; font-size: 28rpx; }
.target { padding: 12rpx 0 24rpx; }
.suggest-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 8rpx; }
.suggest-head .muted { margin-top: 0; flex: 1; }
.suggest-pick { margin-top: 12rpx; }
.suggest { display: flex; align-items: center; gap: 12rpx; margin-top: 12rpx; padding: 8rpx 8rpx 8rpx 16rpx; border-radius: 12rpx; background: var(--nest); }
.suggest-text { flex: 1; min-width: 0; font-size: 26rpx; line-height: 1.4; }
.suggest-add { flex-shrink: 0; min-width: 96rpx; margin: 0; padding: 8rpx 12rpx; background: transparent; color: var(--accent); }
.suggest-add[disabled] { color: var(--muted); }
.task-edit { display: flex; align-items: center; gap: 8rpx; margin-top: 12rpx; }
.task-input { flex: 1; min-width: 0; height: 72rpx; padding: 0 16rpx; box-sizing: border-box; border-radius: 12rpx; background: var(--track); color: var(--text); font-size: 26rpx; }
.count { flex-shrink: 0; color: var(--muted); font-size: 22rpx; }
.remove-task { width: 64rpx; height: 64rpx; padding: 0; display: flex; align-items: center; justify-content: center; color: var(--muted); }
.trash { width: 18px; height: 18px; display: block; }
.add-task { padding: 12rpx 0; text-align: left; }
.shortcuts { display: flex; gap: 12rpx; padding-bottom: 12rpx; }
.shortcuts button { flex: 1; text-align: center; }
.shortcuts .active, .submit { background: var(--accent); color: var(--on-accent); }
.hint, .status { display: block; padding: 16rpx 0; font-size: 24rpx; color: var(--muted); }
.status { padding: 48rpx 28rpx; text-align: center; }
.footer { flex-shrink: 0; padding: 12rpx 28rpx calc(24rpx + env(safe-area-inset-bottom)); background: var(--card); }
.submit { width: 100%; min-height: 80rpx; font-weight: 700; }
.submit[disabled] { background: var(--track); color: var(--muted); }
</style>

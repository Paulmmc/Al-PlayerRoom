<template>
  <view class="plan-card" :class="{ still: quietMotion, added: added && !quietMotion }">
    <view class="plan-head">
      <image v-if="game.coverImage" class="cover" :src="game.coverImage" mode="aspectFill" @click.stop="emit('open')" />
      <view v-else class="cover" :style="{ background: game.coverColor }" @click.stop="emit('open')" />
      <view class="plan-main">
        <view class="plan-top">
          <text class="plan-title" @click.stop="emit('open')">{{ game.title }}</text>
          <button class="trash" aria-label="删除安排" :disabled="removing" @click.stop="emit('remove')">
            <!-- #ifndef MP -->
            <svg class="trash-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4.5 7h15M9 7V5.2h6V7M7.2 7l.8 12.2h8l.8-12.2" />
            </svg>
            <!-- #endif -->
            <!-- #ifdef MP -->
            <text class="trash-mark">删</text>
            <!-- #endif -->
          </button>
        </view>
        <text class="platform">{{ PLATFORM_LABELS[game.platform] }}</text>
        <picker mode="date" :value="dateValue" :disabled="dateBusy" @change="onDate" @click.stop>
          <view class="date-line">{{ dateLabel }}　⌄</view>
        </picker>
      </view>
    </view>
    <view class="task-box" @click.stop>
      <view class="task-head">
        <text>本次目标</text>
        <view v-if="celebrate && finished && !quietMotion" class="sparks" aria-hidden="true">
          <text v-for="n in 4" :key="n" class="spark">✦</text>
        </view>
        <text v-if="tasks.length">{{ doneCount }}/{{ tasks.length }}</text>
      </view>
      <view
        v-for="task in tasks"
        :key="task.id"
        class="task-line"
        :class="{ busy: taskBusyId === task.id }"
        @longpress.stop="emit('menu', task)"
      >
        <view class="box" :class="{ on: task.done, pop: task.done && tapped === task.id }" @click.stop="toggle(task)">{{ task.done ? '✓' : '' }}</view>
        <template v-if="editor && editor.taskId === task.id">
          <input class="line-input" :value="editor.text" :focus="true" :adjust-position="true" @input="onEditorInput" @confirm="emit('saveEdit')" />
          <button class="mini" :disabled="editor.saving || !editor.text.trim()" @click.stop="emit('saveEdit')">保存</button>
          <button class="mini ghost" :disabled="editor.saving" @click.stop="emit('cancelEdit')">取消</button>
        </template>
        <template v-else>
          <text class="task-text" :class="{ done: task.done }" @click.stop="emit('editText', task)">{{ task.text }}</text>
          <button class="task-delete" aria-label="删除目标" @click.stop="emit('removeTask', task)">删除</button>
        </template>
      </view>
      <view class="hint-wrap" :class="{ on: finished }">
        <text class="hint">目标已完成</text>
      </view>
      <view v-if="composer" :id="'composer-' + plan.id" class="composer">
        <view class="composer-row">
          <input class="line-input" :value="composer.text" :focus="true" placeholder="输入新目标" :adjust-position="true" @input="onComposerInput" @confirm="emit('submit')" />
          <button class="mini" :disabled="composer.saving || !composer.text.trim()" @click.stop="emit('submit')">添加</button>
        </view>
        <button class="add" :disabled="composer.saving" @click.stop="emit('cancel')">取消</button>
      </view>
      <button v-else-if="tasks.length < 10" class="add" @click.stop="emit('compose')">＋ 添加目标</button>
      <text v-else class="limit">已达10项上限</text>
    </view>
    <view class="play-row" @click.stop>
      <text>本次已游玩</text>
      <switch :checked="plan.played" :disabled="playBusy" :color="accent" @change="onPlay" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { quietMotion, useCue } from '../composables/useMotion'
import { computed } from 'vue'
import { appearanceTheme } from '../services/appearance'
import { dateInputText } from '../services/catalog'
import { PLATFORM_LABELS } from '../types/catalog'
import type { Game, PlanTask, PlayPlan } from '../types/catalog'

export type TaskComposer = { text: string; saving: boolean }
export type TaskEditor = { taskId: string; text: string; saving: boolean }

const props = defineProps<{
  added?: boolean
  celebrate?: boolean
  game: Game
  plan: PlayPlan
  playBusy: boolean
  taskBusyId: string
  dateBusy: boolean
  removing: boolean
  composer: TaskComposer | null
  editor: TaskEditor | null
}>()

const emit = defineEmits<{
  open: []
  remove: []
  date: [value: string]
  task: [task: PlanTask]
  menu: [task: PlanTask]
  removeTask: [task: PlanTask]
  editText: [task: PlanTask]
  editorInput: [value: string]
  saveEdit: []
  cancelEdit: []
  compose: []
  composerInput: [value: string]
  submit: []
  cancel: []
  play: [played: boolean]
}>()

const { cue: tapped, play: tap } = useCue()
function toggle(task: PlanTask) {
  if (!task.done) tap(task.id, 200)
  emit('task', task)
}
const tasks = computed(() => props.plan.tasks ?? [])
const doneCount = computed(() => tasks.value.filter((task) => task.done).length)
const finished = computed(() => tasks.value.length > 0 && doneCount.value === tasks.value.length)
const accent = computed(() => appearanceTheme.value.accent)
const dateValue = computed(() => dateInputText(props.plan.at))
const dateLabel = computed(() => {
  const date = new Date(props.plan.at)
  const year = date.getFullYear() !== new Date().getFullYear() ? `${date.getFullYear()}年` : ''
  const weekday = '周' + '日一二三四五六'[date.getDay()]
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${weekday}`
})

function clamp(value: string) {
  const points = Array.from(value)
  return points.length > 80 ? points.slice(0, 80).join('') : value
}

function onDate(event: Event) {
  const value = (event as unknown as { detail?: { value?: string } }).detail?.value ?? ''
  if (value) emit('date', value)
}

function onComposerInput(event: Event) {
  const value = (event as unknown as { detail?: { value?: string } }).detail?.value ?? ''
  emit('composerInput', clamp(value))
}

function onEditorInput(event: Event) {
  const value = (event as unknown as { detail?: { value?: string } }).detail?.value ?? ''
  emit('editorInput', clamp(value))
}

function onPlay(event: Event) {
  const played = (event as unknown as { detail?: { value?: boolean } }).detail?.value
  if (typeof played === 'boolean') emit('play', played)
}
</script>

<style scoped>
.plan-card {
  padding: 18rpx;
  margin-bottom: 14rpx;
  background: var(--card);
  border-radius: 22rpx;
}

.plan-head { display: flex; gap: 18rpx; }
.cover { width: 100rpx; height: 124rpx; flex-shrink: 0; border-radius: 12rpx; }
.plan-main { flex: 1; min-width: 0; }
.plan-top { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12rpx; }
.plan-title { flex: 1 1 180rpx; min-width: 0; font-size: 28rpx; font-weight: 600; line-height: 1.4; white-space: normal; }

.trash {
  margin: 0 0 0 auto;
  width: 64rpx;
  height: 64rpx;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16rpx;
  background: var(--track);
  color: var(--text);
  line-height: 1;
}
.trash-icon { width: 18px; height: 18px; display: block; }
.trash-mark { font-size: 22rpx; }

.platform, .date-line { display: block; margin-top: 6rpx; color: var(--muted); font-size: 24rpx; }
.date-line { color: var(--text); }

.task-box {
  margin-top: 16rpx;
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  background: var(--nest);
  transition: background-color 0.25s ease;
}
.task-head { display: flex; justify-content: space-between; font-size: 24rpx; font-weight: 600; }
.task-line { display: flex; align-items: flex-start; gap: 12rpx; padding: 12rpx 0; }
.task-line.busy { pointer-events: none; }
.box {
  width: 36rpx;
  height: 36rpx;
  margin-top: 2rpx;
  flex-shrink: 0;
  border: 2px solid var(--accent);
  border-radius: 8rpx;
  box-sizing: border-box;
  color: var(--on-accent);
  font-size: 22rpx;
  line-height: 32rpx;
  text-align: center;
  transition: background-color 0.18s ease, transform 0.18s ease;
}
.box.on { background: var(--accent); }
.task-text { flex: 1; min-width: 0; font-size: 26rpx; line-height: 1.45; white-space: pre-wrap; transition: color 0.18s ease; }
.task-text.done { color: var(--done); text-decoration: line-through; }
.task-delete { margin: 0; padding: 4rpx 8rpx; background: transparent; color: var(--muted); font-size: 22rpx; line-height: 1.4; }
.hint-wrap { max-height: 0; margin-top: 0; opacity: 0; overflow: hidden; transition: max-height 0.24s ease, opacity 0.2s ease, margin-top 0.24s ease; }
.hint-wrap.on { max-height: 64rpx; margin-top: 8rpx; opacity: 1; }
.hint, .add, .limit { display: block; color: var(--muted); font-size: 24rpx; }
.add { margin: 0; padding: 12rpx 0; background: transparent; color: var(--accent); text-align: left; line-height: 1.4; }
.limit { padding: 12rpx 0; }
.composer { padding-top: 8rpx; }
.composer-row { display: flex; align-items: center; gap: 8rpx; }
.line-input { flex: 1; min-width: 0; height: 64rpx; padding: 0 16rpx; box-sizing: border-box; border-radius: 12rpx; background: var(--card); color: var(--text); font-size: 26rpx; }
.mini { margin: 0; padding: 8rpx 16rpx; border-radius: 12rpx; background: var(--accent); color: var(--on-accent); font-size: 24rpx; line-height: 1.4; }
.mini.ghost, .composer .add { background: transparent; color: var(--muted); }
.play-row { display: flex; align-items: center; justify-content: space-between; margin-top: 16rpx; font-size: 26rpx; }
button::after { border: none; }
.task-head { position: relative; }
.box.pop { animation: check-pop 180ms ease-out; }
@keyframes check-pop { 0% { transform: scale(.8); } 60% { transform: scale(1.12); } 100% { transform: none; } }
.sparks { position: absolute; right: 64rpx; top: 0; pointer-events: none; color: var(--accent); }
.spark { display: inline-block; animation: sparkle 320ms ease-out both; font-size: 22rpx; }
.spark:nth-child(even) { animation-delay: 45ms; font-size: 16rpx; }
@keyframes sparkle { from { opacity: 0; transform: translateY(6rpx) scale(.6); } 35% { opacity: 1; } to { opacity: 0; transform: translateY(-18rpx) scale(1.1); } }
.still .box, .still .task-text, .still .hint-wrap { transition: none; }
.plan-card.added { animation: new-plan 400ms ease-out; }
@keyframes new-plan {
  from { box-shadow: inset 0 0 0 4rpx currentColor; }
  to { box-shadow: inset 0 0 0 0 transparent; }
}
</style>

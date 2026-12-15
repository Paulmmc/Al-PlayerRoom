<template>
  <view :id="dayId" class="day-group">
    <view class="section-heading">
      <text>{{ label }}</text>
      <text class="muted">{{ rows.length }}款游戏</text>
    </view>
    <transition-group :css="!quietMotion && cardsMotion" name="plan" tag="view" class="plans">
    <PlanCard
      v-for="row in rows"
      :key="row.game.id + row.plan.id"
      :added="row.plan.id === addedPlan"
      :celebrate="row.plan.id === completedPlan"
      :game="row.game"
      :plan="row.plan"
      :play-busy="playBusyId === row.plan.id"
      :task-busy-id="busyTaskId(row.plan.id)"
      :date-busy="dateBusyId === row.plan.id"
      :removing="removingId === row.plan.id"
      :composer="composers[row.plan.id] || null"
      :editor="editors[row.plan.id] || null"
      @open="emit('open', row)"
      @remove="emit('remove', row)"
      @date="emit('date', row, $event)"
      @task="emit('task', row, $event)"
      @menu="emit('menu', row, $event)"
      @remove-task="emit('removeTask', row, $event)"
      @edit-text="emit('editText', row, $event)"
      @editor-input="emit('editorInput', row, $event)"
      @save-edit="emit('saveEdit', row)"
      @cancel-edit="emit('cancelEdit', row)"
      @compose="emit('compose', row)"
      @composer-input="emit('composerInput', row, $event)"
      @submit="emit('submit', row)"
      @cancel="emit('cancel', row)"
      @play="emit('play', row, $event)"
    />
    </transition-group>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { quietMotion } from '../composables/useMotion'
import PlanCard from './PlanCard.vue'
import type { TaskComposer, TaskEditor } from './PlanCard.vue'
import type { Game, PlanTask, PlayPlan } from '../types/catalog'

export type ScheduleRow = { game: Game; plan: PlayPlan }

const props = defineProps<{
  addedPlan?: string
  completedPlan?: string
  dayId: string
  label: string
  rows: ScheduleRow[]
  playBusyId: string
  taskBusyKey: string
  dateBusyId: string
  removingId: string
  composers: Record<string, TaskComposer>
  editors: Record<string, TaskEditor>
  cardsMotion?: boolean
}>()

const cardsMotion = computed(() => props.cardsMotion !== false)

const emit = defineEmits<{
  open: [row: ScheduleRow]
  remove: [row: ScheduleRow]
  date: [row: ScheduleRow, value: string]
  task: [row: ScheduleRow, task: PlanTask]
  menu: [row: ScheduleRow, task: PlanTask]
  removeTask: [row: ScheduleRow, task: PlanTask]
  editText: [row: ScheduleRow, task: PlanTask]
  editorInput: [row: ScheduleRow, value: string]
  saveEdit: [row: ScheduleRow]
  cancelEdit: [row: ScheduleRow]
  compose: [row: ScheduleRow]
  composerInput: [row: ScheduleRow, value: string]
  submit: [row: ScheduleRow]
  cancel: [row: ScheduleRow]
  play: [row: ScheduleRow, played: boolean]
}>()

function busyTaskId(planId: string) {
  const prefix = `${planId}:`
  return props.taskBusyKey.startsWith(prefix) ? props.taskBusyKey.slice(prefix.length) : ''
}
</script>

<style scoped>
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12rpx;
  font-size: 30rpx;
  font-weight: 700;
  padding: 24rpx 0 16rpx;
}

.muted {
  color: var(--muted);
  font-size: 24rpx;
  font-weight: 400;
}

.plans {
  position: relative;
}

:deep(.plan-move),
:deep(.plan-enter-active),
:deep(.plan-leave-active) {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

:deep(.plan-enter-from) {
  opacity: 0;
  transform: translateY(8px);
}

:deep(.plan-leave-active) {
  position: absolute;
  left: 0;
  right: 0;
}

:deep(.plan-leave-to) {
  opacity: 0;
  transform: translateY(-8px);
}
</style>

<template>
  <view ref="rootEl" class="pick" :style="{ background: track }">
    <view class="thumb" :class="{ grown }" :style="thumbStyle" />
    <view
      v-for="(item, index) in options"
      :key="item.value"
      class="item"
      @click="onItemClick(index)"
    >
      <MarkIcon v-if="item.icon" :name="item.icon" :size="22" :color="index === highlight ? active : accent" />
      <text
        class="label"
        :style="{
          color: index === highlight ? active : muted,
          fontWeight: index === highlight ? 600 : 400,
        }"
      >
        {{ item.label }}
      </text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { nextPhase, releaseSegment } from '../composables/segment-gesture'
import { quietMotion } from '../composables/useMotion'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import MarkIcon from './MarkIcon.vue'
import type { ChoiceOption } from './choice-menus'

const props = defineProps<{
  options: ChoiceOption[]
  value: string
  track: string
  thumb: string
  active: string
  muted: string
  accent: string
}>()

const emit = defineEmits<{
  pick: [value: string]
}>()

const rootEl = ref()
const grown = ref(false)
const floatAt = ref<number | null>(null)

const committed = computed(() => Math.max(0, props.options.findIndex((item) => item.value === props.value)))
const position = computed(() => (floatAt.value == null ? committed.value : floatAt.value))
const highlight = computed(() => {
  const max = Math.max(0, props.options.length - 1)
  return Math.max(0, Math.min(max, Math.round(position.value)))
})

function thumbPaint(grownNow: boolean) {
  if (!grownNow) return props.thumb
  const hex = props.thumb.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((char) => char + char).join('') : hex
  const value = Number.parseInt(full, 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgba(${red}, ${green}, ${blue}, 0.78)`
}

const thumbStyle = computed(() => {
  const count = Math.max(1, props.options.length)
  const pos = position.value
  const following = grown.value && floatAt.value != null
  return {
    background: thumbPaint(grown.value),
    width: grown.value ? `calc((100% - 8rpx) / ${count} + 48rpx)` : `calc((100% - 8rpx) / ${count})`,
    height: grown.value ? 'calc(100% - 8rpx + 32rpx)' : 'calc(100% - 8rpx)',
    top: grown.value ? 'calc(4rpx - 16rpx)' : '4rpx',
    left: `calc(4rpx + (100% - 8rpx) / ${count} * ${pos} - ${grown.value ? '24rpx' : '0px'})`,
    transition: quietMotion.value ? 'none' : following
      ? 'width 0.25s ease, height 0.25s ease, top 0.25s ease'
      : 'left 0.25s ease, width 0.25s ease, height 0.25s ease, top 0.25s ease',
    boxShadow: grown.value ? '0 4px 10px rgba(0, 0, 0, 0.16)' : '0 1px 3px rgba(0, 0, 0, 0.12)',
  }
})

type PointEvent = {
  pointerType?: string
  pointerId?: number
  clientX?: number
  clientY?: number
  button?: number
  currentTarget?: { setPointerCapture?: (id: number) => void }
  touches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>
  changedTouches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>
}

let origin = 0
let startX = 0
let startY = 0
let fromThumb = false
let phase: 'pending' | 'horizontal' | 'vertical' = 'pending'
let along: number | null = null
let tracking = false
let box: { left: number; width: number } | null = null
let suppressClick = false
let suppressTimer: ReturnType<typeof setTimeout> | undefined
let usingPointer = false

watch(quietMotion, (quiet) => {
  if (!quiet) return
  grown.value = false
  floatAt.value = null
})

function pointOf(event: PointEvent) {
  const touch = event.touches?.[0] || event.changedTouches?.[0]
  return {
    x: touch?.clientX ?? touch?.pageX ?? event.clientX ?? 0,
    y: touch?.clientY ?? touch?.pageY ?? event.clientY ?? 0,
  }
}

function hasPoint(event: PointEvent) {
  const touch = event.touches?.[0] || event.changedTouches?.[0]
  const x = touch?.clientX ?? touch?.pageX ?? event.clientX
  return typeof x === 'number' && !Number.isNaN(x)
}

function rootElement() {
  const inst = rootEl.value
  const fromRef = inst?.$el ?? inst
  if (fromRef && typeof fromRef.getBoundingClientRect === 'function') {
    const rect = fromRef.getBoundingClientRect()
    if (rect && rect.width > 0) return fromRef as HTMLElement
  }
  return null
}

function begin(event: PointEvent) {
  const el = rootElement()
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return
  const point = pointOf(event)
  const count = props.options.length
  const slot = rect.width / count
  const local = point.x - rect.left
  const start = committed.value
  origin = start
  startX = point.x
  startY = point.y
  box = { left: rect.left, width: rect.width }
  phase = 'pending'
  along = null
  tracking = true
  fromThumb = local >= start * slot && local < (start + 1) * slot
  if (fromThumb && !quietMotion.value) {
    grown.value = true
    floatAt.value = start
  }
  const node = event.currentTarget
  if (node?.setPointerCapture && event.pointerId != null) {
    try {
      node.setPointerCapture(event.pointerId)
    } catch {
      /* 合成事件没有真实指针时忽略 */
    }
  }
}

function move(event: PointEvent) {
  if (!hasPoint(event) || !tracking || !box) return
  const point = pointOf(event)
  const dx = point.x - startX
  const dy = point.y - startY
  phase = nextPhase(phase, dx, dy)
  if (phase === 'vertical') {
    grown.value = false
    floatAt.value = null
    return
  }
  if (phase !== 'horizontal') return
  const slot = box.width / Math.max(1, props.options.length)
  along = Math.max(0, Math.min(props.options.length - 1, origin + dx / slot))
  if (!quietMotion.value) floatAt.value = along
}

function settle(event: PointEvent, cancelled: boolean) {
  if (!tracking) return
  const pointed = hasPoint(event)
  const point = pointed ? pointOf(event) : null
  const width = box?.width ?? 0
  const landed = releaseSegment({
    cancelled: cancelled || !pointed,
    phase,
    origin,
    count: props.options.length,
    along,
    local: point && box ? point.x - box.left : null,
    width,
  })
  grown.value = false
  floatAt.value = null
  tracking = false
  fromThumb = false
  phase = 'pending'
  along = null
  usingPointer = false
  box = null
  suppressClick = true
  clearTimeout(suppressTimer)
  suppressTimer = setTimeout(() => { suppressClick = false }, 50)
  const next = props.options[landed]
  if (!cancelled && next && landed !== origin) emit('pick', next.value)
}

function onItemClick(index: number) {
  if (suppressClick) {
    suppressClick = false
    clearTimeout(suppressTimer)
    return
  }
  const next = props.options[index]
  if (next) emit('pick', next.value)
}

function bind(el: HTMLElement) {
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    usingPointer = true
    begin(event as PointEvent)
  }
  const onMove = (event: PointerEvent) => move(event as PointEvent)
  const up = (event: PointerEvent) => settle(event as PointEvent, false)
  const cancel = (event: PointerEvent) => settle(event as PointEvent, true)
  const touchStart = (event: TouchEvent) => {
    if (usingPointer) return
    begin(event as unknown as PointEvent)
  }
  const touchMove = (event: TouchEvent) => move(event as unknown as PointEvent)
  const touchEnd = (event: TouchEvent) => settle(event as unknown as PointEvent, false)
  const touchCancel = (event: TouchEvent) => settle(event as unknown as PointEvent, true)
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('touchstart', touchStart, { passive: true })
  el.addEventListener('touchmove', touchMove, { passive: true })
  el.addEventListener('touchend', touchEnd)
  el.addEventListener('touchcancel', touchCancel)
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('touchstart', touchStart)
    el.removeEventListener('touchmove', touchMove)
    el.removeEventListener('touchend', touchEnd)
    el.removeEventListener('touchcancel', touchCancel)
  }
}

let unbind = () => {}

onMounted(() => {
  const el = rootElement()
  if (el) unbind = bind(el)
})

onUnmounted(() => {
  clearTimeout(suppressTimer)
  unbind()
})
</script>

<style scoped>
.pick {
  position: relative;
  width: 100%;
  height: 64rpx;
  padding: 4rpx;
  box-sizing: border-box;
  border-radius: 999rpx;
  display: flex;
  touch-action: pan-y;
}

.thumb {
  position: absolute;
  border-radius: 999rpx;
  box-sizing: border-box;
  z-index: 0;
}

.thumb.grown {
  /* #ifdef H5 */
  -webkit-backdrop-filter: blur(4rpx) saturate(1.5);
  backdrop-filter: blur(4rpx) saturate(1.5);
  /* #endif */
}

.item {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
}

.label {
  font-size: 20rpx;
  line-height: 1.2;
  white-space: nowrap;
}
</style>

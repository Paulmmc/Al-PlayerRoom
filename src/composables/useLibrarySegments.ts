import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { nextPhase, releaseSegment } from './segment-gesture'
import { quietMotion } from './useMotion'
import { appearanceTheme } from '../services/appearance'
import type { PlatformScope } from '../services/platform-scope'

export type LibrarySeg = 'platform' | 'view'

type PointEvent = {
  pointerType?: string
  pointerId?: number
  clientX?: number
  clientY?: number
  currentTarget?: { getBoundingClientRect?: () => { left: number; width: number }; setPointerCapture?: (id: number) => void }
  target?: {
    getBoundingClientRect?: () => { left: number; width: number }
    closest?: (selector: string) => { getBoundingClientRect?: () => { left: number; width: number } } | null
  }
  touches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>
  changedTouches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>
}

/** 游戏库的平台栏和「大图标 / 列表」。拇指放大后外缘仍伸出轨道，不要收进轨道里。 */
export function useLibrarySegments(options: {
  scopes: { value: PlatformScope }[]
  platformIndex: () => number
  viewIndex: () => number
  onCommit: (id: LibrarySeg, index: number) => void
}) {
  const theme = appearanceTheme
  const platformSegEl = ref()
  const viewSegEl = ref()
  const grownSeg = ref<LibrarySeg | null>(null)
  const segFloat = ref<Partial<Record<LibrarySeg, number>>>({})

  function segCount(id: LibrarySeg) {
    if (id === 'platform') return options.scopes.length
    return 2
  }

  function segCommitted(id: LibrarySeg) {
    if (id === 'platform') return options.platformIndex()
    return options.viewIndex()
  }

  function segPosition(id: LibrarySeg) {
    const floating = segFloat.value[id]
    return floating == null ? segCommitted(id) : floating
  }

  function segHighlight(id: LibrarySeg) {
    const count = segCount(id)
    return Math.max(0, Math.min(count - 1, Math.round(segPosition(id))))
  }

  function rgbOf(color: string) {
    const hex = color.replace('#', '')
    const full = hex.length === 3 ? hex.split('').map((char) => char + char).join('') : hex
    const value = Number.parseInt(full, 16)
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  }

  function colorAlong(colors: string[], pos: number, grown: boolean) {
    const max = Math.max(0, colors.length - 1)
    const clamped = Math.min(max, Math.max(0, pos))
    const index = Math.floor(clamped)
    const next = Math.min(max, index + 1)
    const amount = clamped - index
    const from = rgbOf(colors[index])
    const to = rgbOf(colors[next])
    const red = Math.round(from[0] + (to[0] - from[0]) * amount)
    const green = Math.round(from[1] + (to[1] - from[1]) * amount)
    const blue = Math.round(from[2] + (to[2] - from[2]) * amount)
    return `rgba(${red}, ${green}, ${blue}, ${grown ? 0.78 : 1})`
  }

  function thumbBox(id: LibrarySeg, colors: string[]) {
    const count = segCount(id)
    const pos = segPosition(id)
    const grown = grownSeg.value === id
    const following = grown && segFloat.value[id] != null
    return {
      background: colorAlong(colors, pos, grown),
      width: grown
        ? `calc((100% - 8rpx) / ${count} + 48rpx)`
        : `calc((100% - 8rpx) / ${count})`,
      height: grown ? 'calc(100% - 8rpx + 32rpx)' : 'calc(100% - 8rpx)',
      top: grown ? 'calc(4rpx - 16rpx)' : '4rpx',
      left: `calc(4rpx + (100% - 8rpx) / ${count} * ${pos} - ${grown ? '24rpx' : '0px'})`,
      transition: quietMotion.value ? 'none' : following
        ? 'width 0.25s ease, height 0.25s ease, top 0.25s ease'
        : 'left 0.25s ease, width 0.25s ease, height 0.25s ease, top 0.25s ease, background-color 0.25s ease',
      boxShadow: grown ? '0 4px 10px rgba(0, 0, 0, 0.16)' : '0 1px 3px rgba(0, 0, 0, 0.12)',
      zIndex: 0,
    }
  }

  const platformThumbStyle = computed(() =>
    thumbBox(
      'platform',
      options.scopes.map(() => theme.value.tabActiveBg),
    ),
  )
  const viewThumbStyle = computed(() => thumbBox('view', [theme.value.tabActiveBg, theme.value.tabActiveBg]))

  function scopeTextStyle(item: PlatformScope) {
    const on = options.scopes[segHighlight('platform')]?.value === item
    return {
      color: on ? theme.value.tabActiveText : theme.value.muted,
      fontWeight: on ? 600 : 400,
    }
  }

  function segTextStyle(mode: 'icons' | 'list') {
    const on = (segHighlight('view') === 0 ? 'icons' : 'list') === mode
    return {
      color: on ? theme.value.tabActiveText : theme.value.muted,
      fontWeight: on ? 600 : 400,
    }
  }

  function commitSeg(id: LibrarySeg, index: number) {
    const next = Math.max(0, Math.min(segCount(id) - 1, index))
    if (next === segCommitted(id)) return
    options.onCommit(id, next)
  }

  let segKey: LibrarySeg | null = null
  let segOrigin = 0
  let segStartX = 0
  let segStartY = 0
  let segFromThumb = false
  let segPhase: 'pending' | 'horizontal' | 'vertical' = 'pending'
  let segAlong: number | null = null
  let segBox: { left: number; width: number } | null = null
  let suppressClick = false
  let suppressTimer: ReturnType<typeof setTimeout> | undefined
  let usingPointer = false

  watch(quietMotion, (quiet) => {
    if (!quiet) return
    grownSeg.value = null
    segFloat.value = {}
  })

  function eventPoint(event: PointEvent) {
    const touch = event.touches?.[0] || event.changedTouches?.[0]
    return {
      x: touch?.clientX ?? touch?.pageX ?? event.clientX ?? 0,
      y: touch?.clientY ?? touch?.pageY ?? event.clientY ?? 0,
    }
  }

  function segElement(id: LibrarySeg) {
    const inst = id === 'platform' ? platformSegEl.value : viewSegEl.value
    const fromRef = inst?.$el ?? inst
    if (fromRef && typeof fromRef.getBoundingClientRect === 'function') {
      const rect = fromRef.getBoundingClientRect()
      if (rect && rect.width > 0) return fromRef as HTMLElement
    }
    if (typeof document === 'undefined') return null
    const index = id === 'platform' ? 0 : 1
    return (document.querySelectorAll('.seg')[index] as HTMLElement) || null
  }

  function eventBox(id: LibrarySeg) {
    const el = segElement(id)
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return { left: rect.left, width: rect.width }
  }

  function beginSeg(id: LibrarySeg, event: PointEvent) {
    const box = eventBox(id)
    if (!box || box.width <= 0) return
    const point = eventPoint(event)
    const count = segCount(id)
    const origin = segCommitted(id)
    const slot = box.width / count
    const local = point.x - box.left
    segKey = id
    segOrigin = origin
    segStartX = point.x
    segStartY = point.y
    segBox = box
    segPhase = 'pending'
    segAlong = null
    segFromThumb = local >= origin * slot && local < (origin + 1) * slot
    if (segFromThumb && !quietMotion.value) {
      grownSeg.value = id
      segFloat.value = { ...segFloat.value, [id]: origin }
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

  function hasPoint(event: PointEvent) {
    const touch = event.touches?.[0] || event.changedTouches?.[0]
    const x = touch?.clientX ?? touch?.pageX ?? event.clientX
    return typeof x === 'number' && !Number.isNaN(x)
  }

  function onSegPointerDown(id: LibrarySeg, event: PointerEvent) {
    const point = event as unknown as PointEvent
    if (!hasPoint(point)) return
    usingPointer = true
    beginSeg(id, point)
  }

  function onSegTouchStart(id: LibrarySeg, event: TouchEvent) {
    const point = event as unknown as PointEvent
    if (usingPointer || !hasPoint(point)) return
    beginSeg(id, point)
  }

  const nativeSegs: Array<{
    el: HTMLElement
    down: (event: PointerEvent) => void
    move: (event: PointerEvent) => void
    up: (event: PointerEvent) => void
    cancel: (event: PointerEvent) => void
  }> = []

  function bindNativeSegs() {
    const ids: LibrarySeg[] = ['platform', 'view']
    const nodes = typeof document === 'undefined' ? [] : document.querySelectorAll('.seg')
    ids.forEach((id, index) => {
      const el = nodes[index] as HTMLElement | undefined
      if (!el) return
      const down = (event: PointerEvent) => {
        if (event.button !== 0) return
        usingPointer = true
        beginSeg(id, event as unknown as PointEvent)
      }
      const move = (event: PointerEvent) => onSegMove(event)
      const up = (event: PointerEvent) => onSegUp(event)
      const cancel = (event: PointerEvent) => onSegCancel(event)
      el.addEventListener('pointerdown', down)
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', cancel)
      nativeSegs.push({ el, down, move, up, cancel })
    })
  }

  function unbindNativeSegs() {
    nativeSegs.forEach(({ el, down, move, up, cancel }) => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
    })
    clearTimeout(suppressTimer)
    nativeSegs.length = 0
  }

  onMounted(bindNativeSegs)
  onUnmounted(unbindNativeSegs)

  function clearSegMotion(id: LibrarySeg) {
    grownSeg.value = null
    const next = { ...segFloat.value }
    delete next[id]
    segFloat.value = next
  }

  function onSegMove(event: PointerEvent | TouchEvent) {
    const raw = event as unknown as PointEvent
    if (!hasPoint(raw) || !segKey || !segBox) return
    const point = eventPoint(raw)
    const dx = point.x - segStartX
    const dy = point.y - segStartY
    segPhase = nextPhase(segPhase, dx, dy)
    if (segPhase === 'vertical') {
      clearSegMotion(segKey)
      return
    }
    if (segPhase !== 'horizontal') return
    const count = segCount(segKey)
    const slot = segBox.width / count
    segAlong = Math.max(0, Math.min(count - 1, segOrigin + dx / slot))
    if (!quietMotion.value) segFloat.value = { ...segFloat.value, [segKey]: segAlong }
  }

  function finishSeg(event: PointEvent, cancelled: boolean) {
    if (!segKey) return
    const id = segKey
    const origin = segOrigin
    const pointed = hasPoint(event)
    const point = pointed ? eventPoint(event) : null
    const width = segBox?.width ?? 0
    const landed = releaseSegment({
      cancelled: cancelled || !pointed,
      phase: segPhase,
      origin,
      count: segCount(id),
      along: segAlong,
      local: point && segBox ? point.x - segBox.left : null,
      width,
    })
    clearSegMotion(id)
    segKey = null
    segFromThumb = false
    segPhase = 'pending'
    segAlong = null
    segBox = null
    usingPointer = false
    suppressClick = true
    clearTimeout(suppressTimer)
    suppressTimer = setTimeout(() => { suppressClick = false }, 50)
    if (!cancelled && landed !== origin) commitSeg(id, landed)
  }

  function onSegUp(event: PointerEvent | TouchEvent) {
    const point = event as unknown as PointEvent
    if (!hasPoint(point)) return
    finishSeg(point, false)
  }

  function onSegCancel(event: PointerEvent | TouchEvent) {
    const point = event as unknown as PointEvent
    if (!hasPoint(point)) return
    finishSeg(point, true)
  }

  function onItemClick(id: LibrarySeg, index: number) {
    if (suppressClick) {
      suppressClick = false
      clearTimeout(suppressTimer)
      return
    }
    commitSeg(id, index)
  }

  return {
    platformSegEl,
    viewSegEl,
    grownSeg,
    platformThumbStyle,
    viewThumbStyle,
    scopeTextStyle,
    segTextStyle,
    onSegPointerDown,
    onSegMove,
    onSegUp,
    onSegCancel,
    onSegTouchStart,
    onItemClick,
  }
}

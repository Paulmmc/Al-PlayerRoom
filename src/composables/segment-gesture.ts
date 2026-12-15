/** 分段滑块的轻点、横拖、纵滚和取消。8px 内还没决定方向。 */
export const SEGMENT_DEADZONE = 8

export type SegmentPhase = 'pending' | 'horizontal' | 'vertical'

export function nextPhase(phase: SegmentPhase, dx: number, dy: number): SegmentPhase {
  if (phase !== 'pending') return phase
  if (Math.abs(dx) < SEGMENT_DEADZONE && Math.abs(dy) < SEGMENT_DEADZONE) return 'pending'
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
}

export function releaseSegment(input: {
  cancelled: boolean
  phase: SegmentPhase
  origin: number
  count: number
  along: number | null
  local: number | null
  width: number
}) {
  const count = Math.max(1, input.count)
  if (input.cancelled || input.phase === 'vertical' || input.width <= 0) return input.origin
  if (input.phase === 'horizontal' && input.along != null) {
    return Math.round(Math.max(0, Math.min(count - 1, input.along)))
  }
  if (input.phase === 'pending' && input.local != null) {
    const local = Math.max(0, Math.min(input.width - 1, input.local))
    return Math.min(count - 1, Math.floor(local / (input.width / count)))
  }
  return input.origin
}

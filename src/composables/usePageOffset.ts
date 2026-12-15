import { onPageScroll } from '@dcloudio/uni-app'
import { ref } from 'vue'
import { quietMotion } from './useMotion'

/** 整页滚动超过大约一屏后，供「回到顶部」读取当前位置。 */
export function usePageOffset() {
  const distance = ref(0)
  let holdUntil = 0
  onPageScroll((event) => {
    if (Date.now() < holdUntil) return
    distance.value = event.scrollTop || 0
  })
  function toTop() {
    const duration = quietMotion.value ? 0 : 200
    holdUntil = Date.now() + duration + 80
    uni.pageScrollTo({ scrollTop: 0, duration })
    distance.value = 0
  }
  return { distance, toTop }
}

/** 把页面内部滚动区域收回顶部。网页里直接移动滚动位置；其他端返回 false，由页面改 scroll-top。 */
export function scrollAreaToTop(selector: string): boolean {
  if (typeof document === 'undefined') return false
  const root = document.querySelector(selector)
  if (!root) return false
  const candidates = [root as HTMLElement, ...Array.from(root.querySelectorAll('.uni-scroll-view'))] as HTMLElement[]
  const node = candidates.find((item) => {
    const overflow = getComputedStyle(item).overflowY
    return overflow === 'auto' || overflow === 'scroll' || overflow === 'hidden'
  }) || (root as HTMLElement)
  const content = node.querySelector('.uni-scroll-view-content') as HTMLElement | null
  if (content) {
    content.style.transition = ''
    content.style.webkitTransition = ''
    content.style.transform = ''
  }
  if (node.style.overflowY === 'hidden') node.style.overflowY = ''
  const duration = quietMotion.value ? 0 : 200
  const start = node.scrollTop
  if (duration <= 0 || start <= 0) {
    node.scrollTop = 0
    return true
  }
  const began = performance.now()
  const frame = () => {
    const progress = Math.min(1, (performance.now() - began) / duration)
    const eased = 1 - (1 - progress) * (1 - progress)
    node.scrollTop = Math.round(start * (1 - eased))
    if (progress < 1) setTimeout(frame, 16)
  }
  setTimeout(frame, 16)
  return true
}

import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { quietMotion } from './useMotion'
import { attachCover, consumeRootEnter, finishCover, type CoverPage } from '../services/root-transition'

/** 主页面和设置切换时，新界面从右侧盖住还留在底下的上一界面。减少动态效果时不播，之后打开也不补播。 */
export function useRootPageMotion(page: CoverPage) {
  const enter = ref(consumeRootEnter(page) && !quietMotion.value)
  let stop = () => {}
  watch(quietMotion, (quiet) => {
    if (!quiet) return
    enter.value = false
    finishCover()
  })
  onMounted(() => {
    if (!enter.value) {
      finishCover()
      return
    }
    if (typeof document === 'undefined') {
      const timer = setTimeout(() => {
        enter.value = false
        finishCover()
      }, 420)
      stop = () => clearTimeout(timer)
      return
    }
    const screen = document.querySelector('.root-enter-right')
    if (!screen) {
      finishCover()
      return
    }
    attachCover(screen)
    const done = (event?: Event) => {
      if (event && (event as AnimationEvent).animationName !== 'root-enter-right') return
      stop()
      enter.value = false
      finishCover()
    }
    const timer = setTimeout(done, 700)
    screen.addEventListener('animationend', done)
    stop = () => {
      clearTimeout(timer)
      screen.removeEventListener('animationend', done)
    }
  })
  onUnmounted(() => stop())
  return {
    motionClass: computed(() => {
      if (quietMotion.value) return 'pr-quiet'
      return enter.value ? 'root-enter-right' : ''
    }),
  }
}

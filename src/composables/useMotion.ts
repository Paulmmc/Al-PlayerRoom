import { computed, onUnmounted, ref, watch } from 'vue'
import type { Ref } from 'vue'

const key = 'playerroom.reduceMotion'
export const reduceMotion = ref(false)
const systemReduced = ref(false)
try { reduceMotion.value = uni.getStorageSync(key) === true } catch {}
// #ifdef H5
if (typeof window !== 'undefined' && window.matchMedia) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  systemReduced.value = query.matches
  query.addEventListener?.('change', event => { systemReduced.value = event.matches })
}
// #endif
export const quietMotion = computed(() => reduceMotion.value || systemReduced.value)

export function setReduced(value: boolean) {
  reduceMotion.value = value
  try { uni.setStorageSync(key, value) }
  catch { uni.showToast({ title: '仅本次生效', icon: 'none' }) }
}

/** A transient visual cue. Business state never waits for its timer. */
export function useCue() {
  const cue = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(timer)
    cue.value = ''
  }
  function play(id: string, ms = 300) {
    clear()
    if (quietMotion.value) return
    cue.value = id
    timer = setTimeout(clear, ms)
  }
  watch(quietMotion, clear)
  onUnmounted(clear)
  return { cue, play, clear }
}

/** Retain the outgoing panel briefly without delaying its logical close. */
export function usePanel<T>(source: Ref<T>) {
  const displayed = ref(source.value) as Ref<T>
  const closing = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch([source, quietMotion], ([value, quiet]) => {
    clearTimeout(timer)
    closing.value = !quiet && !value && !!displayed.value
    if (!closing.value) displayed.value = value
    else timer = setTimeout(() => {
      displayed.value = value
      closing.value = false
    }, 160)
  })
  onUnmounted(() => clearTimeout(timer))
  return { displayed, closing }
}

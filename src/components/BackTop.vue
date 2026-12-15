<template>
  <view
    v-if="visible"
    class="back-top"
    :class="{ still: quietMotion }"
    role="button"
    aria-label="回到顶部"
    :style="boxStyle"
    @click="emit('top')"
  >
    <view class="mark" />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { quietMotion } from '../composables/useMotion'
import { appearanceTheme } from '../services/appearance'

const props = defineProps<{
  distance: number
  raised?: boolean
}>()

const emit = defineEmits<{ top: [] }>()

const theme = appearanceTheme
const lifted = ref('')
const threshold = (() => {
  try { return Math.round((uni.getSystemInfoSync().windowHeight || 640) * 0.85) }
  catch { return 540 }
})()
const visible = computed(() => props.distance > threshold)

watch(() => props.raised, async (raised) => {
  lifted.value = ''
  if (!raised) return
  await nextTick()
  uni.createSelectorQuery().select('.undo').boundingClientRect((rect) => {
    const box = Array.isArray(rect) ? rect[0] : rect
    if (!box || typeof box.top !== 'number') return
    const height = uni.getSystemInfoSync().windowHeight || 0
    const gap = uni.upx2px(16)
    lifted.value = `${Math.max(0, height - box.top + gap)}px`
  }).exec()
}, { immediate: true })

const boxStyle = computed(() => ({
  background: theme.value.cardBg,
  '--mark': theme.value.accent,
  bottom: props.raised && lifted.value
    ? lifted.value
    : 'calc(32rpx + env(safe-area-inset-bottom))',
}))
</script>

<style scoped>
.back-top {
  position: fixed;
  z-index: 20;
  left: 36rpx;
  width: 88rpx;
  height: 88rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12rpx 28rpx rgba(0, 0, 0, 0.28);
}

.back-top:active { transform: scale(0.92); }
.back-top.still:active { transform: none; opacity: 0.78; }

.mark {
  width: 18rpx;
  height: 18rpx;
  margin-top: 8rpx;
  border-top: 4rpx solid var(--mark);
  border-right: 4rpx solid var(--mark);
  transform: rotate(-45deg);
}
</style>

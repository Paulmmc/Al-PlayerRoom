<template>
  <view v-if="displayed" class="overlay" :class="{ closing, animated: !quietMotion }" @click.self="finish">
    <view class="sheet" :style="sheetStyle" @click.stop>
      <view class="heading">
        <text>外观</text>
        <button class="close" aria-label="关闭外观" @click="finish">×</button>
      </view>
      <view class="cards">
        <view v-for="item in looks" :key="item.id" class="pick" @click="choose(item.id)">
          <view class="preview" :style="{ background: item.pageBg, borderColor: item.id === appearance ? item.accent : 'transparent' }">
            <view class="bar" :style="{ background: item.navBg }" />
            <view class="mini" :style="{ background: item.cardBg }" />
            <view class="thumb" :style="{ background: item.accent }" />
            <text v-if="item.id === appearance" class="mark" :style="{ color: item.accent }">✓</text>
          </view>
          <text class="name">{{ item.name }}</text>
        </view>
      </view>
      <view class="motion-row">
        <text>减少动态效果</text>
        <switch :checked="quietMotion" :disabled="quietMotion && !reduceMotion" :color="appearanceTheme.accent" @change="changeMotion" />
      </view>
      <text class="note">选择后自动保存</text>
      <button class="done" @click="finish">完成</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { APPEARANCE_ORDER, APPEARANCES } from '../theme/store'
import type { AppearanceId } from '../theme/store'
import { appearance, appearanceOpen, appearanceTheme, closeAppearance, setAppearance } from '../services/appearance'

import { usePanel, quietMotion, reduceMotion, setReduced } from '../composables/useMotion'
const { displayed, closing } = usePanel(appearanceOpen)
const looks = APPEARANCE_ORDER.map((id) => APPEARANCES[id])
const sheetStyle = computed(() => ({
  background: appearanceTheme.value.cardBg,
  color: appearanceTheme.value.text,
  '--accent': appearanceTheme.value.accent,
  '--on': appearanceTheme.value.tabActiveText,
}))

function changeMotion(event: Event) {
  setReduced((event as Event & { detail: { value: boolean } }).detail.value)
}

function choose(id: AppearanceId) {
  if (id === appearance.value) return
  const saved = setAppearance(id)
  if (!saved) uni.showToast({ title: '已应用，外观保存失败', icon: 'none' })
}

function finish() {
  closeAppearance()
}

function keyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') finish()
}

onMounted(() => {
  // #ifdef H5
  window.addEventListener('keydown', keyDown)
  // #endif
})

onUnmounted(() => {
  // #ifdef H5
  window.removeEventListener('keydown', keyDown)
  // #endif
  closeAppearance()
})
</script>

<style scoped>
@import './panel-motion.css';
.overlay { position: fixed; inset: 0; z-index: 300; background: rgba(0,0,0,.35); display: flex; align-items: flex-end; }
.sheet { width: 100%; border-radius: 24rpx 24rpx 0 0; padding: 28rpx 28rpx calc(28rpx + env(safe-area-inset-bottom)); box-sizing: border-box; }
.heading { display: flex; align-items: center; justify-content: space-between; font-size: 34rpx; font-weight: 700; }
.close { margin: 0; background: transparent; color: inherit; font-size: 40rpx; line-height: 1; }
.cards { display: flex; gap: 16rpx; margin-top: 24rpx; }
.pick { flex: 1; min-width: 0; }
.preview { position: relative; height: 180rpx; border-radius: 16rpx; border: 4rpx solid transparent; overflow: hidden; }
.bar { height: 28rpx; }
.mini { height: 72rpx; margin: 16rpx; border-radius: 10rpx; }
.thumb { position: absolute; left: 16rpx; right: 16rpx; bottom: 16rpx; height: 22rpx; border-radius: 999rpx; }
.mark { position: absolute; top: 8rpx; right: 12rpx; font-size: 28rpx; font-weight: 700; }
.name { display: block; text-align: center; margin-top: 12rpx; font-size: 26rpx; }
.note { display: block; margin-top: 18rpx; opacity: .7; font-size: 22rpx; }
.done { margin-top: 16rpx; background: var(--accent); color: var(--on); }
.motion-row { display: flex; align-items: center; justify-content: space-between; margin-top: 24rpx; font-size: 28rpx; }
</style>

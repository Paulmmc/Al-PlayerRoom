<template>
  <view
    :id="domId"
    class="card"
    :class="{ compact, arrival: highlight, pressed: pressed && !quietMotion && !highlight }"
    :style="{ background: theme.cardBg }"
    @touchstart="holdStart"
    @touchmove="holdMove"
    @touchend="holdEnd"
    @touchcancel="holdEnd"
    @mousedown="holdStart"
    @mousemove="holdMove"
    @mouseup="holdEnd"
    @mouseleave="holdEnd"
    @click="onClick"
  >
    <view class="top">
      <image class="cover" :src="item.game.coverImage" mode="aspectFill" />
      <view class="meta">
        <text class="name" :style="{ color: theme.text }">{{ item.game.title }}</text>
        <text class="sub" :style="{ color: theme.muted }">{{ platformLabel(item.game.platform as Platform) }} · {{ journalKindLabel(item.kind) }}</text>
      </view>
      <text v-if="item.featured" class="star" :class="{ bounce: starred }" :style="{ color: theme.accent }">★ 喜爱</text>
      <view class="more" :style="{ color: theme.text }" @touchstart.stop="holdEnd" @mousedown.stop="holdEnd" aria-label="更多" @click.stop="emit('menu')">
        <view class="dot" />
        <view class="dot" />
        <view class="dot" />
      </view>
    </view>
    <text v-if="item.text" class="body" :style="{ color: theme.text }">{{ item.text }}</text>
    <text v-if="showMore" class="full" :style="{ color: theme.accent }" @click.stop="emit('open')">阅读全文</text>
    <view v-if="item.images.length" class="photos" :class="{ many: item.images.length > 1 }">
      <image
        v-for="(image, index) in item.images"
        :key="image.id"
        class="photo"
        @touchstart.stop="holdEnd" @mousedown.stop="holdEnd"
        :src="mediaUrl(image.url)"
        mode="aspectFill"
        @click.stop="emit('preview', index)"
      />
    </view>
    <text v-else-if="item.imageUnavailable" class="lost" :style="{ color: theme.muted }">旧图不可用</text>
  </view>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { quietMotion } from '../composables/useMotion'
import { useLongPress } from '../composables/useLongPress'
import { mediaUrl } from '../services/api'
import { appearanceTheme } from '../services/appearance'
import { platformLabel } from '../services/catalog'
import { journalKindLabel } from '../services/journal-date'
import type { JournalRecord, Platform } from '../types/catalog'

const props = defineProps<{ highlight?: boolean; starred?: boolean; item: JournalRecord; domId?: string; compact?: boolean }>()
const emit = defineEmits<{ open: []; menu: []; preview: [index: number] }>()
const theme = appearanceTheme
const hold = useLongPress()
const pressed = ref(false)
onUnmounted(hold.reset)

const showMore = computed(() => {
  const text = props.item.text || ''
  return text.split('\n').length > 4 || Array.from(text).length > 72
})

function holdStart(event: TouchEvent | MouseEvent) {
  pressed.value = true
  hold.start(event, () => {
    pressed.value = false
    emit('menu')
  })
}
function holdMove(event: TouchEvent | MouseEvent) {
  pressed.value = false
  hold.move(event)
}
function holdEnd() {
  pressed.value = false
  hold.end()
}
function onClick() {
  if (hold.takeSuppressedClick()) return
  emit('open')
}
</script>

<style scoped>
.card.pressed { transform: scale(.98); transition-duration: 90ms; }
.card {
  transition: transform 160ms ease-out;
  border-radius: 20rpx;
  padding: 20rpx;
  margin-bottom: 16rpx;
}
.top {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.cover {
  width: 56rpx;
  height: 84rpx;
  border-radius: 8rpx;
  background: rgba(127, 127, 127, 0.15);
  flex-shrink: 0;
}
.meta {
  flex: 1;
  min-width: 0;
}
.name,
.sub,
.body,
.lost {
  display: block;
}
.name {
  font-size: 28rpx;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sub,
.lost,
.full {
  font-size: 22rpx;
}
.star {
  flex-shrink: 0;
  font-size: 22rpx;
  font-weight: 700;
}
.more {
  flex-shrink: 0;
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
}
.dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  background: currentColor;
}
.body {
  margin-top: 16rpx;
  font-size: 28rpx;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.full {
  display: inline-block;
  margin-top: 8rpx;
  font-weight: 700;
}
.photos {
  margin-top: 16rpx;
}
.photos.many {
  display: flex;
  gap: 8rpx;
}
.photo {
  width: 100%;
  height: 320rpx;
  border-radius: 12rpx;
  background: rgba(127, 127, 127, 0.12);
}
.many .photo {
  flex: 1;
  width: 0;
  height: 180rpx;
}
.compact .body {
  -webkit-line-clamp: 2;
}
.compact .photo {
  height: 140rpx;
}
.arrival { animation: entry-in 200ms ease-out; }
.bounce { display: inline-block; animation: star-in 260ms ease-out; }
@keyframes entry-in { from { opacity: .35; transform: translateY(-10rpx); } to { opacity: 1; transform: none; } }
@keyframes star-in { 0% { transform: scale(.7); } 60% { transform: scale(1.03) rotate(-5deg); } 100% { transform: none; } }
</style>

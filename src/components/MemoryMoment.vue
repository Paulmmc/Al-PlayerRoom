<template>
  <view class="moment" :style="{ background: theme.cardBg }">
    <text class="tag" :style="{ color: tag === '精选' ? theme.accent : theme.muted }">{{ tag }}</text>
    <text class="meta" :style="{ color: theme.muted }">{{ journalDateLabel(item.entryDate) }}</text>
    <text v-if="item.text" class="body" :style="{ color: theme.text }" @click="emit('open')">{{ item.text }}</text>
    <text v-if="item.text && full" class="link" :style="{ color: theme.accent }" @click="emit('open')">阅读全文</text>
    <view v-if="item.images.length === 1" class="photos">
      <image
        v-if="!failed[item.images[0].id]"
        class="photo-one"
        :src="src(item.images[0])"
        mode="widthFix"
        @error="markFailed(item.images[0].id)"
        @click.stop="preview(0)"
      />
      <view v-else class="photo-miss" :style="{ background: theme.pageBg }">
        <text class="hint" :style="{ color: theme.muted }">图片暂未加载</text>
        <text class="retry" :style="{ color: theme.accent }" @click.stop="retry(item.images[0].id)">重试</text>
      </view>
    </view>
    <view v-else-if="item.images.length > 1" class="photos many">
      <template v-for="(image, index) in item.images" :key="image.id">
        <image
          v-if="!failed[image.id]"
          class="photo"
          :src="src(image)"
          mode="aspectFill"
          @error="markFailed(image.id)"
          @click.stop="preview(index)"
        />
        <view v-else class="photo photo-miss" :style="{ background: theme.pageBg }">
          <text class="hint" :style="{ color: theme.muted }">图片暂未加载</text>
          <text class="retry" :style="{ color: theme.accent }" @click.stop="retry(image.id)">重试</text>
        </view>
      </template>
    </view>
    <text v-if="item.imageUnavailable" class="hint" :style="{ color: theme.muted }">旧图不可用</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { mediaUrl } from '../services/api'
import { journalDateLabel } from '../services/journal-date'
import { appearanceTheme } from '../services/appearance'
import { momentNeedsFull, momentTag } from '../services/memory-view'
import type { JournalImageRef, JournalRecord } from '../types/catalog'

const props = defineProps<{ item: JournalRecord; usingFeatured: boolean }>()
const emit = defineEmits<{ open: [] }>()
const theme = appearanceTheme
const failed = ref<Record<string, boolean>>({})
const nonce = ref<Record<string, number>>({})
const tag = computed(() => momentTag(props.item.featured, props.usingFeatured))
const full = computed(() => momentNeedsFull(props.item.text))

function src(image: JournalImageRef) {
  const base = mediaUrl(image.url)
  const extra = nonce.value[image.id] || 0
  if (!extra) return base
  return `${base}${base.includes('?') ? '&' : '?'}retry=${extra}`
}

function markFailed(id: string) {
  failed.value = { ...failed.value, [id]: true }
}

function retry(id: string) {
  nonce.value = { ...nonce.value, [id]: (nonce.value[id] || 0) + 1 }
  const next = { ...failed.value }
  delete next[id]
  failed.value = next
}

function preview(index: number) {
  const urls = props.item.images.map((image) => mediaUrl(image.url))
  uni.previewImage({ urls, current: urls[index] || urls[0] })
}
</script>

<style scoped>
.hint, .link, .meta, .body, .retry { display: block; }
.hint { margin-top: 12rpx; font-size: 24rpx; line-height: 1.5; }
.link, .retry { margin-top: 20rpx; font-size: 28rpx; font-weight: 700; }
.meta { margin-top: 8rpx; font-size: 24rpx; }
.moment { margin-top: 16rpx; padding: 20rpx; border-radius: 20rpx; }
.tag { font-size: 22rpx; }
.body {
  margin-top: 8rpx;
  font-size: 28rpx;
  line-height: 1.5;
  white-space: pre-wrap;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.photos { margin-top: 16rpx; }
.photo-one { width: 100%; border-radius: 12rpx; }
.many { display: flex; gap: 8rpx; }
.photo { flex: 1; width: 0; height: 180rpx; border-radius: 12rpx; }
.photo-miss { min-height: 120rpx; border-radius: 12rpx; padding: 16rpx; }
</style>

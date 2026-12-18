<template>
  <view class="page" :style="{ background: theme.pageBg, color: theme.text }">
    <view class="bar-slot" :style="{ height: (statusBar + 44) + 'px' }">
    <view class="bar pr-topbar" :style="{ paddingTop: statusBar + 'px', background: theme.navBg, color: navColor }">
      <text class="side" @click="leave">返回</text>
      <text class="title">手账详情</text>
      <text class="side"></text>
    </view>
    </view>
    <view v-if="missing" class="empty">{{ missing }}</view>
    <view v-else-if="entry" class="body">
      <view class="game" :style="{ background: theme.cardBg }" @click="openGame">
        <image class="cover" :src="entry.game.coverImage" mode="aspectFill" />
        <view class="grow">
          <text class="name">{{ entry.game.title }}</text>
          <text class="muted" :style="{ color: theme.muted }">{{ platformLabel(entry.game.platform as Platform) }}</text>
        </view>
        <text :style="{ color: theme.accent }">查看游戏</text>
      </view>
      <view class="line">
        <text>{{ journalDateLabel(entry.entryDate) }} · {{ journalKindLabel(entry.kind) }}</text>
        <text class="more" @click="menu">···</text>
      </view>
      <text v-if="!entry.editable" class="warn">游戏已移出个人库</text>
      <text class="copy">{{ entry.text }}</text>
      <view v-for="(image, index) in entry.images" :key="image.id" class="frame" @click="preview(index)">
        <image v-if="!failed.includes(image.id)" class="shot" :src="mediaUrl(image.url)" mode="widthFix" @error="markFailed(image.id)" />
        <view v-else class="retry" @click.stop="clearFailed(image.id)">
          <text>图片没有加载出来</text>
          <text :style="{ color: theme.accent }">重试</text>
        </view>
      </view>
      <text v-if="entry.imageUnavailable" class="muted" :style="{ color: theme.muted }">旧图不可用，可以编辑后重新上传</text>
      <view class="actions">
        <view class="btn ghost" :style="{ background: theme.cardBg, color: theme.text }" @click="feature">{{ entry.featured ? '★ 已设为喜爱' : '☆ 设为喜爱' }}</view>
        <view class="btn main" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="share = true">生成分享卡</view>
      </view>
    </view>
    <view v-else class="empty" :style="{ color: theme.muted }">正在读取</view>
    <ShareCard
      v-if="share && entry"
      mode="entry"
      :title="entry.game.title"
      :date="journalDateLabel(entry.entryDate)"
      :text="entry.text"
      :images="entry.images.map((image) => image.url)"
      @close="share = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import ShareCard from '../../components/ShareCard.vue'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import { appearanceTheme } from '../../services/appearance'
import { deleteJournal, getJournal, patchJournal, platformLabel } from '../../services/catalog'
import { journalDateLabel, journalKindLabel } from '../../services/journal-date'
import { journalState, openJournalMenu } from '../../services/journal-state'
import type { JournalRecord, Platform } from '../../types/catalog'

const theme = appearanceTheme
const navColor = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))
const statusBar = ref(0)
const entryId = ref('')
const entry = ref<JournalRecord | null>(null)
const missing = ref('')
const failed = ref<string[]>([])
const share = ref(false)

try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

onLoad((query) => {
  entryId.value = typeof query?.id === 'string' ? query.id : ''
})

onShow(() => {
  void load()
})

async function load() {
  if (!entryId.value) {
    missing.value = '没有这条手账'
    return
  }
  try {
    entry.value = await getJournal(entryId.value)
    missing.value = ''
  } catch (error) {
    entry.value = null
    missing.value = (error as ApiFailure).code === 'not_found' ? '这条手账已经不在了' : ((error as ApiFailure).message || '手账暂时没有连上')
  }
}

function leave() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/journal/index' })
}

function openGame() {
  if (!entry.value || entry.value.game.removed) {
    uni.showToast({ title: '游戏已移出个人库', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/game/detail?id=${entry.value.game.userGameId}` })
}

function preview(index: number) {
  if (!entry.value) return
  uni.previewImage({
    urls: entry.value.images.map((image) => mediaUrl(image.url)),
    current: index,
  })
}

function markFailed(id: string) {
  if (!failed.value.includes(id)) failed.value = [...failed.value, id]
}

function clearFailed(id: string) {
  failed.value = failed.value.filter((item) => item !== id)
}

function menu() {
  if (!entry.value) return
  if (!entry.value.editable) {
    uni.showToast({ title: '游戏已移出个人库', icon: 'none' })
    return
  }
  openJournalMenu(entry.value.featured, {
    edit: () => uni.navigateTo({ url: `/pages/journal/edit?id=${entry.value?.id}` }),
    feature: () => void feature(),
    remove: () => remove(),
  })
}

async function feature() {
  if (!entry.value || !entry.value.editable) return
  try {
    entry.value = await patchJournal(entry.value.id, { featured: !entry.value.featured, version: entry.value.version })
    journalState.dirty = true
    journalState.focusId = entry.value.id
  } catch (error) {
    uni.showToast({ title: (error as ApiFailure).message || '没有保存', icon: 'none' })
    await load()
  }
}

function remove() {
  if (!entry.value) return
  const current = entry.value
  uni.showModal({
    title: '删除这条手账？',
    content: '游戏和排期不会删除',
    confirmColor: '#e60012',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteJournal(current.id, current.version)
        journalState.dirty = true
        leave()
      } catch (error) {
        uni.showToast({ title: (error as ApiFailure).message || '删除失败', icon: 'none' })
      }
    },
  })
}
</script>

<style scoped>
.page { min-height: 100vh; }
.bar { display: flex; align-items: center; height: 44px; box-sizing: content-box; }
.side { width: 120rpx; padding-left: 24rpx; font-size: 28rpx; }
.title { flex: 1; text-align: center; font-size: 32rpx; font-weight: 700; }
.body, .empty { padding: 24rpx 28rpx 80rpx; }
.game, .line, .actions { display: flex; align-items: center; }
.game { gap: 16rpx; padding: 16rpx; border-radius: 16rpx; }
.grow { flex: 1; }
.cover { width: 72rpx; height: 108rpx; border-radius: 8rpx; }
.name, .copy, .muted, .warn { display: block; }
.name { font-size: 32rpx; font-weight: 700; }
.muted, .warn { font-size: 24rpx; margin-top: 12rpx; }
.line { justify-content: space-between; margin-top: 20rpx; font-size: 26rpx; }
.more { font-size: 40rpx; padding: 0 8rpx; }
.copy { margin-top: 20rpx; font-size: 32rpx; line-height: 1.6; white-space: pre-wrap; }
.frame { margin-top: 16rpx; }
.shot { width: 100%; border-radius: 12rpx; }
.retry { padding: 40rpx; text-align: center; background: rgba(127,127,127,0.12); border-radius: 12rpx; }
.actions { gap: 16rpx; margin-top: 28rpx; }
.btn { flex: 1; min-height: 80rpx; line-height: 80rpx; text-align: center; border-radius: 16rpx; font-size: 28rpx; font-weight: 700; }
</style>

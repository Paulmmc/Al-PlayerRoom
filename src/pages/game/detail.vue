<template>
  <view v-if="game" class="page" :style="{ background: theme.pageBg }">
    <view class="hero-cover">
      <image
        v-if="cover"
        class="hero-image fade-in"
        :src="cover"
        mode="aspectFill"
      />
      <view
        v-else
        class="hero-image hero-fallback fade-in"
        :style="{ backgroundColor: game.coverColor }"
      />
      <view class="hero-mask" :style="maskStyle" />
      <view class="hero-meta">
        <text class="badge" :style="{ background: theme.accent }">{{ platformText }}</text>
        <text class="hero-title" :style="{ color: game.platform === 'switch' ? '#fff' : '#f5f7fa' }">
          {{ game.title }}
        </text>
      </view>
    </view>

    <view class="panel fade-in-late" :style="{ background: theme.cardBg }">
      <text class="title" :style="{ color: theme.text }">{{ game.title }}</text>
      <view class="tags">
        <text
          v-for="tag in game.tags"
          :key="tag"
          class="tag"
          :style="tagStyle"
        >
          {{ tag }}
        </text>
      </view>
      <text class="summary" :style="{ color: theme.muted }">{{ game.summary }}</text>
      <text class="play-line" :style="{ color: theme.text }">达成目标 {{ goalCount }} · 已游玩 {{ dayCount }} 天</text>
      <view class="quick">
        <text class="plan-entry" :style="{ color: theme.accent }" @click="openPlan">安排游玩</text>
        <text class="plan-entry" :style="{ color: theme.accent }" @click="writeJournal">记一笔</text>
      </view>
      <view class="archive-row">
        <text :style="{ color: theme.text }">{{ game.onShelf ? '已归档' : '未归档' }}</text>
        <text class="archive-note" :style="{ color: theme.muted }">把这段冒险收进回忆，记录会保留</text>
        <text class="plan-entry" :style="{ color: theme.accent }" @click="toggleShelf">{{ game.onShelf ? '开封继续玩' : '封盘，留作回忆' }}</text>
      </view>
      <view class="note-box">
        <input
          class="note-input"
          type="text"
          v-model="note"
          maxlength="40"
          placeholder="写一句备注"
          placeholder-class="note-placeholder"
          confirm-type="done"
          :style="{ color: theme.text }"
          @blur="saveNote"
        />
      </view>
    </view>

    <view class="journal fade-in-late">
      <view class="journal-head">
        <text class="section-label" :style="{ color: theme.text }">手账</text>
        <text class="journal-add" :style="{ color: theme.muted }">最近记录</text>
      </view>
      <text v-if="!recentJournal.length" class="journal-empty" :style="{ color: theme.muted }">还没有记录</text>
      <JournalCard
        v-for="item in recentJournal"
        :key="item.id"
        :item="item"
        @open="openJournal(item.id)"
        @menu="journalActions(item)"
        @preview="previewJournal(item, $event)"
      />
      <text v-if="recentJournal.length" class="journal-more" :style="{ color: theme.accent }" @click="allJournal">查看全部手账</text>
    </view>

    <button class="delete-btn" @click="confirmDelete">从游戏库移除</button>
  </view>
  <view v-else class="page empty" :style="{ background: theme.pageBg }">
    <text class="empty-text">游戏不存在</text>
  </view>
  <PlanSheet v-if="planOpen" ref="planSheet" :initial-date="Date.now()" :game-id="gameId" @close="planOpen = false" @saved="planSaved" />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBackPress, onHide, onLoad, onShow } from '@dcloudio/uni-app'
import JournalCard from '../../components/JournalCard.vue'
import PlanSheet from '../../components/PlanSheet.vue'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import {
  deleteJournal,
  gameCover,
  getGame,
  patchJournal,
  platformLabel,
  reloadFromStorage,
  removeGame,
  setOnShelf,
  updateGame,
} from '../../services/catalog'
import { appearanceTheme } from '../../services/appearance'
import { libraryPlatform, applyLibraryNav } from '../../services/library-theme'
import { doneGoalCount, playedDayCount } from '../../services/play-summary'
import { journalState, openJournalMenu } from '../../services/journal-state'
import { shanghaiToday } from '../../services/journal-date'
import type { Game, JournalEntry, JournalRecord } from '../../types/catalog'

const gameId = ref('')
const game = ref<Game | undefined>()
const note = ref('')
const planOpen = ref(false)
const theme = appearanceTheme
const goalCount = computed(() => (game.value ? doneGoalCount(game.value) : 0))
const dayCount = computed(() => (game.value ? playedDayCount(game.value) : 0))

const platformText = computed(() =>
  game.value ? platformLabel(game.value.platform) : '',
)

const cover = computed(() => (game.value ? gameCover(game.value) : ''))

const maskStyle = computed(() => {
  const platform = game.value?.platform
  if (platform === 'switch') {
    return {
      background:
        'linear-gradient(transparent 30%, rgba(0,0,0,0.55) 100%)',
    }
  }
  if (platform === 'ps5') {
    return {
      background:
        'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.2) 70%)',
    }
  }
  return {
    background:
      'linear-gradient(transparent 20%, rgba(27,40,56,0.95) 100%)',
  }
})

const tagStyle = computed(() => ({
  color: theme.value.muted,
  background: theme.value.pageBg,
}))

const recentJournal = computed(() => (game.value ? game.value.journal.slice(0, 3).map((entry) => toJournal(game.value as Game, entry)) : []))

function toJournal(current: Game, entry: JournalEntry): JournalRecord {
  const images = entry.images?.length
    ? entry.images
    : entry.image
      ? [{ id: entry.id, assetId: '', url: entry.image, width: null, height: null }]
      : []
  return {
    id: entry.id,
    entryDate: entry.entryDate || shanghaiToday(entry.at),
    at: entry.at,
    text: entry.text,
    kind: entry.kind || 'note',
    featured: entry.featured === true,
    version: entry.version || 1,
    createdAt: '',
    updatedAt: '',
    images,
    imageUnavailable: entry.imageUnavailable === true,
    editable: true,
    game: {
      userGameId: current.id,
      gameId: '',
      title: current.title,
      platform: current.platform,
      coverImage: current.coverImage,
      removed: false,
    },
  }
}

function writeJournal() {
  if (!game.value) return
  uni.navigateTo({ url: `/pages/journal/edit?userGameId=${game.value.id}` })
}

function openJournal(id: string) {
  uni.navigateTo({ url: `/pages/journal/detail?id=${id}` })
}

function allJournal() {
  if (!game.value) return
  uni.navigateTo({ url: `/pages/journal/index?userGameId=${game.value.id}` })
}

function previewJournal(item: JournalRecord, index: number) {
  uni.previewImage({ urls: item.images.map((image) => mediaUrl(image.url)), current: index })
}

function journalActions(item: JournalRecord) {
  openJournalMenu(item.featured, {
    edit: () => uni.navigateTo({ url: `/pages/journal/edit?id=${item.id}` }),
    feature: () => void featureJournal(item),
    remove: () => removeJournal(item),
  })
}

async function featureJournal(item: JournalRecord) {
  try {
    await patchJournal(item.id, { featured: !item.featured, version: item.version })
    await refresh()
  } catch (error) {
    uni.showToast({ title: (error as ApiFailure).message || '没有保存', icon: 'none' })
  }
}

function removeJournal(item: JournalRecord) {
  uni.showModal({
    title: '删除这条手账？',
    content: '游戏和排期不会删除',
    confirmColor: '#e60012',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteJournal(item.id, item.version)
        journalState.dirty = true
        await refresh()
      } catch (error) {
        uni.showToast({ title: (error as ApiFailure).message || '删除失败', icon: 'none' })
      }
    },
  })
}

async function refresh() {
  if (!gameId.value) return
  await reloadFromStorage()
  game.value = getGame(gameId.value)
  note.value = game.value?.note ?? ''
  if (game.value) {
    applyLibraryNav(game.value.title)
  }
}

onLoad((query) => {
  gameId.value = query?.id ?? ''
  refresh()
})

onShow(() => {
  refresh()
})

function openPlan() {
  planOpen.value = true
}

function planSaved(message: string) {
  planOpen.value = false
  refresh()
  uni.showToast({ title: message, icon: 'none' })
}

onHide(() => { planOpen.value = false })
const planSheet = ref<{ back: () => void } | null>(null)
onBackPress(() => {
  if (!planOpen.value) return false
  planSheet.value?.back()
  return true
})

async function toggleShelf() {
  if (!game.value) return
  const on = !game.value.onShelf
  const updated = await setOnShelf(game.value.id, on)
  if (!updated) {
    uni.showToast({ title: on ? '封盘失败' : '开封失败', icon: 'none' })
    return
  }
  game.value = updated
  if (!on) return
  uni.showModal({
    title: '已收进封盘回忆',
    confirmText: '去回看',
    cancelText: '留在这里',
    success: (result) => {
      if (result.confirm) uni.navigateTo({ url: '/pages/shelf/index' })
    },
  })
}
async function saveNote() {
  if (!game.value) return
  const next = note.value.trim().slice(0, 40)
  note.value = next
  if (next === game.value.note) return
  const updated = await updateGame(game.value.id, { note: next })
  if (!updated) {
    uni.showToast({ title: '保存失败', icon: 'none' })
    return
  }
  game.value = updated
}

function confirmDelete() {
  if (!gameId.value) return
  uni.showModal({
    title: '删除游戏',
    content: '从我的游戏库移除后，公共资料还在。手账和排期会留着，以后再次加入会恢复。',
    confirmColor: '#e60012',
    success: async (res) => {
      if (!res.confirm) return
      const ok = await removeGame(gameId.value)
      if (!ok) {
        uni.showToast({ title: '删除失败', icon: 'none' })
        return
      }
      uni.showToast({ title: '已删除', icon: 'success' })
      setTimeout(() => {
        uni.navigateBack()
      }, 350)
    },
  })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding-bottom: 48rpx;
  box-sizing: border-box;
}

.hero-cover {
  position: relative;
  height: 420rpx;
  overflow: hidden;
}

.hero-image {
  width: 100%;
  height: 100%;
  display: block;
}

.hero-fallback {
  background: #2a3350;
}

.fade-in {
  animation: fadeIn 0.4s ease both;
}

.fade-in-late {
  animation: fadeIn 0.4s ease 0.08s both;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.hero-mask {
  position: absolute;
  inset: 0;
}

.hero-meta {
  position: absolute;
  left: 32rpx;
  right: 32rpx;
  bottom: 28rpx;
  z-index: 1;
}

.badge {
  display: inline-block;
  color: #fff;
  font-size: 22rpx;
  padding: 6rpx 16rpx;
  border-radius: 8rpx;
  margin-bottom: 12rpx;
}

.hero-title {
  display: block;
  font-size: 40rpx;
  font-weight: 700;
}

.panel {
  margin: 24rpx 28rpx 0;
  padding: 28rpx;
  border-radius: 16rpx;
}

.title {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
  margin-bottom: 16rpx;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-bottom: 20rpx;
}

.tag {
  font-size: 22rpx;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
}

.summary {
  font-size: 28rpx;
  line-height: 1.6;
}

.status-row {
  display: flex;
  gap: 12rpx;
  margin-top: 24rpx;
}

.status-chip {
  flex: 1;
  height: 64rpx;
  border-radius: 12rpx;
  border-width: 2rpx;
  border-style: solid;
  display: flex;
  align-items: center;
  justify-content: center;
}

.status-chip-text {
  font-size: 24rpx;
  font-weight: 700;
}

.menus {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  margin-top: 20rpx;
}

.plan-entry {
  display: block;
  margin-top: 16rpx;
  font-size: 28rpx;
  font-weight: 700;
}

.archive-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  margin-top: 8rpx;
}

.archive-note {
  display: block;
  margin-top: 8rpx;
  font-size: 24rpx;
  line-height: 1.5;
}











.note-box {
  margin-top: 20rpx;
  border-radius: 12rpx;
  background: rgba(127, 127, 127, 0.12);
  padding: 0 20rpx;
}

.note-input {
  width: 100%;
  height: 72rpx;
  line-height: 72rpx;
  font-size: 28rpx;
  background: transparent;
}

.note-box :deep(uni-input),
.note-box :deep(.uni-input-wrapper),
.note-box :deep(.uni-input-input) {
  width: 100%;
  height: 72rpx !important;
  line-height: 72rpx;
  min-height: 72rpx;
}

.note-placeholder {
  color: #8a93a8;
}

.section {
  padding: 28rpx 28rpx 0;
}

.journal {
  padding: 28rpx 28rpx 0;
}

.journal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
}

.journal-add,
.journal-more {
  font-size: 26rpx;
  font-weight: 700;
}

.journal-empty {
  display: block;
  font-size: 26rpx;
  margin-bottom: 12rpx;
}

.journal-more {
  display: inline-block;
  margin: 4rpx 0 16rpx;
}

.section-label {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}

.shots {
  white-space: nowrap;
  width: 100%;
}

.shot {
  display: inline-block;
  width: 420rpx;
  height: 236rpx;
  border-radius: 12rpx;
  margin-right: 16rpx;
  background: rgba(127, 127, 127, 0.2);
  vertical-align: top;
  animation: fadeIn 0.45s ease both;
}

.edit-btn {
  margin: 40rpx 28rpx 0;
  height: 88rpx;
  line-height: 88rpx;
  border-radius: 16rpx;
  font-size: 30rpx;
  font-weight: 600;
}

.edit-btn::after {
  border: none;
}

.delete-btn {
  margin: 20rpx 28rpx 0;
  height: 80rpx;
  line-height: 80rpx;
  border-radius: 16rpx;
  font-size: 28rpx;
  background: transparent;
  color: #e85a5a;
  border: 1px solid rgba(232, 90, 90, 0.45);
}

.delete-btn::after {
  border: none;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 200rpx;
}

.empty-text {
  color: #6b7388;
  font-size: 28rpx;
}
</style>

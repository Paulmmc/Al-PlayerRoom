<template>
  <view v-if="game" class="page" :class="{ still: quietMotion }" :style="{ background: theme.pageBg }">
    <view class="hero-cover">
      <image
        v-if="cover && !broken" @error="broken = true"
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
      <view class="stats">
        <view class="stat">
          <text class="stat-num" :style="{ color: theme.text }">{{ goalCount }}</text>
          <text class="stat-name" :style="{ color: theme.muted }">达成目标</text>
        </view>
        <view class="stat">
          <text class="stat-num" :style="{ color: theme.text }">{{ dayCount }}</text>
          <text class="stat-name" :style="{ color: theme.muted }">已游玩天数</text>
        </view>
      </view>
      <view class="note-box">
        <input
          class="note-input"
          type="text"
          v-model="note"
          :disabled="saving"
          maxlength="40"
          placeholder="写一句备注"
          placeholder-class="note-placeholder"
          confirm-type="done"
          :style="{ color: theme.text }"
          @blur="saveNote"
        />
      </view>
      <GameNotice :message="message" :action="action" :note="note" @action="retry" />
      <button v-if="retrySave && dirty && !issue" :style="{ color: theme.accent, background: theme.cardBg }" :disabled="saving" @click="commitShelf">保存修改</button>
      <view class="actions">
        <button v-if="isSealed(game)" class="act solid" :style="{ background: theme.tabActiveBg, color: theme.tabActiveText }" @click="openMemory">封盘回忆</button>
        <template v-else>
          <button class="act solid" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="openPlan">排期</button>
          <button class="act ghost" :style="{ color: theme.accent, borderColor: theme.accent }" @click="writeJournal">记一笔</button>
        </template>
        <button class="act ghost" :style="{ color: theme.accent, borderColor: theme.accent }" @click="toggleShelf">{{ game.onShelf ? '开封' : '封盘' }}</button>
      </view>
    </view>

    <view class="panel intro fade-in-late" :style="{ background: theme.cardBg, color: theme.text }">
      <view v-if="game.tags.length" class="tags">
        <text
          v-for="tag in game.tags"
          :key="tag"
          class="tag"
          :style="tagStyle"
        >
          {{ tag }}
        </text>
      </view>
      <text v-if="game.summary.trim()" class="summary" :class="{ open: summaryOpen }" :style="{ color: theme.muted }">{{ game.summary }}</text>
      <text v-if="summaryLong" class="fold" :style="{ color: theme.accent }" @click="summaryOpen = !summaryOpen">{{ summaryOpen ? '收起' : '展开' }}</text>
      <EditionFacts :item="game" />
    </view>

    <view class="journal fade-in-late">
      <view class="journal-head">
        <text class="section-label" :style="{ color: theme.text }">手账</text>
      </view>
      <text v-if="!recentJournal.length" class="journal-empty" :style="{ color: theme.muted }">还没有记录</text>
      <view
        v-for="item in recentJournal"
        :key="item.id"
        class="entry"
        @click="openJournal(item.id)"
      >
        <text class="entry-meta" :style="{ color: theme.muted }">{{ journalDateLabel(item.entryDate) }} · {{ journalKindLabel(item.kind) }}</text>
        <text v-if="item.text" class="entry-text" :style="{ color: theme.text }">{{ item.text }}</text>
      </view>
      <text v-if="recentJournal.length" class="journal-more" :style="{ color: theme.accent }" @click="allJournal">查看全部手账</text>
    </view>

    <button class="delete-btn" @click="confirmDelete">从游戏库移除</button>
  </view>
  <view v-else class="page empty" :style="{ background: theme.pageBg }">
    <GameNotice :message="message" :action="action" :note="note" @action="retry" />
  </view>
  <BackTop v-if="game" :distance="distance" @top="toTop" />
  <view v-if="sealed" class="overlay seal-overlay" @wheel.prevent @touchmove.stop.prevent @click.self="dismissSeal">
    <view class="seal-panel" role="dialog" aria-modal="true" aria-label="已收进封盘库" :style="{ background: theme.cardBg, color: theme.text }">
      <view class="stamp" :class="{ stamping: !quietMotion }" :style="{ color: theme.accent }">
        已封盘
        <text v-if="!quietMotion" class="glint" aria-hidden="true">✦</text>
        <text v-if="!quietMotion" class="glint right" aria-hidden="true">✦</text>
      </view>
      <text class="seal-message">已收进封盘库</text>
      <button tabindex="0" id="seal-confirm" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="reviewSeal">去回看</button>
      <button tabindex="0" id="seal-stay" :style="{ color: theme.muted, background: 'transparent' }" @click="dismissSeal">留在这里</button>
    </view>
  </view>
  <PlanSheet v-if="planOpen" ref="planSheet" :initial-date="Date.now()" :game-id="gameId" @close="planOpen = false" @saved="planSaved" />
</template>

<script setup lang="ts">
import EditionFacts from '../../components/EditionFacts.vue'
import GameNotice from '../../components/GameNotice.vue'
import { useGameDraft } from '../../composables/useGameDraft'
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { quietMotion } from '../../composables/useMotion'
import { onBackPress, onHide, onLoad, onShow } from '@dcloudio/uni-app'
import BackTop from '../../components/BackTop.vue'
import { usePageOffset } from '../../composables/usePageOffset'
import PlanSheet from '../../components/PlanSheet.vue'
import {
  gameCover,
  platformLabel,
  removeGame,
} from '../../services/catalog'
import { appearanceTheme } from '../../services/appearance'
import { isSealed } from '../../services/seal'
import { libraryPlatform, applyLibraryNav } from '../../services/library-theme'
import { doneGoalCount, playedDayCount } from '../../services/play-summary'
import { journalDateLabel, journalKindLabel, shanghaiToday } from '../../services/journal-date'
import type { Game, JournalEntry, JournalRecord } from '../../types/catalog'

const { distance, toTop } = usePageOffset()
const { gameId, game, note, onShelf, saving, dirty, issue, message, action, refresh, saveDraft, retry } = useGameDraft()
const planOpen = ref(false)
const summaryOpen = ref(false)
const theme = appearanceTheme
const goalCount = computed(() => (game.value ? doneGoalCount(game.value) : 0))
const dayCount = computed(() => (game.value ? playedDayCount(game.value) : 0))

const platformText = computed(() =>
  game.value ? platformLabel(game.value.platform) : '',
)

const broken = ref(false)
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

const summaryLong = computed(() => {
  const text = game.value?.summary?.trim() || ''
  return text.split('\n').length > 4 || Array.from(text).length > 72
})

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
  if (!game.value || isSealed(game.value)) return
  uni.navigateTo({ url: `/pages/journal/edit?userGameId=${game.value.id}` })
}

function openJournal(id: string) {
  uni.navigateTo({ url: `/pages/journal/detail?id=${id}` })
}

function allJournal() {
  if (!game.value) return
  uni.navigateTo({ url: `/pages/journal/index?userGameId=${game.value.id}` })
}

async function refreshPage() {
  await refresh()
  if (game.value) applyLibraryNav(game.value.title)
}

onLoad((query) => {
  gameId.value = query?.id ?? ''
})

onShow(refreshPage)

function openMemory() {
  const pages = getCurrentPages()
  if (pages[pages.length - 2]?.route === 'pages/game/memory') uni.navigateBack()
  else uni.navigateTo({ url: '/pages/game/memory?id=' + encodeURIComponent(gameId.value) })
}

function openPlan() {
  if (isSealed(game.value)) return
  planOpen.value = true
}

function planSaved(message: string) {
  planOpen.value = false
  void refreshPage()
  uni.showToast({ title: message, icon: 'none' })
}

onHide(() => { visit++; dismissSeal(); planOpen.value = false })
const planSheet = ref<{ back: () => void } | null>(null)
onBackPress(() => {
  if (sealed.value) { dismissSeal(); return true }
  if (!planOpen.value) return false
  planSheet.value?.back()
  return true
})

const sealed = ref(false)
const sealing = ref(false)
let visit = 0
// #ifdef H5
let returnFocus: HTMLElement | null = null
function sealKeys(event: KeyboardEvent) {
  if (event.key === 'Escape') dismissSeal()
  if (event.key === 'Tab') {
    event.preventDefault()
    const stay = document.activeElement?.id === 'seal-confirm'
    document.getElementById(stay ? 'seal-stay' : 'seal-confirm')?.focus()
  }
}
// #endif
function dismissSeal() {
  sealed.value = false
  // #ifdef H5
  window.removeEventListener('keydown', sealKeys)
  returnFocus?.focus()
  returnFocus = null
  // #endif
}
onUnmounted(() => { visit++; dismissSeal() })
function reviewSeal() {
  dismissSeal()
  uni.navigateTo({ url: '/pages/shelf/index' })
}
async function toggleShelf() {
  if (pendingNote) await pendingNote
  if (!game.value || issue.value || saving.value || sealing.value || sealed.value) return
  onShelf.value = !game.value.onShelf
  await commitShelf()
}

const retrySave = ref(false)
async function commitShelf() {
  if (!game.value || saving.value || !dirty.value) return
  const sealingNow = onShelf.value && !game.value.onShelf
  const token = visit
  sealing.value = true
  try {
    const updated = await saveDraft()
    retrySave.value = !updated
    if (token !== visit || !sealingNow || !updated?.onShelf) return
    sealed.value = true
    // #ifdef H5
    returnFocus = document.activeElement as HTMLElement | null
    window.addEventListener('keydown', sealKeys)
    await nextTick()
    if (sealed.value) document.getElementById('seal-confirm')?.focus()
    // #endif
  } finally {
    sealing.value = false
  }
}

let pendingNote: Promise<Game | undefined> | undefined
function saveNote() {
  if (!game.value || saving.value || issue.value || onShelf.value !== game.value.onShelf) return
  pendingNote = saveDraft().then(result => {
    retrySave.value = !result
    return result
  }).finally(() => { pendingNote = undefined })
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

.still .fade-in, .still .fade-in-late, .still image { animation: none; }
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

.stats {
  display: flex;
}

.stat {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.stat-num {
  font-size: 48rpx;
  font-weight: 700;
  line-height: 1.2;
}

.stat-name {
  margin-top: 6rpx;
  font-size: 24rpx;
}

.archive-state {
  display: block;
  margin-top: 20rpx;
  font-size: 26rpx;
}

.actions {
  display: flex;
  gap: 16rpx;
  margin-top: 20rpx;
}

.act {
  flex: 1;
  height: 88rpx;
  line-height: 88rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  font-size: 28rpx;
  font-weight: 700;
  background: transparent;
}

.act.solid {
  flex: 1.25;
}

.act.ghost {
  border-width: 2rpx;
  border-style: solid;
  background: transparent;
}

.act::after {
  border: none;
}

.page:not(.still) .act:active {
  transform: scale(0.96);
}

.intro {
  margin-top: 20rpx;
}

.summary {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  font-size: 28rpx;
  line-height: 1.6;
}

.summary.open {
  display: block;
  overflow: visible;
  -webkit-line-clamp: unset;
}

.fold {
  display: inline-block;
  margin-top: 12rpx;
  font-size: 26rpx;
  font-weight: 700;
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

.entry {
  margin-bottom: 20rpx;
}

.entry-meta,
.entry-text {
  display: block;
}

.entry-meta {
  font-size: 24rpx;
}

.entry-text {
  margin-top: 8rpx;
  font-size: 28rpx;
  line-height: 1.6;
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
.seal-overlay { position: fixed; inset: 0; z-index: 210; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.42); }
.seal-panel { width: 72%; max-width: 340px; padding: 48rpx 32rpx 20rpx; border-radius: 32rpx; text-align: center; }
.stamp { position: relative; display: inline-block; border: 5rpx double currentColor; border-radius: 12rpx; padding: 8rpx 24rpx; font-weight: 800; font-size: 40rpx; letter-spacing: 4rpx; transform: rotate(-6deg); pointer-events: none; }
.stamping { animation: seal-stamp 340ms ease-out; }
.seal-message { display: block; margin: 32rpx 0; font-size: 32rpx; }
.glint { position: absolute; left: -42rpx; top: 12rpx; font-size: 28rpx; animation: seal-shine 300ms 160ms ease-out both; }
.glint.right { left: auto; right: -42rpx; top: -12rpx; }
@keyframes seal-stamp { from { opacity: 0; transform: rotate(-12deg) scale(1.18); } 60% { opacity: 1; transform: rotate(-6deg) scale(.96); } to { transform: rotate(-6deg); } }
@keyframes seal-shine { from { opacity: 0; transform: scale(.5); } 40% { opacity: 1; } to { opacity: 0; transform: translateY(-24rpx); } }
</style>

<template>
  <view class="screen" :class="motionClass" :style="{ background: theme.pageBg }">
  <NavMenu title="游戏库" current="home" />
  <view class="page" :style="pageStyle">
    <view
      ref="platformSegEl"
      class="seg seg-wide"
      :style="{ background: theme.tabBg }"
      @pointerdown="onSegPointerDown('platform', $event)"
      @pointermove="onSegMove"
          @pointerup="onSegUp"
          @pointercancel="onSegCancel"
          @touchstart="onSegTouchStart('platform', $event)"
          @touchmove="onSegMove"
          @touchend="onSegUp"
          @touchcancel="onSegCancel"
    >
      <view class="seg-thumb" :class="{ grown: grownSeg === 'platform' }" :style="platformThumbStyle" />
      <view
        v-for="(item, index) in scopes"
        :key="item.value"
        class="seg-item"
        @click.stop="onItemClick('platform', index)"
      >
        <text class="seg-label" :style="scopeTextStyle(item.value)">{{ item.label }}</text>
      </view>
    </view>

    <text v-if="!ready && loadError" class="summary-line" :style="{ color: theme.accent }">{{ loadError }}</text>
    <text v-if="!ready && loadError" class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
    <text v-else-if="!ready" class="summary-line" :style="{ color: theme.muted }">正在读取游戏库</text>
    <template v-else>
      <text v-if="stale" class="stale" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
      <text v-if="stale" class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
    </template>
    <view class="memory-entry pr-press" :style="{ background: theme.cardBg }" @click="openMemory">
      <view class="memory-copy">
        <text class="memory-title" :style="{ color: theme.text }">封盘库</text>
        <text class="memory-sub" :style="{ color: theme.muted }">{{ memoryHint }}</text>
      </view>
      <text class="memory-arrow" :style="{ color: theme.muted }">›</text>
    </view>
    <input
      class="search"
      type="text"
      v-model="keyword"
      placeholder="搜索我的游戏"
      placeholder-class="search-placeholder"
      confirm-type="search"
      :style="{ color: theme.text, background: theme.cardBg }"
    />
    <view class="filters">
      <text
        v-for="item in filters"
        :key="item.value"
        class="filter"
        :style="filterStyle(item.value)"
        @click="selectFilter(item.value)"
      >{{ item.label }}</text>
    </view>

    <view class="block">
      <view class="block-head">
        <text class="block-title" :style="{ color: theme.text }">游戏列表<text v-if="ready" class="list-num" :style="{ color: theme.muted }">{{ listedGames.length }}</text></text>
        <view
          ref="viewSegEl"
          class="seg"
          :style="{ background: theme.tabBg }"
          @pointerdown="onSegPointerDown('view', $event)"
          @pointermove="onSegMove"
          @pointerup="onSegUp"
          @pointercancel="onSegCancel"
          @touchstart="onSegTouchStart('view', $event)"
          @touchmove="onSegMove"
          @touchend="onSegUp"
          @touchcancel="onSegCancel"
        >
          <view class="seg-thumb" :class="{ grown: grownSeg === 'view' }" :style="viewThumbStyle" />
          <view class="seg-item" @click.stop="onItemClick('view', 0)">
            <text class="seg-text" :style="segTextStyle('icons')">大图标</text>
          </view>
          <view class="seg-item" @click.stop="onItemClick('view', 1)">
            <text class="seg-text" :style="segTextStyle('list')">列表</text>
          </view>
        </view>
      </view>
      <view v-if="ready" class="library" :class="resultsMotion">
        <view v-if="listedGames.length && viewMode === 'icons'" class="icon-grid">
          <view v-for="game in listedGames" :key="game.id" class="icon-item pr-press">
            <view class="icon-cover-wrap">
              <image
                v-if="coverOf(game)"
                class="icon-cover"
                :src="coverOf(game)"
              @error="brokenCovers[game.id] = true"
                mode="aspectFill"
                @click="goGame(game.id)"
              />
              <view
                v-else
                class="icon-cover icon-fallback"
                :style="{ background: game.coverColor }"
                @click="goGame(game.id)"
              >
                <text class="icon-fallback-text">{{ game.title }}</text>
              </view>
            </view>
            <text class="icon-name icon-title" :style="{ color: theme.text }" @click="goGame(game.id)">
              {{ game.title }}
            </text>
            <text class="icon-stat" :style="{ color: theme.muted }" @click="goGame(game.id)">
              {{ shelfLabel(game) }}
            </text>
          </view>
        </view>
        <view v-else-if="listedGames.length" class="plain-list">
          <view
            v-for="game in listedGames"
            :key="game.id"
            class="plain-row"
            :style="{ background: theme.pageBg }"
          >
            <image
              v-if="coverOf(game)"
              class="plain-cover pr-press"
              :src="coverOf(game)"
              @error="brokenCovers[game.id] = true"
              mode="aspectFill"
              @click="goGame(game.id)"
            />
            <view
              v-else
              class="plain-cover plain-color"
              :style="{ background: game.coverColor }"
              @click="goGame(game.id)"
            >
              <text class="plain-fallback">{{ game.title.slice(0, 1) }}</text>
            </view>
            <!-- #ifndef H5 -->
            <view
              class="plain-fade"
              :style="{ background: `linear-gradient(to right, transparent 18%, ${theme.pageBg} 78%)` }"
            />
            <!-- #endif -->
            <view class="plain-mid" @click="goGame(game.id)">
              <text class="plain-name" :style="{ color: theme.text }">{{ game.title }}</text>
              <text class="plain-stat" :style="{ color: theme.muted }">{{ shelfLabel(game) }}</text>
            </view>
          </view>
        </view>
        <view v-else class="empty">
          <text class="empty-text" :style="{ color: theme.muted }">{{ listEmptyText }}</text>
          <text
            v-if="platformTotal === 0"
            class="empty-action"
            :style="{ color: theme.accent }"
            @click="goAdd"
          >
            入库
          </text>
        </view>
      </view>
    </view>
  </view>

    <BackTop :distance="distance" @top="toTop" />
    <view
      class="fab"
      :style="{ background: theme.accent, color: fabTextColor }"
      @click="goAdd"
      @touchstart="fabPressed = true"
      @touchend="fabPressed = false"
      @touchcancel="fabPressed = false"
      @mousedown="fabPressed = true"
      @mouseup="fabPressed = false"
      @mouseleave="fabPressed = false"
      :class="{ pressed: fabPressed && !quietMotion }"
    >
      <text class="fab-plus">+</text>
      <text class="fab-label">入库</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import BackTop from '../../components/BackTop.vue'
import { usePageOffset } from '../../composables/usePageOffset'
import { useLibrarySegments } from '../../composables/useLibrarySegments'
import { quietMotion, useCue } from '../../composables/useMotion'
const { cue: resultsMotion, play: animateResults } = useCue()
const { distance, toTop } = usePageOffset()
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import NavMenu from '../../components/NavMenu.vue'
import {
  gameCover,
  listMyGames,
  listMyGamesByPlatform,
  libraryError,
  libraryLoaded,
  reloadFromStorage,
} from '../../services/catalog'
import { appearanceTheme } from '../../services/appearance'
import { setLibraryPlatform } from '../../services/library-theme'
import { PLATFORM_SCOPE_OPTIONS } from '../../services/platform-scope'
import type { PlatformScope } from '../../services/platform-scope'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import type { Game } from '../../types/catalog'

const { motionClass } = useRootPageMotion('home')
const scopes = PLATFORM_SCOPE_OPTIONS
const scope = ref<PlatformScope>('all')
const owned = ref<Game[]>([])
const ready = ref(false)
const stale = ref(false)
const loadError = ref('')
let viewTicket = 0
const keyword = ref('')
const shelfFilter = ref<'all' | 'open' | 'sealed'>('all')
const filters = [
  { value: 'all' as const, label: '全部' },
  { value: 'open' as const, label: '未封盘' },
  { value: 'sealed' as const, label: '已封盘' },
]
const listedGames = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  return owned.value.filter((game) => {
    if (shelfFilter.value === 'sealed' && !game.onShelf) return false
    if (shelfFilter.value === 'open' && game.onShelf) return false
    if (word && ![game.title, game.originalTitle, ...(game.aliases || [])].some(name => name?.toLowerCase().includes(word))) return false
    return true
  })
})
const memoryHint = computed(() => {
  const archived = owned.value.filter((game) => game.onShelf).length
  return ready.value ? `${archived} 款` : ''
})
const platformTotal = computed(() => owned.value.length)
const fabPressed = ref(false)
const viewMode = ref<'icons' | 'list'>('list')

const theme = appearanceTheme
const pageStyle = computed(() => ({
  background: theme.value.pageBg,
}))

const fabTextColor = computed(() => theme.value.tabActiveText)

const listEmptyText = computed(() => {
  if (!owned.value.length) return scope.value === 'all' ? '游戏库还没有游戏' : '该平台暂无游戏'
  if (keyword.value.trim()) return '没有找到匹配的游戏'
  return '当前筛选下没有游戏'
})

const platformIndex = computed(() => scopes.findIndex((item) => item.value === scope.value))
const viewIndex = computed(() => (viewMode.value === 'icons' ? 0 : 1))

function shelfLabel(game: Game) {
  const state = game.onShelf ? '已封盘' : '未封盘'
  if (scope.value !== 'all') return state
  const name = scopes.find((item) => item.value === game.platform)?.label || ''
  return name ? `${name} · ${state}` : state
}

function gamesInScope() {
  if (scope.value === 'all') return listMyGames()
  return listMyGamesByPlatform(scope.value)
}

function filterStyle(value: 'all' | 'open' | 'sealed') {
  const on = shelfFilter.value === value
  return {
    color: on ? theme.value.tabActiveText : theme.value.muted,
    background: on ? theme.value.tabActiveBg : theme.value.cardBg,
  }
}

function openMemory() {
  uni.navigateTo({ url: `/pages/shelf/index?scope=${scope.value}` })
}

async function refresh() {
  const seq = ++viewTicket
  if (libraryLoaded()) {
    owned.value = gamesInScope()
    ready.value = true
  }
  const ok = await reloadFromStorage()
  if (seq !== viewTicket) return
  const current = gamesInScope()
  if (!ok) {
    if (!ready.value) {
      loadError.value = libraryError() || '游戏库暂时没有连上'
      return
    }
    stale.value = true
    owned.value = current
    return
  }
  ready.value = true
  stale.value = false
  loadError.value = ''
  owned.value = current
}

function selectFilter(value: typeof shelfFilter.value) {
  if (value === shelfFilter.value) return
  shelfFilter.value = value
  animateResults('pr-fade', 160)
}

function selectScope(item: PlatformScope) {
  if (scope.value === item) return
  animateResults(scopes.findIndex(entry => entry.value === item) > platformIndex.value ? 'pr-next' : 'pr-prev', 180)
  scope.value = item
  if (item !== 'all') setLibraryPlatform(item)
  if (ready.value) owned.value = gamesInScope()
  refresh()
}

onShow(() => {
  refresh()
})

const brokenCovers = ref<Record<string, boolean>>({})
function coverOf(game: Game) {
  return brokenCovers.value[game.id] ? '' : gameCover(game)
}

const {
  platformSegEl,
  viewSegEl,
  grownSeg,
  platformThumbStyle,
  viewThumbStyle,
  scopeTextStyle,
  segTextStyle,
  onSegPointerDown,
  onSegMove,
  onSegUp,
  onSegCancel,
  onSegTouchStart,
  onItemClick,
} = useLibrarySegments({
  scopes,
  platformIndex: () => platformIndex.value,
  viewIndex: () => viewIndex.value,
  onCommit(id, index) {
    if (id === 'platform') {
      selectScope(scopes[index].value)
      return
    }
    animateResults('pr-fade', 160)
    viewMode.value = index === 0 ? 'icons' : 'list'
  },
})

function goGame(id: string) {
  uni.navigateTo({ url: `/pages/game/detail?id=${id}` })
}

function goAdd() {
  uni.navigateTo({
    url: `/pages/catalog/index?scope=${scope.value}`,
  })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 32rpx 28rpx calc(180rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.summary-line { display: block; margin: 8rpx 0 20rpx; font-size: 30rpx; font-weight: 700; }
.stale { display: block; margin: 8rpx 0 8rpx; font-size: 24rpx; line-height: 1.4; }
.retry { display: block; margin: 0 0 12rpx; font-size: 28rpx; font-weight: 700; }
.memory-entry {
  margin-top: 20rpx;
  display: flex;
  align-items: center;
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
  border-radius: 20rpx;
}
.memory-copy { display: flex; align-items: center; justify-content: space-between; flex: 1; min-width: 0; }
.memory-title { display: block; font-size: 28rpx; font-weight: 700; }
.list-num { margin-left: 14rpx; font-size: 26rpx; font-weight: 500; }
.memory-sub { display: block; font-size: 24rpx; }
.memory-arrow { font-size: 36rpx; margin-left: 12rpx; }
.search {
  width: 100%;
  height: 72rpx;
  margin-bottom: 16rpx;
  padding: 0 20rpx;
  border-radius: 16rpx;
  font-size: 28rpx;
  box-sizing: border-box;
}
.filters { display: flex; gap: 12rpx; margin-bottom: 24rpx; }
.filter { padding: 10rpx 22rpx; border-radius: 999rpx; font-size: 24rpx; }

.hero {
  margin-bottom: 24rpx;
}

.hero-title {
  display: block;
  font-size: 44rpx;
  font-weight: 700;
  margin-bottom: 8rpx;
}

.hero-sub {
  font-size: 26rpx;
}

.platform-tabs,
.status-tabs {
  display: none;
}

.seg.seg-wide {
  width: 100%;
  margin-bottom: 16rpx;
}

.totals {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  margin: 8rpx 0 24rpx;
}

.totals-row {
  display: flex;
}

.total {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}

.total-num {
  font-size: 36rpx;
  font-weight: 700;
  line-height: 1.2;
}

.total-name {
  font-size: 22rpx;
}

.status-seg {
  margin-bottom: 28rpx;
}

.seg-label {
  font-size: 22rpx;
  white-space: nowrap;
}

.status-seg .status-pair {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  min-width: 0;
}

.status-pair-label {
  font-size: 20rpx;
}

.shelf-empty {
  display: block;
  padding: 28rpx 0 8rpx;
  font-size: 26rpx;
}

.block {
  margin-bottom: 12rpx;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
}

.block-title {
  font-size: 30rpx;
  font-weight: 700;
}

.seg {
  position: relative;
  width: 240rpx;
  height: 64rpx;
  padding: 4rpx;
  box-sizing: border-box;
  border-radius: 999rpx;
  display: flex;
  flex-shrink: 0;
  touch-action: pan-y;
}

.seg-thumb {
  position: absolute;
  border-radius: 999rpx;
  box-sizing: border-box;
}

/* #ifdef H5 */
.seg-thumb.grown {
  -webkit-backdrop-filter: blur(4rpx) saturate(1.5);
  backdrop-filter: blur(4rpx) saturate(1.5);
}
/* #endif */

.seg-item {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.seg-text {
  font-size: 22rpx;
}

.library {
  touch-action: pan-y;
}

.icon-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.icon-item {
  width: calc((100% - 32rpx) / 3);
}

.icon-cover,
.plain-cover {
  background: #1a1a1a;
}

.icon-cover {
  width: 100%;
  height: 220rpx;
  border-radius: 12rpx;
  display: block;
}

.icon-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8rpx;
  box-sizing: border-box;
}

.icon-fallback-text,
.plain-fallback {
  color: #fff;
  font-size: 22rpx;
  font-weight: 700;
  text-align: center;
}

.icon-meta,
.plain-mid {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 8rpx;
  min-width: 0;
}

.icon-name,
.plain-name {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-meta {
  flex-direction: column;
  align-items: flex-start;
  gap: 4rpx;
}

.icon-name {
  width: 100%;
  flex: none;
}

.show-btn {
  display: inline-block;
  margin-top: 8rpx;
  font-size: 22rpx;
  font-weight: 700;
}

.plain-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.plain-row {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 176rpx;
  padding: 16rpx 28rpx 16rpx 50%;
  box-sizing: border-box;
  border-radius: 24rpx;
  overflow: hidden;
}

.plain-cover {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: left center;
}

/* #ifdef H5 */
.plain-cover {
  -webkit-mask-image: linear-gradient(to right, #000 18%, transparent 78%);
  mask-image: linear-gradient(to right, #000 18%, transparent 78%);
}
/* #endif */

.plain-fade {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
}

.plain-color {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding-left: 28rpx;
  box-sizing: border-box;
}

.plain-color .plain-fallback {
  font-size: 40rpx;
}

.plain-mid {
  position: relative;
  z-index: 2;
  flex: 1;
  min-width: 0;
  margin-top: 0;
  align-items: center;
}

.plain-row .plain-name {
  width: 100%;
  flex: none;
  font-size: 26rpx;
  line-height: 1.3;
  font-weight: 700;
  white-space: normal;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.plain-row .plain-mid {
  flex-direction: column;
  align-items: flex-start;
  gap: 6rpx;
}

.plain-stat,
.icon-stat {
  width: 100%;
  font-size: 22rpx;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-cover-wrap {
  position: relative;
}

.icon-title {
  display: -webkit-box;
  margin-top: 8rpx;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.empty {
  padding: 80rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
}

.empty-text {
  font-size: 28rpx;
}

.empty-action {
  font-size: 28rpx;
  font-weight: 600;
}

.fab {
  position: fixed;
  right: 36rpx;
  bottom: calc(32rpx + env(safe-area-inset-bottom));
  z-index: 20;
  min-width: 120rpx;
  height: 88rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  box-shadow: 0 12rpx 28rpx rgba(0, 0, 0, 0.28);
  transition: transform 0.15s ease;
}

.fab.pressed {
  transform: scale(0.92);
}

.fab-plus {
  font-size: 40rpx;
  font-weight: 700;
  line-height: 1;
}

.fab-label {
  font-size: 26rpx;
  font-weight: 700;
}
</style>

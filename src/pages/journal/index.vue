<template>
  <view class="screen" :class="motionClass" :style="{ background: theme.pageBg, color: theme.text }">
    <NavMenu title="手账" current="journal" />
    <view class="page">
      <scroll-view class="list" scroll-y :scroll-top="listTop" :scroll-with-animation="listSmooth" :scroll-into-view="anchor" @scroll="onListScroll" @scrolltolower="more">
        <view class="sheet">
          <view class="hero">
            <view class="hero-copy">
              <text class="headline">我的游戏手账</text>
              <text class="sub" :style="{ color: theme.muted }">把每一次冒险，留在这里</text>
            </view>
          </view>
          <view class="stats" :style="{ background: theme.cardBg }">
        <view class="stat">
          <text class="num">{{ stats.entries }}</text>
          <text class="label" :style="{ color: theme.muted }">记录</text>
        </view>
        <view class="rule" :style="{ background: theme.muted }" />
        <view class="stat">
          <text class="num">{{ stats.games }}</text>
          <text class="label" :style="{ color: theme.muted }">游戏</text>
        </view>
        <view class="rule" :style="{ background: theme.muted }" />
        <view class="stat">
          <text class="num">{{ stats.featured }}</text>
          <text class="label" :style="{ color: theme.muted }">喜爱</text>
        </view>
      </view>
      <view class="filters">
        <view class="chip" :style="{ background: theme.tabBg, color: theme.text }" aria-label="筛选游戏" @click="sheet = 'game'">
          <text class="chip-text">{{ gameLabel }}</text>
          <text class="caret">▾</text>
        </view>
        <view class="chip" :style="{ background: theme.tabBg, color: theme.text }" aria-label="筛选月份" @click="sheet = 'month'">
          <text class="chip-text">{{ monthLabel }}</text>
          <text class="caret">▾</text>
        </view>
        <view class="chip" :style="{ background: theme.tabBg, color: theme.text }" aria-label="筛选类型" @click="sheet = 'kind'">
          <text class="chip-text">{{ kindLabel }}</text>
          <text class="caret">▾</text>
        </view>
      </view>
      <view class="switcher">
        <SlidePick :options="views" :value="view" v-bind="pickColors" @pick="setView" />
      </view>
      <view class="review" :style="{ background: theme.cardBg }" @click="openReview">
        <text class="cal">▦</text>
        <text class="review-title">全游戏月度回顾</text>
        <text class="review-month" :style="{ color: theme.muted }">{{ reviewMonthLabel }}</text>
        <text class="go" :style="{ color: theme.muted }">›</text>
      </view>
      <view class="list-body" :class="{ 'pr-fade': feedCue === 'filter' }">
          <text v-if="refreshing" class="note" :style="{ color: theme.muted }">正在更新</text>
          <text v-if="error" class="note" :style="{ color: theme.muted }">{{ error }}</text>
          <text v-else-if="loading && !items.length" class="note" :style="{ color: theme.muted }">正在读取手账</text>
          <view v-else-if="!items.length" class="note">
            <text :style="{ color: theme.muted }">{{ emptyText }}</text>
            <text v-if="filtered" class="link" :style="{ color: theme.accent }" @click="resetFilters">重置筛选</text>
            <text v-else-if="!games.length" class="link" :style="{ color: theme.accent }" @click="goAdd">去添加游戏</text>
          </view>
          <template v-for="row in rows" :key="row.item.id">
            <text v-if="row.showDate" class="day" :style="{ color: theme.muted }">{{ row.label }}</text>
            <JournalCard
              :dom-id="'entry-' + row.item.id"
              :item="row.item"
              :highlight="feedCue === 'new:' + row.item.id"
              :starred="feedCue === 'star:' + row.item.id"
              @open="openItem(row.item.id)"
              @menu="menu(row.item)"
              @preview="preview(row.item, $event)"
            />
          </template>
          <text v-if="loadingMore" class="note" :style="{ color: theme.muted }">正在加载</text>
        </view>
        </view>
      </scroll-view>
    </view>
    <BackTop :distance="scrolled" @top="backToTop" />
    <view
      class="fab"
      :style="{ background: theme.accent, color: theme.tabActiveText }"
      :class="{ pressed: fabPressed && !quietMotion }"
      @click="write()"
      @touchstart="fabPressed = true"
      @touchend="fabPressed = false"
      @touchcancel="fabPressed = false"
      @mousedown="fabPressed = true"
      @mouseup="fabPressed = false"
      @mouseleave="fabPressed = false"
    >
      <text class="fab-plus">+</text>
      <text class="fab-label">记一笔</text>
    </view>
    <view v-if="displayed" class="mask" :class="{ animated: !quietMotion, closing }" @click="sheet = ''">
      <view class="panel sheet" :style="{ background: theme.cardBg }" @click.stop>
        <template v-if="displayed === 'game'">
          <input v-model="gameQuery" class="search" placeholder="搜索游戏名称" :style="{ color: theme.text }" />
          <text class="choice" @click="pickGame('')">全部游戏</text>
          <text v-if="!games.length" class="choice" :style="{ color: theme.accent }" @click="goAdd">去添加游戏</text>
          <text v-for="game in visibleGames" :key="game.id" class="choice" @click="pickGame(game.id)">
            {{ game.title }} · {{ platformLabel(game.platform) }}
          </text>
        </template>
        <template v-else-if="displayed === 'month'">
          <text class="choice" @click="pickMonth('')">全部月份</text>
          <text v-for="item in months" :key="item.month" class="choice" @click="pickMonth(item.month)">
            {{ monthTitle(item.month) }} · {{ item.count }}
          </text>
          <text v-if="monthCursor" class="choice" :style="{ color: theme.accent }" @click="olderMonths">更早的月份</text>
        </template>
        <template v-else>
          <text class="choice" @click="pickKind('')">全部类型</text>
          <text v-for="item in kinds" :key="item.id" class="choice" @click="pickKind(item.id)">{{ item.label }}</text>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { quietMotion, usePanel, useCue } from '../../composables/useMotion'
import { scrollAreaToTop } from '../../composables/usePageOffset'
import { onBackPress, onLoad, onShow } from '@dcloudio/uni-app'
import BackTop from '../../components/BackTop.vue'
import JournalCard from '../../components/JournalCard.vue'
import NavMenu from '../../components/NavMenu.vue'
import SlidePick from '../../components/SlidePick.vue'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import { appearanceTheme } from '../../services/appearance'
import { isSealed, sealedJournalMessage } from '../../services/seal'
import {
  deleteJournal,
  journalStats,
  listJournals,
  listMyGames,
  patchJournal,
  platformLabel,
  reloadFromStorage,
} from '../../services/catalog'
import { JOURNAL_KINDS, journalDateLabel, monthTitle, shanghaiToday } from '../../services/journal-date'
import { journalState, openJournalMenu } from '../../services/journal-state'
import type { JournalKind, JournalRecord, JournalStats } from '../../types/catalog'

const theme = appearanceTheme
const { motionClass } = useRootPageMotion('journal')
const fabPressed = ref(false)
const pickColors = computed(() => ({ track: theme.value.tabBg, thumb: theme.value.tabActiveBg, active: theme.value.tabActiveText, muted: theme.value.muted, accent: theme.value.accent }))
const views = [{ value: 'timeline', label: '时间线' }, { value: 'loved', label: '喜爱' }]
const kinds = JOURNAL_KINDS
const stats = ref<JournalStats>({ entries: 0, games: 0, featured: 0, months: [], nextMonthCursor: null })
const months = ref<{ month: string; count: number }[]>([])
const monthCursor = ref<string | null>(null)
const items = ref<JournalRecord[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const refreshing = ref(false)
const loadingMore = ref(false)
const error = ref('')
const gameId = ref('')
const month = ref('')
const kind = ref<JournalKind | ''>('')
const featured = ref(false)
const view = computed(() => (featured.value ? 'loved' : 'timeline'))
const sheet = ref<'' | 'game' | 'month' | 'kind'>('')
const { displayed, closing } = usePanel(sheet)
const { cue: feedCue, play: pulseFeed } = useCue()
onBackPress(() => {
  if (!displayed.value) return false
  sheet.value = ''
  return true
})
const gameQuery = ref('')
const preset = ref('')
const booted = ref(false)
const anchor = ref('')
const scrolled = ref(0)
const listTop = ref(0)
const listSmooth = ref(false)
let holdScroll = false
function onListScroll(event: { detail?: { scrollTop?: number } }) {
  if (holdScroll) return
  scrolled.value = event.detail?.scrollTop || 0
}
async function backToTop() {
  const from = scrolled.value
  holdScroll = true
  scrolled.value = 0
  if (!scrollAreaToTop('.list')) {
    listSmooth.value = !quietMotion.value
    listTop.value = from || 1
    await nextTick()
    listTop.value = 0
  }
  setTimeout(() => {
    listSmooth.value = false
    holdScroll = false
  }, quietMotion.value ? 0 : 280)
}
let ticket = 0
let slowTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(slowTimer))

const games = computed(() => listMyGames())
const visibleGames = computed(() => {
  const query = gameQuery.value.trim().toLowerCase()
  return games.value.filter((game) => !query || game.title.toLowerCase().includes(query))
})
const gameLabel = computed(() => games.value.find((game) => game.id === gameId.value)?.title || '全部游戏')
const monthLabel = computed(() => (month.value ? monthTitle(month.value) : '全部月份'))
const kindLabel = computed(() => kinds.find((item) => item.id === kind.value)?.label || '全部类型')
const filtered = computed(() => !!(gameId.value || month.value || kind.value || featured.value))
const emptyText = computed(() => (filtered.value ? '当前筛选没有记录' : '你还没有写过手账'))
const reviewMonthLabel = computed(() => monthTitle(month.value || shanghaiToday().slice(0, 7)))
const rows = computed(() => {
  let last = ''
  return items.value.map((item) => {
    const showDate = item.entryDate !== last
    last = item.entryDate
    return { item, showDate, label: journalDateLabel(item.entryDate) }
  })
})

onLoad((query) => {
  preset.value = typeof query?.userGameId === 'string' ? query.userGameId : ''
})

onShow(() => {
  reloadFromStorage()
  if (!booted.value) {
    booted.value = true
    gameId.value = preset.value
    void load(true)
    return
  }
  if (!journalState.dirty) return
  const focus = journalState.focusId
  const created = journalState.createdId
  journalState.createdId = ''
  journalState.dirty = false
  journalState.focusId = ''
  void load(true).then(() => {
    if (!focus) return
    if (!items.value.some((item) => item.id === focus)) {
      uni.showToast({ title: '已保存，已不在当前筛选里', icon: 'none' })
      return
    }
    if (created === focus && !error.value) pulseFeed('new:' + focus)
    anchor.value = ''
    setTimeout(() => {
      anchor.value = `entry-${focus}`
    }, 30)
  })
})

async function loadStats() {
  const result = await journalStats()
  stats.value = result
  months.value = result.months
  monthCursor.value = result.nextMonthCursor
}

async function olderMonths() {
  if (!monthCursor.value) return
  const result = await journalStats(monthCursor.value)
  const seen = new Set(months.value.map((item) => item.month))
  months.value = [...months.value, ...result.months.filter((item) => !seen.has(item.month))]
  monthCursor.value = result.nextMonthCursor
}

async function load(reset: boolean, cue = '', refreshStats = true) {
  const mine = ++ticket
  clearTimeout(slowTimer)
  if (reset) {
    error.value = ''
    if (items.value.length) {
      slowTimer = setTimeout(() => {
        if (mine === ticket) refreshing.value = true
      }, 150)
    } else loading.value = true
  } else loadingMore.value = true
  const statsTask = reset && refreshStats ? loadStats().catch(() => undefined) : null
  try {
    const page = await listJournals({
      userGameId: gameId.value,
      month: month.value,
      kind: kind.value,
      featured: featured.value,
      cursor: reset ? '' : cursor.value || '',
    })
    if (statsTask) await statsTask
    if (mine !== ticket) return
    if (reset) items.value = page.items
    else {
      const seen = new Set(items.value.map((item) => item.id))
      items.value = [...items.value, ...page.items.filter((item) => !seen.has(item.id))]
    }
    cursor.value = page.nextCursor
    if (cue) pulseFeed(cue, 160)
    error.value = ''
  } catch (reason) {
    if (mine !== ticket) return
    const message = (reason as ApiFailure).message || '手账暂时没有连上'
    if (items.value.length) error.value = `没能刷新，下面还是上次打开的内容。${message}`
    else error.value = message
  } finally {
    if (mine === ticket) {
      clearTimeout(slowTimer)
      refreshing.value = false
      loading.value = false
      loadingMore.value = false
    }
  }
}

function more() {
  if (cursor.value && !loading.value && !loadingMore.value) void load(false)
}

function apply() {
  sheet.value = ''
  anchor.value = ''
  void load(true, 'filter', false)
}

function pickGame(id: string) {
  gameId.value = id
  apply()
}
function pickMonth(value: string) {
  month.value = value
  apply()
}
function pickKind(value: JournalKind | '') {
  kind.value = value
  apply()
}
function setView(value: string) {
  const next = value === 'loved'
  if (next === featured.value) return
  featured.value = next
  apply()
}
function resetFilters() {
  gameId.value = ''
  month.value = ''
  kind.value = ''
  featured.value = false
  apply()
}

function write() {
  const picked = games.value.find((game) => game.id === gameId.value)
  if (isSealed(picked)) {
    uni.showToast({ title: sealedJournalMessage, icon: 'none' })
    return
  }
  const query = gameId.value ? `?userGameId=${gameId.value}` : ''
  uni.navigateTo({ url: `/pages/journal/edit${query}` })
}
function openItem(id: string) {
  uni.navigateTo({ url: `/pages/journal/detail?id=${id}` })
}
function openReview() {
  uni.navigateTo({ url: `/pages/journal/review?month=${month.value || shanghaiToday().slice(0, 7)}` })
}
function goAdd() {
  uni.navigateTo({ url: '/pages/catalog/index' })
}
function preview(item: JournalRecord, index: number) {
  uni.previewImage({ urls: item.images.map((image) => mediaUrl(image.url)), current: index })
}

function menu(item: JournalRecord) {
  openJournalMenu(item.featured, {
    edit: () => uni.navigateTo({ url: `/pages/journal/edit?id=${item.id}` }),
    feature: () => void feature(item),
    remove: () => remove(item),
  })
}

async function feature(item: JournalRecord) {
  try {
    await patchJournal(item.id, { featured: !item.featured, version: item.version })
    journalState.dirty = true
    journalState.focusId = item.id
    await load(true, item.featured ? '' : 'star:' + item.id)
  } catch (reason) {
    uni.showToast({ title: (reason as ApiFailure).message || '没有保存', icon: 'none' })
  }
}

function remove(item: JournalRecord) {
  uni.showModal({
    title: '删除这条手账？',
    content: '游戏和排期不会删除',
    confirmColor: '#e60012',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteJournal(item.id, item.version)
        journalState.dirty = true
        await load(true)
      } catch (reason) {
        uni.showToast({ title: (reason as ApiFailure).message || '删除失败', icon: 'none' })
      }
    },
  })
}
</script>

<style scoped>
@import '../../components/panel-motion.css';
.screen {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.sheet { box-sizing: border-box; width: 100%; padding: 12rpx 28rpx 0; }
.hero, .filters, .stats, .review, .chip { display: flex; align-items: center; }
.hero { gap: 16rpx; }
.hero-copy { flex: 1; min-width: 0; }
.headline { display: block; font-size: 40rpx; font-weight: 700; }
.sub, .note { display: block; font-size: 24rpx; }
.stats { margin-top: 16rpx; border-radius: 20rpx; padding: 20rpx 8rpx; }
.stat { flex: 1; min-width: 0; text-align: center; }
.num, .label { display: block; }
.num { font-size: 40rpx; font-weight: 700; }
.label { font-size: 22rpx; margin-top: 4rpx; }
.rule { width: 2rpx; height: 48rpx; opacity: 0.35; }
.filters { gap: 12rpx; margin-top: 16rpx; }
.chip { flex: 1; min-width: 0; justify-content: center; gap: 6rpx; min-height: 64rpx; padding: 0 12rpx; border-radius: 999rpx; font-size: 24rpx; }
.chip-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.switcher { margin-top: 16rpx; }
.review { margin-top: 16rpx; border-radius: 20rpx; padding: 20rpx; gap: 12rpx; }
.review-title { flex: 1; font-size: 28rpx; font-weight: 700; }
.review-month, .go, .cal { font-size: 24rpx; }
.list { flex: 1; height: 0; min-height: 0; overflow: hidden; }
.list-body { padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }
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
.fab.pressed { transform: scale(0.92); }
.fab-plus { font-size: 40rpx; font-weight: 700; line-height: 1; }
.fab-label { font-size: 26rpx; font-weight: 700; }
.day { display: block; margin: 16rpx 0 8rpx; font-size: 24rpx; }
.link { display: inline-block; margin-left: 16rpx; font-weight: 700; }
.mask { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 30; display: flex; align-items: flex-end; }
.panel { width: 100%; max-height: 70vh; overflow: auto; border-radius: 24rpx 24rpx 0 0; padding: 20rpx 8rpx calc(20rpx + env(safe-area-inset-bottom)); }
.search, .choice { display: block; padding: 20rpx 24rpx; font-size: 28rpx; }
.search { margin: 8rpx 16rpx; border-radius: 12rpx; background: rgba(127,127,127,0.12); }
</style>

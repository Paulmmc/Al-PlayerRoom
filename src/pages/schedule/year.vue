<template>
  <view class="page" :style="screenStyle">
    <view class="bar" :style="{ paddingTop: statusBar + 'px', background: theme.navBg, color: navColor }">
      <text class="side" @click="leave">返回</text>
      <text class="title">全年</text>
      <text class="side"></text>
    </view>
    <scroll-view class="body" scroll-y :scroll-top="listTop" :scroll-with-animation="listSmooth" @scroll="onListScroll">
      <view class="year-nav">
        <text class="arrow" @click="shiftYear(-1)">‹</text>
        <text class="year">{{ year }}</text>
        <text class="arrow" @click="shiftYear(1)">›</text>
        <text class="today" @click="goToday">今天</text>
      </view>
      <text v-if="phase === 'loading'" class="summary">正在读取</text>
      <view v-else-if="phase === 'failed'" class="status">
        <text class="summary">今年的安排暂时没有读到</text>
        <text class="back" @click="load">重试</text>
      </view>
      <template v-else>
      <text v-if="phase === 'stale'" class="summary">这次没有读到最新安排，下面仍是上次的内容</text>
      <text class="summary">安排 {{ shelf.arrangedDays }} 天 · 已游玩 {{ shelf.played }} 条 · 未游玩 {{ shelf.open }} 条</text>
      <SlidePick :options="filters" :value="filter" v-bind="pickColors" @pick="setFilter" />
      <view v-for="(row, rowIndex) in rows" :key="rowIndex" class="rank">
        <view class="books">
          <view
            v-for="book in row"
            :key="book.month"
            class="book"
            @click="selectedMonth = book.month"
          >
            <view class="spine" :class="{ on: book.month === selectedMonth }">
              <text v-if="bookmarked(book.month)" class="ribbon">今天</text>
              <text v-if="!book.games.length" class="blank">空</text>
              <template v-else>
                <view
                  v-for="block in book.blocks"
                  :key="block.id"
                  class="block"
                  :style="{ flexGrow: block.count, background: block.coverColor }"
                >
                  <image
                    v-if="block.coverImage && !failed[block.id + book.month]"
                    class="cover"
                    :src="block.coverImage"
                    mode="aspectFill"
                    @error="failed[block.id + book.month] = true"
                  />
                </view>
                <text v-if="book.extra" class="extra">+{{ book.extra }}</text>
              </template>
            </view>
            <text class="month" :class="{ on: book.month === selectedMonth }">{{ book.month + 1 }}月</text>
          </view>
        </view>
        <view class="plank" />
      </view>
      <view class="month-panel">
        <text class="month-title">{{ selectedMonth + 1 }}月</text>
        <text v-if="!current.games.length" class="quiet">这个月没有安排</text>
        <text v-for="game in current.games" :key="game.id" class="game-line">
          {{ game.title }} · {{ platformLabel(game.platform) }} · 已游玩 {{ game.played }} 条 · 未游玩 {{ game.open }} 条
        </text>
        <text class="back" @click="backToWeek">回到按周</text>
      </view>
      </template>
    </scroll-view>
    <BackTop :distance="scrolled" @top="backToTop" />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import BackTop from '../../components/BackTop.vue'
import SlidePick from '../../components/SlidePick.vue'
import { quietMotion } from '../../composables/useMotion'
import { scrollAreaToTop } from '../../composables/usePageOffset'
import { appearanceTheme } from '../../services/appearance'
import { libraryLoaded, listMyGames, localMidnight, platformLabel, reloadFromStorage } from '../../services/catalog'
import { buildYearShelf, weekLanding, type YearFilter } from '../../services/play-summary'
import { requestWeekDay } from '../../services/schedule-intent'
import type { Game } from '../../types/catalog'

const theme = appearanceTheme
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
  if (!scrollAreaToTop('.page .body')) {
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
const navColor = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))
const screenStyle = computed(() => {
  const look = theme.value
  return {
    background: look.pageBg,
    color: look.text,
    '--page': look.pageBg,
    '--card': look.cardBg,
    '--text': look.text,
    '--muted': look.muted,
    '--accent': look.accent,
    '--on-accent': look.tabActiveText,
    '--track': look.tabBg,
    '--nest': look.nestBg,
  }
})
const pickColors = computed(() => ({
  track: theme.value.tabBg,
  thumb: theme.value.tabActiveBg,
  active: theme.value.tabActiveText,
  muted: theme.value.muted,
  accent: theme.value.accent,
}))
const filters = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '未游玩' },
  { value: 'played', label: '已游玩' },
]
const statusBar = ref(0)
try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

const now = localMidnight()
const today = ref(now)
const year = ref(new Date(now).getFullYear())
const selectedMonth = ref(new Date(now).getMonth())
const filter = ref<YearFilter>('all')
const library = ref<Game[]>([])
const phase = ref<'loading' | 'ready' | 'failed' | 'stale'>('loading')
const failed = reactive<Record<string, boolean>>({})

const shelf = computed(() => buildYearShelf(library.value, year.value, filter.value))
const rows = computed(() => [shelf.value.months.slice(0, 6), shelf.value.months.slice(6)])
const current = computed(() => shelf.value.months[selectedMonth.value])

function bookmarked(month: number) {
  const date = new Date(today.value)
  return year.value === date.getFullYear() && month === date.getMonth()
}

function setFilter(value: string) {
  if (value === 'all' || value === 'open' || value === 'played') filter.value = value
}

function shiftYear(offset: number) {
  year.value += offset
}

function goToday() {
  today.value = localMidnight()
  const date = new Date(today.value)
  year.value = date.getFullYear()
  selectedMonth.value = date.getMonth()
}

function leave() {
  uni.navigateBack()
}

function backToWeek() {
  const day = weekLanding(year.value, selectedMonth.value, today.value, current.value.days)
  requestWeekDay(day)
  uni.navigateBack()
}

async function load() {
  today.value = localMidnight()
  if (libraryLoaded()) {
    library.value = listMyGames()
    phase.value = 'ready'
  }
  const had = library.value.length > 0 || phase.value === 'ready' || phase.value === 'stale'
  if (!had) phase.value = 'loading'
  const ok = await reloadFromStorage()
  library.value = listMyGames()
  if (ok) phase.value = 'ready'
  else if (had) phase.value = 'stale'
  else phase.value = 'failed'
}

onShow(() => {
  load()
})
</script>

<style scoped>
.page { height: 100vh; height: 100dvh; display: flex; flex-direction: column; overflow: hidden; }
.bar { display: flex; align-items: center; height: 44px; box-sizing: content-box; flex-shrink: 0; }
.side { width: 120rpx; padding-left: 24rpx; font-size: 28rpx; }
.title { flex: 1; text-align: center; font-size: 32rpx; font-weight: 700; }
.body { flex: 1; height: 0; padding: 12rpx 28rpx 48rpx; box-sizing: border-box; }
.year-nav { display: flex; align-items: center; gap: 8rpx; }
.year { flex: 1; text-align: center; font-size: 40rpx; font-weight: 700; }
.arrow { font-size: 48rpx; padding: 0 12rpx; line-height: 1; }
.today { border: 1px solid var(--accent); color: var(--accent); border-radius: 16rpx; padding: 6rpx 20rpx; font-size: 26rpx; }
.summary { display: block; margin: 16rpx 0 20rpx; font-size: 28rpx; }
.rank { margin-top: 28rpx; }
.books { display: flex; gap: 8rpx; align-items: flex-end; }
.book { flex: 1; min-width: 0; }
.spine {
  position: relative;
  height: 240rpx;
  border-radius: 8rpx 8rpx 2rpx 2rpx;
  background: var(--nest);
  overflow: hidden;
  display: flex;
  flex-direction: column-reverse;
}
.spine.on { outline: 3px solid var(--accent); outline-offset: -3px; }
.ribbon {
  position: absolute;
  z-index: 2;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  background: var(--accent);
  color: var(--on-accent);
  font-size: 18rpx;
  line-height: 1.2;
  padding: 4rpx 6rpx 8rpx;
  border-radius: 0 0 6rpx 6rpx;
}
.blank {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 24rpx;
}
.block { position: relative; min-height: 12rpx; overflow: hidden; }
.cover { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.extra {
  flex: none;
  height: 36rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--card);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 700;
}
.month { display: block; margin-top: 8rpx; text-align: center; font-size: 20rpx; color: var(--muted); }
.month.on { color: var(--text); font-weight: 700; }
.plank {
  height: 18rpx;
  margin-top: 10rpx;
  border-radius: 4rpx;
  background: var(--card);
  box-shadow: 0 8rpx 0 var(--track);
}
.month-panel { margin-top: 36rpx; padding-bottom: 24rpx; }
.month-title { display: block; font-size: 32rpx; font-weight: 700; margin-bottom: 16rpx; }
.quiet, .game-line { display: block; font-size: 28rpx; line-height: 1.6; }
.quiet { color: var(--muted); }
.back { display: block; margin-top: 28rpx; color: var(--accent); font-size: 30rpx; font-weight: 700; }
</style>

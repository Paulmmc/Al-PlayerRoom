<template>
  <view class="screen" :style="{ background: theme.pageBg }">
    <NavMenu title="首页" current="dashboard" />
    <view class="page" :class="motionClass">
      <view class="hello">
        <view class="avatar" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ player.initial }}</view>
        <view class="hello-copy">
          <text class="name" :style="{ color: theme.text }">{{ greeting }}，{{ player.name }}</text>
          <text class="sub" :style="{ color: theme.muted }">{{ subLine }}</text>
        </view>
      </view>

      <view class="group" :style="{ background: theme.cardBg }">
        <view class="section-head">
          <text class="section-title" :style="{ color: theme.text }">翻到这些冒险</text>
          <view
            v-if="canReshuffle"
            class="swap"
            :class="{ pressed: swapPressed, busy: journalBusy }"
            :style="{ color: theme.accent }"
            @click="reshuffle"
            @touchstart="swapPressed = true"
            @touchend="swapPressed = false"
          >
            <text class="swap-icon">↻</text>
            <text>换几段</text>
          </view>
        </view>
        <text v-if="adventureStale" class="note" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
        <text v-if="adventureNote" class="note" :style="{ color: theme.muted }">{{ adventureNote }}</text>
        <text v-if="adventureStatus === 'loading' && !picks.length" class="note" :style="{ color: theme.muted }">正在翻看冒险</text>
        <view v-else-if="adventureStatus === 'failed' && !picks.length" class="note-row">
          <text class="note" :style="{ color: theme.accent }">冒险暂时没有读到</text>
          <text class="retry" :style="{ color: theme.accent }" @click="loadJournals()">重试</text>
        </view>
        <template v-else-if="picks.length">
          <view class="hero" @click="openMoment(picks[0])">
            <view class="thumb">
              <image
                v-if="shotVisible(picks[0])"
                class="thumb-img"
                :src="mediaUrl(picks[0].imageUrl)"
                mode="aspectFill"
                @error="markBroken(picks[0].key)"
              />
              <image v-else-if="coverOf(picks[0].gameId)" class="thumb-img" :src="coverOf(picks[0].gameId)" mode="aspectFill" />
              <view v-else class="thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(picks[0].gameId).slice(0, 1) }}</view>
              <text v-if="showsCover(picks[0])" class="cover-flag">封面</text>
            </view>
            <view class="card-copy">
              <text class="tag" :class="{ goal: picks[0].kind === 'goal' }" :style="tagStyle(picks[0])">{{ sourceLabel(picks[0]) }}</text>
              <text class="game" :style="{ color: theme.text }">{{ gameTitle(picks[0].gameId) }}</text>
              <text class="meta" :style="{ color: theme.muted }">{{ platformOf(picks[0].gameId) }}<text v-if="picks[0].entryDate"> · {{ dateLabel(picks[0].entryDate) }}</text></text>
              <text v-if="picks[0].text" class="excerpt" :style="{ color: theme.text }">{{ picks[0].text }}</text>
              <text v-else-if="broken[picks[0].key] && !coverOf(picks[0].gameId)" class="excerpt" :style="{ color: theme.muted }">这张图片没有显示出来</text>
            </view>
          </view>
          <view v-if="rest.length" class="side-row" :class="{ single: rest.length === 1 }">
            <view v-for="item in rest" :key="item.key" class="side" @click="openMoment(item)">
              <view class="side-thumb">
                <image
                  v-if="shotVisible(item)"
                  class="thumb-img"
                  :src="mediaUrl(item.imageUrl)"
                  mode="aspectFill"
                  @error="markBroken(item.key)"
                />
                <image v-else-if="coverOf(item.gameId)" class="thumb-img" :src="coverOf(item.gameId)" mode="aspectFill" />
                <view v-else class="thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(item.gameId).slice(0, 1) }}</view>
                <text v-if="showsCover(item)" class="cover-flag">封面</text>
              </view>
              <view class="card-copy">
                <text class="tag" :class="{ goal: item.kind === 'goal' }" :style="tagStyle(item)">{{ sourceLabel(item) }}</text>
                <text class="game" :style="{ color: theme.text }">{{ gameTitle(item.gameId) }}</text>
                <text v-if="item.text" class="excerpt" :style="{ color: theme.text }">{{ item.text }}</text>
              </view>
            </view>
          </view>
        </template>
        <view v-else class="quiet">
          <text class="note" :style="{ color: theme.muted }">留下手账或完成目标后，这里会翻到你的冒险</text>
        </view>
      </view>

      <view class="group" :style="{ background: theme.cardBg }">
        <view class="section-head">
          <text class="section-title" :style="{ color: theme.text }">今日游玩</text>
          <text class="meta" :style="{ color: theme.muted }">{{ todayLabel }}</text>
        </view>
        <text v-if="todayStale" class="note" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
        <text v-if="todayStatus === 'loading'" class="note" :style="{ color: theme.muted }">正在读取今天的安排</text>
        <view v-else-if="todayStatus === 'failed'" class="note-row">
          <text class="note" :style="{ color: theme.accent }">今天的安排暂时没有读到</text>
          <text class="retry" :style="{ color: theme.accent }" @click="loadLibrary()">重试</text>
        </view>
        <template v-else-if="emptyLibrary">
          <text class="empty-title" :style="{ color: theme.text }">游戏库还没有游戏</text>
          <text class="note" :style="{ color: theme.muted }">先入库一款，再安排今天的冒险。</text>
          <view class="primary" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="goAdd">去入库</view>
        </template>
        <template v-else-if="!todayRows.length">
          <text class="empty-title" :style="{ color: theme.text }">今天还没有排期</text>
          <text class="note" :style="{ color: theme.muted }">随心玩一会儿，也可以安排一段冒险。</text>
          <view class="primary" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="planToday">安排游玩</view>
          <text class="secondary" :style="{ color: theme.muted }" @click="writeJournal">记手账</text>
          <text class="quiet-link" :style="{ color: theme.muted }" @click="goLibrary">去游戏库</text>
        </template>
        <template v-else>
          <text v-if="allDone" class="empty-title" :style="{ color: theme.text }">今天的安排已完成</text>
          <text v-else class="summary" :style="{ color: theme.muted }">{{ todayRows.length }} 项安排 · {{ openGoals }} 个目标待完成</text>
          <view class="plan-list">
            <view v-for="row in visibleRows" :key="row.planId" class="plan-row" @click="openToday">
              <image v-if="coverOf(row.gameId)" class="plan-cover" :src="coverOf(row.gameId)" mode="aspectFill" />
              <view v-else class="plan-cover thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(row.gameId).slice(0, 1) }}</view>
              <view class="plan-copy">
                <text class="game" :style="{ color: theme.text }">{{ gameTitle(row.gameId) }}</text>
                <text class="plat" :style="{ color: theme.muted, background: theme.pageBg }">平台：{{ platformOf(row.gameId) }}</text>
                <text v-if="row.played" class="meta" :style="{ color: theme.muted }">已游玩</text>
              </view>
              <view class="tasks">
                <text v-if="row.noTasks" class="task" :style="{ color: theme.muted }">这次还没有设置目标</text>
                <text v-for="(task, index) in row.undone" :key="`${row.planId}-${index}`" class="task" :style="{ color: theme.text }">○ {{ task }}</text>
                <text v-if="row.extraUndone" class="task" :style="{ color: theme.muted }">还有 {{ row.extraUndone }} 个目标</text>
              </view>
            </view>
          </view>
          <view class="primary" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="openToday">查看今日排期</view>
          <text class="secondary" :style="{ color: theme.muted }" @click="writeJournal">记手账</text>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { onHide, onPageScroll, onShow, onUnload } from '@dcloudio/uni-app'
import NavMenu from '../../components/NavMenu.vue'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import { appearanceTheme } from '../../services/appearance'
import {
  gameCover,
  getJournal,
  getMe,
  listJournals,
  listMyGames,
  platformLabel,
  reloadFromStorage,
} from '../../services/catalog'
import {
  adventureSession,
  canSwapAdventures,
  collectMoments,
  fillAdventureHoles,
  pickAdventures,
  reconcileAdventures,
  rememberAdventureScroll,
  saveAdventureSession,
  shanghaiDayKey,
  todayAllDone,
  todayOpenGoals,
  todayPlanPreviews,
} from '../../services/dashboard-feed'
import type { AdventureMoment } from '../../services/dashboard-feed'
import { journalDateLabel, msUntilShanghaiChange, shanghaiGreeting, shanghaiToday, shanghaiWeekday } from '../../services/journal-date'
import { goRootPage } from '../../services/root-transition'
import { requestCreateOnDay, requestWeekDay } from '../../services/schedule-intent'
import type { Game, JournalRecord } from '../../types/catalog'

const { motionClass } = useRootPageMotion()
const theme = appearanceTheme
const player = getMe()
const games = ref<Game[]>([])
const picks = ref<AdventureMoment[]>([...(adventureSession()?.picks || [])])
const pool = ref<AdventureMoment[]>([])
const broken = ref<Record<string, boolean>>({})
const adventureStatus = ref<'loading' | 'ok' | 'failed'>(picks.value.length ? 'ok' : 'loading')
const adventureStale = ref(false)
const adventureNote = ref('')
const journalBusy = ref(false)
const swapPressed = ref(false)
const todayStatus = ref<'loading' | 'ok' | 'failed'>('loading')
const todayStale = ref(false)
const clock = ref(Date.now())
const todayAt = ref(shanghaiDayKey(clock.value))
const libraryKnown = ref(false)
let librarySeq = 0
let journalSeq = 0
let pageAlive = false
let midnightTimer: ReturnType<typeof setTimeout> | null = null
let pendingScroll = 0
let scrolledByUser = false
let restoring = false

const todayRows = computed(() => todayPlanPreviews(games.value, todayAt.value))
const visibleRows = computed(() => todayRows.value.slice(0, 3))
const openGoals = computed(() => todayOpenGoals(todayRows.value))
const allDone = computed(() => todayAllDone(todayRows.value))
const emptyLibrary = computed(() => todayStatus.value === 'ok' && !todayStale.value && games.value.length === 0)
const greeting = computed(() => shanghaiGreeting(clock.value))
const todayLabel = computed(() => `${journalDateLabel(shanghaiToday(clock.value))} · ${shanghaiWeekday(clock.value)}`)
const subLine = computed(() => {
  const count = todayStatus.value === 'ok' && todayRows.value.length ? `今天有 ${todayRows.value.length} 项安排` : ''
  return [player.bio, count].filter(Boolean).join(' · ')
})
const rest = computed(() => picks.value.slice(1))
const canReshuffle = computed(() => canSwapAdventures(pool.value, picks.value))
const ownershipKnown = computed(() => todayStatus.value === 'ok' && !todayStale.value)

function gameOf(id: string) {
  return games.value.find((game) => game.id === id)
}

function gameTitle(id: string) {
  return gameOf(id)?.title || '这款游戏'
}

function platformOf(id: string) {
  const game = gameOf(id)
  return game ? platformLabel(game.platform) : ''
}

function coverOf(id: string) {
  const game = gameOf(id)
  return game ? gameCover(game) : ''
}

function dateLabel(entryDate: string) {
  return journalDateLabel(entryDate)
}

function sourceLabel(item: AdventureMoment) {
  if (item.kind === 'goal') return '✓ 已达成目标'
  return item.snippet ? '手账片段' : '手账'
}

function tagStyle(item: AdventureMoment) {
  if (item.kind === 'goal') return { color: theme.value.accent, background: theme.value.pageBg }
  return { color: theme.value.muted, background: theme.value.pageBg }
}

function shotVisible(item: AdventureMoment) {
  return !!item.imageUrl && !item.imageUnavailable && !broken.value[item.key]
}

function showsCover(item: AdventureMoment) {
  return !shotVisible(item) && !!coverOf(item.gameId)
}

function markBroken(key: string) {
  broken.value = { ...broken.value, [key]: true }
}

function persist(next: AdventureMoment[], recentGameIds?: string[]) {
  const current = adventureSession()
  saveAdventureSession({
    picks: next,
    recentGameIds: recentGameIds || current?.recentGameIds || [],
    scrollTop: current?.scrollTop || 0,
  })
}

function isNotFound(error: unknown) {
  return (error as ApiFailure)?.code === 'not_found'
}

function goalStillThere(item: AdventureMoment, owned: Game[]) {
  const game = owned.find((entry) => entry.id === item.gameId)
  if (!game) return false
  return (game.plans || []).some((plan) => plan.id === item.planId && (plan.tasks || []).some((task) => task.id === item.taskId && task.done))
}

function mergeFreshGoals() {
  if (!ownershipKnown.value) return
  if (!games.value.length) {
    picks.value = []
    pool.value = []
    persist([])
    if (!journalBusy.value) adventureStatus.value = 'ok'
    return
  }
  const journals = pool.value.filter((item) => item.kind === 'journal')
  const goals = collectMoments(games.value, []).filter((item) => item.kind === 'goal')
  pool.value = [...journals, ...goals]
  if (journalBusy.value) return
  const before = picks.value.length
  const ownedIds = new Set(games.value.map((game) => game.id))
  let next = picks.value.filter((item) => ownedIds.has(item.gameId) && (item.kind !== 'goal' || goalStillThere(item, games.value)))
  if (!next.length && pool.value.length) {
    next = pickAdventures({ moments: pool.value, recentGameIds: adventureSession()?.recentGameIds || [] })
  } else if (next.length < before) {
    next = fillAdventureHoles(next, pool.value)
  }
  picks.value = next
  persist(next)
  if (next.length) adventureStatus.value = 'ok'
}

function maybeRestore() {
  if (!pageAlive || pendingScroll <= 0 || scrolledByUser || restoring) return
  restoring = true
  const top = pendingScroll
  nextTick(() => {
    setTimeout(() => {
      if (!pageAlive || scrolledByUser) {
        restoring = false
        pendingScroll = 0
        return
      }
      uni.pageScrollTo({ scrollTop: top, duration: 0 })
      pendingScroll = 0
      setTimeout(() => {
        restoring = false
      }, 80)
    }, 40)
  })
}

function touchClock() {
  clock.value = Date.now()
  todayAt.value = shanghaiDayKey(clock.value)
}

function armClock() {
  if (midnightTimer) clearTimeout(midnightTimer)
  midnightTimer = setTimeout(() => {
    if (!pageAlive) return
    touchClock()
    armClock()
  }, msUntilShanghaiChange())
}

async function loadLibrary() {
  const seq = ++librarySeq
  if (todayStatus.value !== 'ok') todayStatus.value = 'loading'
  const ok = await reloadFromStorage()
  if (!pageAlive || seq !== librarySeq) return
  touchClock()
  if (ok) {
    games.value = listMyGames()
    libraryKnown.value = true
    todayStatus.value = 'ok'
    todayStale.value = false
    mergeFreshGoals()
  } else {
    const cached = listMyGames()
    if (libraryKnown.value || cached.length) {
      games.value = cached
      libraryKnown.value = true
      todayStatus.value = 'ok'
      todayStale.value = true
    } else {
      games.value = []
      todayStatus.value = 'failed'
    }
  }
  maybeRestore()
}

async function loadJournals() {
  const seq = ++journalSeq
  journalBusy.value = true
  if (!picks.value.length) adventureStatus.value = 'loading'
  const [recentResult, featuredResult] = await Promise.allSettled([
    listJournals({}),
    listJournals({ featured: true }),
  ])
  if (!pageAlive || seq !== journalSeq) return
  journalBusy.value = false
  const recentOk = recentResult.status === 'fulfilled'
  const featuredOk = featuredResult.status === 'fulfilled'
  if (!recentOk && !featuredOk) {
    const hasGoals = picks.value.some((item) => item.kind === 'goal')
    adventureNote.value = picks.value.length ? '手账暂未读取' : ''
    adventureStale.value = picks.value.length > 0
    adventureStatus.value = picks.value.length || hasGoals ? 'ok' : 'failed'
    maybeRestore()
    return
  }
  const journals: JournalRecord[] = [
    ...(recentOk ? recentResult.value.items : []),
    ...(featuredOk ? featuredResult.value.items : []),
  ]
  const known = ownershipKnown.value
  const moments = collectMoments(known ? games.value : [], journals, { requireOwnership: known })
  const goalCards = known ? [] : picks.value.filter((item) => item.kind === 'goal')
  const visiblePool = known ? moments : [...moments, ...goalCards]
  pool.value = visiblePool
  const notes = []
  if (recentOk !== featuredOk) notes.push('有一部分手账暂未读取')
  if (!known && goalCards.length) notes.push('个人库暂未刷新')
  adventureNote.value = notes.join('，')

  let next = picks.value
  const previousIds = next.map((item) => item.gameId)
  if (!next.length) {
    next = pickAdventures({ moments: visiblePool, recentGameIds: adventureSession()?.recentGameIds || [] })
    persist(next)
  } else {
    const reconciled = reconcileAdventures(next, visiblePool, known ? games.value : [], { ownershipKnown: known })
    const found = new Map(reconciled.kept.map((item) => [item.key, item]))
    let lookupStale = false
    for (const id of reconciled.missingJournalIds) {
      try {
        const journal = await getJournal(id)
        if (!pageAlive || seq !== journalSeq) return
        const single = collectMoments(known ? games.value : [], [journal], { requireOwnership: known })[0]
        if (single) found.set(single.key, single)
      } catch (error) {
        if (!pageAlive || seq !== journalSeq) return
        const old = next.find((item) => item.journalId === id)
        if (!isNotFound(error) && old) {
          lookupStale = true
          found.set(old.key, old)
        }
      }
    }
    const kept = next.map((item) => found.get(item.key)).filter((item): item is AdventureMoment => !!item)
    const dropped = kept.length < next.length
    next = dropped && !lookupStale ? fillAdventureHoles(kept, visiblePool) : kept
    persist(next)
    if (lookupStale) adventureStale.value = true
  }
  if (!pageAlive || seq !== journalSeq) return
  picks.value = next
  if (!adventureStale.value) adventureStale.value = !known && picks.value.some((item) => item.kind === 'goal')
  adventureStatus.value = 'ok'
  maybeRestore()
}

function reshuffle() {
  if (journalBusy.value || !canSwapAdventures(pool.value, picks.value)) return
  const previousIds = picks.value.map((item) => item.gameId)
  const recentIds = adventureSession()?.recentGameIds || []
  const next = pickAdventures({
    moments: pool.value,
    previousGameIds: previousIds,
    recentGameIds: recentIds,
  })
  if (!next.length) return
  const remembered = [...previousIds, ...recentIds].filter((id, index, list) => id && list.indexOf(id) === index).slice(0, 12)
  picks.value = next
  persist(next, remembered)
  swapPressed.value = false
}

function openMoment(item: AdventureMoment) {
  if (item.kind === 'journal' && item.journalId) {
    uni.navigateTo({ url: `/pages/journal/detail?id=${item.journalId}` })
    return
  }
  const game = gameOf(item.gameId)
  if (!game) return
  const url = game.onShelf ? `/pages/game/memory?id=${game.id}` : `/pages/game/detail?id=${game.id}`
  uni.navigateTo({ url })
}

function openToday() {
  requestWeekDay(todayAt.value)
  goRootPage('dashboard', 'schedule', '/pages/schedule/index')
}

function planToday() {
  requestCreateOnDay(todayAt.value)
  goRootPage('dashboard', 'schedule', '/pages/schedule/index')
}

function writeJournal() {
  uni.navigateTo({ url: '/pages/journal/edit' })
}

function goLibrary() {
  goRootPage('dashboard', 'home', '/pages/home/index')
}

function goAdd() {
  uni.navigateTo({ url: '/pages/catalog/index?scope=all' })
}

onPageScroll((event) => {
  const top = event.scrollTop || 0
  if (restoring) return
  if (pendingScroll > 0) {
    scrolledByUser = true
    pendingScroll = 0
  }
  rememberAdventureScroll(top)
})

onShow(() => {
  pageAlive = true
  scrolledByUser = false
  pendingScroll = adventureSession()?.scrollTop || 0
  touchClock()
  armClock()
  loadLibrary()
  loadJournals()
})

onHide(() => {
  pageAlive = false
  if (midnightTimer) clearTimeout(midnightTimer)
  midnightTimer = null
})

onUnload(() => {
  pageAlive = false
  if (midnightTimer) clearTimeout(midnightTimer)
  midnightTimer = null
})
</script>

<style scoped>
.screen { min-height: 100vh; }
.page {
  padding: 12rpx 28rpx calc(48rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.hello {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 8rpx 8rpx 24rpx;
}
.avatar {
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  font-weight: 700;
  flex-shrink: 0;
}
.hello-copy { min-width: 0; flex: 1; }
.name,
.sub {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.name { font-size: 34rpx; font-weight: 700; }
.sub,
.note,
.meta,
.summary { font-size: 24rpx; line-height: 1.45; }
.group {
  margin-bottom: 24rpx;
  padding: 24rpx;
  border-radius: 24rpx;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
}
.section-title,
.empty-title { display: block; font-size: 32rpx; font-weight: 700; }
.note,
.summary { display: block; }
.swap {
  display: flex;
  align-items: center;
  gap: 6rpx;
  font-size: 26rpx;
  font-weight: 700;
}
.swap.pressed { transform: scale(0.96); }
.swap.busy { opacity: 0.4; }
.swap-icon { font-size: 28rpx; line-height: 1; }
.note-row { display: flex; align-items: center; gap: 20rpx; }
.retry { font-size: 26rpx; font-weight: 700; }
.hero,
.side {
  display: flex;
  gap: 16rpx;
  align-items: stretch;
}
.hero { min-height: 176rpx; margin-bottom: 16rpx; }
.thumb,
.side-thumb {
  position: relative;
  flex-shrink: 0;
  border-radius: 16rpx;
  overflow: hidden;
  background: rgba(127, 127, 127, 0.12);
}
.thumb { width: 42%; height: 176rpx; }
.side-row { display: flex; gap: 16rpx; }
.side-row.single .side { flex-basis: 100%; }
.side { flex: 1; min-width: 0; }
.side-thumb { width: 112rpx; height: 112rpx; }
.thumb-img { width: 100%; height: 100%; display: block; }
.thumb-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}
.cover-flag {
  position: absolute;
  left: 8rpx;
  bottom: 8rpx;
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  background: rgba(0, 0, 0, 0.45);
  color: #ffffff;
  font-size: 18rpx;
  line-height: 1.4;
}
.card-copy { min-width: 0; flex: 1; }
.tag {
  display: inline-block;
  margin-bottom: 6rpx;
  padding: 2rpx 10rpx;
  border-radius: 8rpx;
  font-size: 20rpx;
  line-height: 1.5;
}
.game {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 28rpx;
  font-weight: 700;
  line-height: 1.35;
  word-break: break-word;
}
.excerpt {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  margin-top: 6rpx;
  font-size: 24rpx;
  line-height: 1.4;
}
.plan-list { margin-top: 8rpx; }
.plan-row {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  padding: 16rpx 0;
}
.plan-row + .plan-row { border-top: 1px solid rgba(127, 127, 127, 0.22); }
.plan-cover {
  width: 96rpx;
  height: 96rpx;
  border-radius: 14rpx;
  flex-shrink: 0;
}
.plan-copy { width: 168rpx; flex-shrink: 0; min-width: 0; }
.plat {
  display: inline-block;
  margin-top: 8rpx;
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  font-size: 20rpx;
}
.tasks { flex: 1; min-width: 0; }
.task {
  display: block;
  font-size: 24rpx;
  line-height: 1.45;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.primary {
  height: 80rpx;
  margin-top: 20rpx;
  border-radius: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 700;
}
.secondary,
.quiet-link {
  display: block;
  margin-top: 16rpx;
  text-align: center;
  font-size: 26rpx;
}
.quiet-link { opacity: 0.8; }
</style>

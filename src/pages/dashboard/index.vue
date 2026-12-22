<template>
  <view class="screen" :class="motionClass" :style="{ background: theme.pageBg, color: theme.text }">
    <NavMenu title="首页" current="dashboard" />
    <view class="page" :class="opening">
      <view class="hello">
        <view class="avatar" :style="{ background: theme.accent, color: theme.tabActiveText }">
          <image v-if="player.avatarId" class="portrait" :src="mediaUrl('/me/assets/' + player.avatarId + '/content')" mode="aspectFill" />
          <text v-else>{{ player.initial }}</text>
        </view>
        <view class="hello-copy">
          <text class="name" :style="{ color: theme.text }">{{ greeting }}，{{ player.name }}</text>
          <text class="sub" :style="{ color: theme.muted }">{{ subLine }}</text>
        </view>
      </view>

      <view class="stats" :style="{ color: theme.text }">
        <view v-for="stat in stats" :key="stat.label" class="stat">
          <text class="stat-value">{{ stat.value }}</text>
          <text class="stat-label" :style="{ color: theme.muted }">{{ stat.label }}{{ stat.stale ? ' · 上次' : '' }}</text>
        </view>
      </view>

      <view class="group" :style="{ background: theme.cardBg }">
        <view class="section-head">
          <text class="section-title" :style="{ color: theme.text }">你的冒险</text>
          <view
            v-if="canReshuffle"
            class="swap"
            @touchcancel="swapPressed = false"
            :class="{ pressed: swapPressed && !quietMotion, busy: journalBusy }"
            :style="{ color: theme.accent }"
            @click="reshuffle"
            @touchstart="swapPressed = true"
            @touchend="swapPressed = false"
          >
            <view class="swap-icon" :class="{ spinning: swapping && !quietMotion }">
              <text class="swap-glyph">↻</text>
            </view>
            <text>刷新</text>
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
          <view class="hero pr-press" :class="{ 'pr-rise': swapping && changedSlots[0] }" @click="openMoment(picks[0])">
            <view class="thumb">
              <image
                v-if="shotVisible(picks[0])"
                class="thumb-img"
                :class="{ revealing: fading[mediaUrl(picks[0].imageUrl)] && !quietMotion }"
                @load="reveal(mediaUrl(picks[0].imageUrl))"
                @animationend="finishReveal(mediaUrl(picks[0].imageUrl))"
                :src="mediaUrl(picks[0].imageUrl)"
                mode="aspectFill"
                @error="markBroken(picks[0].key)"
              />
              <image
                v-else-if="coverOf(picks[0].gameId)"
                class="thumb-img"
                :src="coverOf(picks[0].gameId)"
                mode="aspectFill"
                @error="markCoverBroken(picks[0].gameId)"
              />
              <view v-else class="thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(picks[0].gameId).slice(0, 1) }}</view>
            </view>
            <view class="card-copy">
              <text class="tag" :class="{ goal: picks[0].kind === 'goal' }" :style="tagStyle(picks[0])">{{ sourceLabel(picks[0]) }}{{ showsCover(picks[0]) ? ' · 封面' : '' }}</text>
              <text class="game" :style="{ color: theme.text }">{{ gameTitle(picks[0].gameId) }}</text>
              <text class="meta" :style="{ color: theme.muted }">{{ platformOf(picks[0].gameId) }}<text v-if="picks[0].entryDate"> · {{ dateLabel(picks[0].entryDate) }}</text></text>
              <text v-if="picks[0].text" class="excerpt" :style="{ color: theme.text }">{{ picks[0].text }}</text>
              <text v-else-if="broken[picks[0].key] && !coverOf(picks[0].gameId)" class="excerpt" :style="{ color: theme.muted }">这张图片没有显示出来</text>
            </view>
          </view>
          <view v-if="rest.length" class="side-row" :class="{ single: rest.length === 1 }">
            <view v-for="(item, index) in rest" :key="item.key" class="side pr-press" :class="{ 'pr-rise': swapping && changedSlots[index + 1] }" :style="{ animationDelay: (index + 1) * 45 + 'ms' }" @click="openMoment(item)">
              <view class="side-thumb">
                <image
                  v-if="shotVisible(item)"
                  class="thumb-img"
                  :class="{ revealing: fading[mediaUrl(item.imageUrl)] && !quietMotion }"
                  @load="reveal(mediaUrl(item.imageUrl))"
                  @animationend="finishReveal(mediaUrl(item.imageUrl))"
                  :src="mediaUrl(item.imageUrl)"
                  mode="aspectFill"
                  @error="markBroken(item.key)"
                />
                <image
                  v-else-if="coverOf(item.gameId)"
                  class="thumb-img"
                  :src="coverOf(item.gameId)"
                  mode="aspectFill"
                  @error="markCoverBroken(item.gameId)"
                />
                <view v-else class="thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(item.gameId).slice(0, 1) }}</view>
              </view>
              <view class="card-copy">
                <text class="game" :style="{ color: theme.text }">{{ gameTitle(item.gameId) }}</text>
                <text class="side-source" :style="{ color: item.kind === 'goal' ? theme.accent : theme.muted }">
                  {{ sourceLabel(item) }}{{ showsCover(item) ? ' · 封面' : '' }}
                </text>
                <text v-if="item.text && (item.kind === 'goal' || rest.length === 1)" class="excerpt" :style="{ color: theme.text }">{{ item.text }}</text>
              </view>
            </view>
          </view>
        </template>
        <view v-else class="quiet">
          <text class="note" :style="{ color: theme.muted }">记手账或完成目标后，这里会留下回忆</text>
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
          <view class="primary pr-press" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="goAdd">去入库</view>
        </template>
        <template v-else-if="!todayRows.length && !todayStale">
          <text class="empty-title" :style="{ color: theme.text }">今天暂无安排</text>
          <view v-if="recommendation" class="recommend" :style="{ background: theme.pageBg }">
            <image v-if="coverOf(recommendation.id)" class="plan-cover" :src="coverOf(recommendation.id)" mode="aspectFill" @error="markCoverBroken(recommendation.id)" />
            <view v-else class="plan-cover thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ recommendation.title.slice(0, 1) }}</view>
            <view class="plan-copy">
              <text class="meta" :style="{ color: theme.muted }">推荐 · {{ platformOf(recommendation.id) }}</text>
              <text class="game" :style="{ color: theme.text }">{{ recommendation.title }}</text>
            </view>
          </view>
          <view class="primary pr-press" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="planToday">安排游玩</view>
          <text class="quiet-link" :style="{ color: theme.muted }" @click="goLibrary">去游戏库</text>
        </template>
        <text v-else-if="!todayRows.length" class="retry" :style="{ color: theme.accent }" @click="loadLibrary()">重新读取今日安排</text>
        <template v-else>
          <view class="summary" :style="{ color: theme.muted }">
            <text>{{ progressLabel }}</text>
            <text v-if="goalTotal && !openGoals">{{ goalTotal }}/{{ goalTotal }}</text>
          </view>
          <view v-if="goalTotal" class="progress" :style="{ background: theme.tabBg }">
            <view class="progress-fill" :style="{ background: theme.accent, transform: 'scaleX(' + (goalTotal - openGoals) / goalTotal + ')' }" />
          </view>
          <view class="plan-list">
            <view v-for="row in todayRows" :key="row.planId" class="plan-row">
              <view class="plan-head">
                <view class="plan-info" @click="openToday">
                  <image v-if="coverOf(row.gameId)" class="plan-cover" :src="coverOf(row.gameId)" mode="aspectFill" @error="markCoverBroken(row.gameId)" />
                  <view v-else class="plan-cover thumb-fallback" :style="{ background: theme.accent, color: theme.tabActiveText }">{{ gameTitle(row.gameId).slice(0, 1) }}</view>
                  <view class="plan-copy">
                    <text class="game" :style="{ color: theme.text }">{{ gameTitle(row.gameId) }}</text>
                    <text class="plat" :style="{ color: theme.muted, background: theme.pageBg }">平台：{{ platformOf(row.gameId) }}</text>
                  </view>
                </view>
                <view class="expand" role="button" :aria-label="expanded[row.planId] ? '收起目标' : '展开目标'"
                  :style="{ color: completed === row.planId ? theme.accent : theme.muted }"
                  @click.stop="expanded[row.planId] = !expanded[row.planId]">
                  <text v-if="completed === row.planId" class="spark">✦</text>
                  <text v-if="row.tasks.length" class="count">{{ doneCount(row) }}/{{ row.tasks.length }}</text>
                  <view class="chevron" :class="{ down: expanded[row.planId] }" />
                </view>
              </view>
              <text v-if="!expanded[row.planId]" class="collapsed" :style="{ color: theme.muted }">
                {{ row.played ? '已游玩' : '未游玩' }} · {{ !row.tasks.length ? '未设目标' : remaining(row) ? '还有 ' + remaining(row) + ' 个目标' : '目标已完成' }}
              </text>
              <template v-else>
                <view class="tasks" @click.stop>
                  <text v-if="!row.tasks.length" class="task" :style="{ color: theme.muted }">这次还没有设置目标</text>
                  <view
                    v-for="task in row.tasks"
                    :key="task.id"
                    class="task-line"
                    :class="{ busy: playing[row.planId] != null }"
                    @click.stop="toggleTodayTask(row, task)"
                  >
                    <view
                      class="box"
                      :class="{ pop: task.done && tick === task.id }"
                      :style="task.done ? { background: theme.accent, borderColor: theme.accent, color: theme.tabActiveText } : { borderColor: theme.accent, color: theme.tabActiveText }"
                    >{{ task.done ? '✓' : '' }}</view>
                    <text class="task-text" :class="{ done: task.done }" :style="{ color: task.done ? theme.muted : theme.text }">{{ task.text }}</text>
                  </view>
                </view>
                <view class="play-row" @click.stop>
                  <view class="play-label">
                    <text :style="{ color: theme.text }">本次已游玩</text>
                    <text v-if="!row.played && remaining(row)" class="note" :style="{ color: theme.muted }">开启后将一并完成剩余 {{ remaining(row) }} 个目标</text>
                  </view>
                  <switch :checked="row.played" :disabled="!!pending[row.planId] || playing[row.planId] != null" :color="theme.accent" @change="markTodayPlayed(row, $event)" />
                </view>
              </template>
            </view>
          </view>
          <view class="primary pr-press" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="openToday">查看今日排期</view>
        </template>
      </view>
    </view>
    <BackTop :distance="distance" :raised="!!undo" @top="toTop" />
    <view v-if="games.length" class="fab pr-press" role="button" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="writeJournal">
      <text class="plus">＋</text>记手账
    </view>
    <view v-if="undo" class="undo" :style="{ background: theme.text, color: theme.pageBg }">
      <text>{{ undo.count ? '已游玩，已完成剩余 ' + undo.count + ' 个目标' : '已标记为已游玩' }}</text>
      <text class="undo-action" role="button" @click="undoPlayed">撤销</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import BackTop from '../../components/BackTop.vue'
import { usePageOffset } from '../../composables/usePageOffset'
import { quietMotion, useCue } from '../../composables/useMotion'
import { computed, nextTick, ref, watch } from 'vue'
import { useTodayPlans } from '../../composables/useTodayPlans'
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
  refreshPlayer,
  libraryLoaded,
  listJournals,
  listMyGames,
  platformLabel,
  reloadFromStorage,
  journalStats,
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
} from '../../services/dashboard-feed'
import type { AdventureMoment, TodayPlanPreview } from '../../services/dashboard-feed'
import { journalDateLabel, msUntilShanghaiChange, shanghaiGreeting, shanghaiToday, shanghaiWeekday } from '../../services/journal-date'
import { goRootPage } from '../../services/root-transition'
import { requestCreateOnDay, requestWeekDay } from '../../services/schedule-intent'
import type { Game, JournalRecord } from '../../types/catalog'

const { motionClass } = useRootPageMotion('dashboard')
const { cue: opening, play: startOpening, clear: endOpening } = useCue()
const { distance, toTop } = usePageOffset()
if (!adventureSession()) startOpening('intro', 300)
const seenImages = new Set<string>()
const fading = ref<Record<string, boolean>>({})
function reveal(url: string) {
  if (!url || seenImages.has(url)) return
  seenImages.add(url)
  if (pageAlive && !quietMotion.value && !swapping.value) fading.value[url] = true
}
function finishReveal(url: string) {
  delete fading.value[url]
}
const { cue: swapping, play: swapIn, clear: stopSwap } = useCue()
const changedSlots = ref<boolean[]>([])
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

const {
  todayRows, expanded, pending, playing, undo, tick, completed,
  toggleTodayTask, markTodayPlayed, undoPlayed, leave,
} = useTodayPlans(games, todayAt, loadLibrary)
const goalTotal = computed(() => todayRows.value.reduce((total, row) => total + row.tasks.length, 0))
const playedCount = computed(() => todayRows.value.filter(row => row.played).length)
const openGoals = computed(() => todayOpenGoals(todayRows.value))
const allDone = computed(() => todayAllDone(todayRows.value))
const emptyLibrary = computed(() => todayStatus.value === 'ok' && !todayStale.value && games.value.length === 0)
const greeting = computed(() => shanghaiGreeting(clock.value))
const todayLabel = computed(() => `${journalDateLabel(shanghaiToday(clock.value))} · ${shanghaiWeekday(clock.value)}`)
const subLine = computed(() => {
  if (todayStatus.value !== 'ok' || todayStale.value) return player.bio
  if (emptyLibrary.value) return '先入库一款喜欢的游戏吧'
  if (!todayRows.value.length) return '今天想玩点什么？'
  if (openGoals.value) return `今天还有 ${openGoals.value} 个目标待完成`
  if (allDone.value) return '今天的安排都完成了'
  return `今天还有 ${todayRows.value.length - playedCount.value} 项安排未游玩`
})
const progressLabel = computed(() => {
  const total = todayRows.value.length
  if (!goalTotal.value) return `已游玩 ${playedCount.value}/${total} 项安排`
  if (allDone.value) return '今天的安排已完成'
  if (!openGoals.value) return `目标已完成 · ${total - playedCount.value} 项未游玩`
  return `${total} 项安排 · 已完成 ${goalTotal.value - openGoals.value}/${goalTotal.value} 个目标`
})
const journalCount = ref<number | null>(null)
const journalCountStale = ref(false)
let statsSeq = 0
async function loadStats() {
  const seq = ++statsSeq
  try {
    const stats = await journalStats()
    if (!pageAlive || seq !== statsSeq) return
    journalCount.value = stats.entries
    journalCountStale.value = false
  } catch {
    if (pageAlive && seq === statsSeq) journalCountStale.value = true
  }
}
const stats = computed(() => {
  const loaded = todayStatus.value === 'ok'
  return [
    { label: '游戏库', value: loaded ? games.value.length : '—', stale: todayStale.value },
    { label: '已封盘', value: loaded ? games.value.filter(game => game.onShelf).length : '—', stale: todayStale.value },
    { label: '手账', value: journalCount.value ?? '—', stale: journalCountStale.value && journalCount.value != null },
  ]
})
const recommendedId = ref('')
const recommendation = computed(() => games.value.find(game => game.id === recommendedId.value && !game.onShelf))
watch([todayAt, games, todayStatus, todayStale], ([day], [previousDay]) => {
  if (todayStatus.value !== 'ok' || todayStale.value || todayRows.value.length) {
    recommendedId.value = ''
    return
  }
  if (day === previousDay && recommendation.value) return
  const available = games.value.filter(game => !game.onShelf)
  recommendedId.value = available[Math.floor(Math.random() * available.length)]?.id || ''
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

const brokenCovers = ref<Record<string, boolean>>({})
function markCoverBroken(id: string) {
  const url = coverOf(id)
  if (url) brokenCovers.value[url] = true
}

function coverOf(id: string) {
  const game = gameOf(id)
  const url = game ? gameCover(game) : ''
  return brokenCovers.value[url] ? '' : url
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

function clearOwnershipNote() {
  adventureNote.value = adventureNote.value
    .split('，')
    .filter((part) => part && part !== '个人库暂未刷新')
    .join('，')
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
  if (libraryLoaded()) {
    games.value = listMyGames()
    libraryKnown.value = true
    todayStatus.value = 'ok'
  } else if (todayStatus.value !== 'ok') todayStatus.value = 'loading'
  const ok = await reloadFromStorage()
  if (!pageAlive || seq !== librarySeq) return
  touchClock()
  if (ok) {
    games.value = listMyGames()
    libraryKnown.value = true
    todayStatus.value = 'ok'
    todayStale.value = false
    clearOwnershipNote()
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
  let lookupStale = false
  if (!next.length) {
    next = pickAdventures({ moments: visiblePool, recentGameIds: adventureSession()?.recentGameIds || [] })
    persist(next)
  } else {
    const reconciled = reconcileAdventures(next, visiblePool, known ? games.value : [], { ownershipKnown: known })
    const found = new Map(reconciled.kept.map((item) => [item.key, item]))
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
  }
  if (!pageAlive || seq !== journalSeq) return
  picks.value = next
  adventureStale.value = lookupStale
  adventureStatus.value = 'ok'
  maybeRestore()
}

function reshuffle() {
  if (swapping.value || journalBusy.value || !canSwapAdventures(pool.value, picks.value)) return
  const previousIds = picks.value.map((item) => item.gameId)
  const recentIds = adventureSession()?.recentGameIds || []
  const next = pickAdventures({
    moments: pool.value,
    previousGameIds: previousIds,
    recentGameIds: recentIds,
  })
  if (!next.length) return
  changedSlots.value = next.map((item, index) => item.key !== picks.value[index]?.key)
  if (!changedSlots.value.some(Boolean) && next.length === picks.value.length) {
    const extra = pool.value.find(item => !next.some(shown => shown.key === item.key))
    if (!extra) return
    const index = next.findIndex(item => item.gameId === extra.gameId)
    const slot = index < 0 ? next.length - 1 : index
    next[slot] = extra
    changedSlots.value[slot] = true
  }
  swapIn('swap', 280)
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

function doneCount(row: TodayPlanPreview) {
  return row.tasks.filter(task => task.done).length
}

function remaining(row: TodayPlanPreview) {
  return row.tasks.length - doneCount(row)
}

function openToday() {
  requestWeekDay(todayAt.value)
  goRootPage('dashboard', 'schedule', '/pages/schedule/index')
}

function planToday() {
  requestCreateOnDay(todayAt.value, recommendation.value?.id)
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
  void refreshPlayer()
  loadStats()
  loadLibrary()
  loadJournals()
})

onHide(() => {
  leave()
  stopSwap()
  endOpening()
  swapPressed.value = false
  fading.value = {}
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
.portrait { width: 100%; height: 100%; border-radius: 50%; }
.screen { min-height: 100vh; }
.page {
  padding: 12rpx 28rpx calc(250rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.hello {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 8rpx 8rpx 18rpx;
}
.stats {
  display: flex;
  margin: 4rpx 0 26rpx;
}
.stat {
  flex: 1;
  text-align: center;
}
.stat + .stat { border-left: 1px solid rgba(127,127,127,.18); }
.stat-value { display: block; font-size: 36rpx; font-weight: 700; font-variant-numeric: tabular-nums; }
.stat-label, .side-source, .collapsed { display: block; font-size: 22rpx; margin-top: 4rpx; }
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
.swap-icon {
  width: 32rpx;
  height: 32rpx;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center;
}
.swap-glyph {
  display: block;
  font-size: 24rpx;
  line-height: 32rpx;
}
.note-row { display: flex; align-items: center; gap: 20rpx; }
.retry { font-size: 26rpx; font-weight: 700; }
.hero,
.side {
  display: flex;
  gap: 16rpx;
  align-items: stretch;
}
.hero { min-height: 220rpx; margin-bottom: 16rpx; align-items: center; }
.thumb,
.side-thumb {
  position: relative;
  flex-shrink: 0;
  border-radius: 16rpx;
  overflow: hidden;
  background: rgba(127, 127, 127, 0.12);
}
.thumb { width: 42%; height: 204rpx; }
.side-row { display: flex; gap: 16rpx; }
.side-row.single .side { flex-basis: 100%; }
.side { flex: 1; min-width: 0; flex-direction: column; gap: 10rpx; }
.side .game { font-size: 25rpx; }
.side .card-copy { min-height: 108rpx; }
.side .excerpt { -webkit-line-clamp: 1; }
.single .side { flex-direction: row; align-items: center; }
.single .side-thumb { width: 36%; }
.side-thumb { width: 100%; height: 146rpx; }
.intro .group { animation: group-intro 180ms 40ms ease-out backwards; }
.intro .group + .group { animation-delay: 85ms; }
@keyframes group-intro { from { transform: translateY(8rpx); } to { transform: none; } }
.revealing { animation: thumb-in 140ms ease-out; }
@keyframes thumb-in { from { opacity: .25; } to { opacity: 1; } }
.thumb-img { width: 100%; height: 100%; display: block; }
.thumb-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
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
.summary { display: flex; justify-content: space-between; gap: 8rpx; }
.progress { height: 8rpx; border-radius: 8rpx; overflow: hidden; margin: 14rpx 0 8rpx; }
.progress-fill { height: 100%; transform-origin: left; transition: transform 180ms ease-out; }
.plan-list { margin-top: 8rpx; }
.recommend, .plan-info, .expand { display: flex; align-items: center; gap: 16rpx; }
.recommend { margin-top: 16rpx; padding: 16rpx; border-radius: 16rpx; }
.plan-info { flex: 1; min-width: 0; }
.expand { min-width: 72rpx; min-height: 92rpx; justify-content: flex-end; padding: 0 8rpx; }
.chevron {
  width: 12rpx;
  height: 12rpx;
  border-right: 3rpx solid;
  border-bottom: 3rpx solid;
  transform: rotate(-45deg);
  transition: transform 160ms ease-out;
}
.chevron.down { transform: rotate(45deg); }
.collapsed { margin-left: 112rpx; }
.play-label { flex: 1; padding-right: 12rpx; }
.play-label .note { font-size: 22rpx; margin-top: 4rpx; }
.box.pop { animation: goal-pop 180ms ease-out; }
.spark { animation: earned 320ms ease-out both; }
@keyframes goal-pop { from { transform: scale(.8); } 65% { transform: scale(1.1); } to { transform: none; } }
@keyframes earned { from { opacity: 0; } 40% { opacity: 1; } to { opacity: 0; transform: translateY(-14rpx); } }
.pr-quiet .progress-fill, .pr-quiet .chevron { transition: none; }
.plan-row { padding: 16rpx 0; }
.plan-row + .plan-row { border-top: 1px solid rgba(127, 127, 127, 0.22); }
.plan-head { display: flex; align-items: flex-start; gap: 16rpx; }
.plan-cover {
  width: 96rpx;
  height: 96rpx;
  border-radius: 14rpx;
  flex-shrink: 0;
}
.plan-copy { flex: 1; min-width: 0; }
.count { flex-shrink: 0; font-size: 24rpx; line-height: 1.4; }
.plat {
  display: inline-block;
  margin-top: 8rpx;
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  font-size: 20rpx;
}
.tasks { min-width: 0; }
.task { display: block; font-size: 24rpx; line-height: 1.45; }
.task-line { display: flex; align-items: flex-start; gap: 12rpx; padding: 12rpx 0; }
.task-line.busy { pointer-events: none; }
.box {
  width: 36rpx;
  height: 36rpx;
  margin-top: 2rpx;
  flex-shrink: 0;
  border: 2px solid transparent;
  border-radius: 8rpx;
  box-sizing: border-box;
  font-size: 22rpx;
  line-height: 32rpx;
  text-align: center;
}
.task-text { flex: 1; min-width: 0; font-size: 26rpx; line-height: 1.45; }
.task-text.done { text-decoration: line-through; }
.play-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8rpx;
  font-size: 26rpx;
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
.quiet-link {
  display: block;
  margin-top: 16rpx;
  text-align: center;
  font-size: 26rpx;
}
.quiet-link { opacity: 0.8; }
.fab {
  position: fixed;
  right: 36rpx;
  bottom: calc(32rpx + env(safe-area-inset-bottom));
  z-index: 20;
  height: 88rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  gap: 6rpx;
  font-size: 26rpx;
  font-weight: 700;
  box-shadow: 0 12rpx 28rpx rgba(0,0,0,.24);
}
.plus { font-size: 36rpx; }
.undo {
  position: fixed;
  left: 28rpx;
  right: 28rpx;
  bottom: calc(138rpx + env(safe-area-inset-bottom));
  z-index: 21;
  padding: 0 24rpx;
  border-radius: 20rpx;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 25rpx;
}
.undo-action { font-weight: 700; padding: 24rpx 8rpx; flex-shrink: 0; }
.spinning { animation: turn 260ms ease-out; }
@keyframes turn { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
</style>

<template>
  <view class="screen" :style="screenStyle">
    <SubNav title="这段冒险" />
    <view v-if="phase === 'failed'" class="status">
      <text class="lead" :style="{ color: theme.text }">游戏记录暂时没有读到</text>
      <text class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
    </view>
    <view v-else-if="phase === 'missing'" class="status">
      <text :style="{ color: theme.text }">游戏不存在或已移出个人库</text>
    </view>
    <view v-else-if="phase === 'unsealed'" class="status">
      <text class="lead" :style="{ color: theme.text }">游戏已开封</text>
      <text class="hint" :style="{ color: theme.muted }">记录仍在游戏详情和手账里</text>
      <text class="link" :style="{ color: theme.accent }" @click="openDetail">查看游戏详情</text>
    </view>
    <view v-else-if="phase === 'ready' && game" class="page">
      <text v-if="stale" class="warn" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
      <text v-if="stale" class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
      <view class="album" :style="{ background: theme.cardBg }">
        <view class="head">
          <image v-if="cover && !broken" class="cover" :src="cover" mode="aspectFit" @error="broken = true" />
          <view v-else class="cover fallback" :style="{ background: game.coverColor }">{{ game.title.slice(0, 1) }}</view>
          <view class="head-copy">
            <text class="platform" :style="{ color: theme.accent }">{{ platformName }}</text>
            <text class="name">{{ game.title }}</text>
            <text class="meta" :style="{ color: theme.muted }">{{ sealed }}</text>
          </view>
        </view>
        <view class="stats">
          <view v-for="item in stats" :key="item.label" class="stat">
            <text class="num">{{ item.value }}</text>
            <text class="label" :style="{ color: theme.muted }">{{ item.label }}</text>
          </view>
        </view>
      </view>
      <view v-if="game.summary || game.tags.length || game.originalTitle" class="intro">
        <button class="summary-toggle" :aria-expanded="introOpen" @click="introOpen = !introOpen">
          <text>游戏介绍</text>
          <text class="fold" :style="{ color: theme.accent }">{{ introOpen ? '收起' : '展开' }}</text>
        </button>
        <text v-if="game.summary" class="summary" :class="{ clipped: !introOpen }" :style="{ color: introOpen ? theme.text : theme.muted }">{{ game.summary }}</text>
        <template v-if="introOpen">
          <text v-if="game.tags.length" class="genres" :style="{ color: theme.muted }">{{ game.tags.join('  ·  ') }}</text>
          <EditionFacts :item="game" />
        </template>
      </view>
      <text v-if="countStale" class="warn" :style="{ color: theme.accent }">手账数量为上次读取</text>
      <text v-else-if="countState === 'failed'" class="warn" :style="{ color: theme.accent }">手账数量暂未读取</text>
      <text v-if="countState === 'failed' || countStale" class="retry" :style="{ color: theme.accent }" @click="retryCount">重试数量</text>

      <view class="tabs">
        <SlidePick :options="tabs" :value="tab" :track="theme.tabBg" :thumb="theme.tabActiveBg"
          :active="theme.tabActiveText" :muted="theme.muted" :accent="theme.accent" @pick="tab = $event" />
      </view>
      <view v-if="tab === 'journal'" class="memories">
        <text v-if="featuredState === 'failed'" class="warn" :style="{ color: theme.accent }">喜爱暂未读取</text>
        <text v-if="featuredState === 'failed'" class="retry" :style="{ color: theme.accent }" @click="retryFeatured">重试喜爱</text>
        <text v-if="listState === 'loading' && !moments.length" class="hint" :style="{ color: theme.muted }">正在读取手账</text>
        <template v-else-if="listState === 'failed' && !moments.length">
          <text class="hint" :style="{ color: theme.muted }">手账暂时没有读到</text>
          <text class="retry" :style="{ color: theme.accent }" @click="retryList">重试</text>
        </template>
        <template v-else-if="listState === 'ok' && !moments.length && (journalTotal ?? 0) > 0">
          <text class="hint" :style="{ color: theme.muted }">暂未读到对应记录</text>
          <text class="retry" :style="{ color: theme.accent }" @click="retryList">重试</text>
        </template>
        <text v-else-if="listState === 'ok' && !moments.length" class="hint" :style="{ color: theme.muted }">还没有手账</text>
        <text v-if="listStale" class="warn" :style="{ color: theme.accent }">未能刷新，以下为上次读取的手账</text>
        <text v-if="listStale" class="retry" :style="{ color: theme.accent }" @click="retryList">重试</text>
        <MemoryMoment
          v-for="item in moments"
          :key="item.id"
          :item="item"
          :using-featured="usingFeatured"
          @open="openJournal(item.id)"
        />
        <text v-if="moments.length || journalTotal" class="link" :style="{ color: theme.accent }" @click="allJournals">全部手账 ›</text>
      </view>
      <view v-else class="memories">
      <text v-if="earliest" class="hint" :style="{ color: theme.muted }">最早游玩于 {{ earliest }}</text>
      <text v-if="!shownGroups.length" class="hint" :style="{ color: theme.muted }">还没有游玩记录</text>
      <text v-if="!shownGroups.length && goals > 0" class="hint" :style="{ color: theme.muted }">目标总数包含其他日期记录</text>
      <view v-for="group in shownGroups" :key="group.day">
        <text class="day" :style="{ color: theme.text }">{{ group.label }}</text>
        <view v-for="row in group.rows" :key="row.key" class="row" :style="{ background: theme.cardBg }">
          <text class="tag" :style="{ color: row.kind === 'played' ? theme.accent : theme.muted }">{{ row.kind === 'played' ? '已游玩' : '目标记录' }}</text>
          <text class="body" :style="{ color: theme.text }">{{ row.text }}</text>
        </view>
      </view>
      <text v-if="shownGroups.length < groups.length" class="link" :style="{ color: theme.accent }" @click="moreDays">加载更多经历</text>

      </view>
      <text v-if="stale" class="hint" :style="{ color: theme.muted }">请先重试读取，再开封</text>
      <view class="actions">
        <text class="link" :style="{ color: theme.accent }" @click="openDetail">游戏详情</text>
        <button v-if="!stale" class="resume" :style="{ background: theme.tabActiveBg, color: theme.tabActiveText }" @click="unseal">开封继续玩</button>
      </view>
    </view>
    <view v-else class="status">
      <text :style="{ color: theme.muted }">正在读取</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import MemoryMoment from '../../components/MemoryMoment.vue'
import SubNav from '../../components/SubNav.vue'
import { sealDateText, shanghaiDateText } from '../../services/archive-album'
import { appearanceTheme } from '../../services/appearance'
import SlidePick from '../../components/SlidePick.vue'
import EditionFacts from '../../components/EditionFacts.vue'
import { gameCover, getGame, journalCount, listJournals, platformLabel, reloadFromStorage, setOnShelf } from '../../services/catalog'
import { memoryTimeline, momentListStatus } from '../../services/memory-view'
import { doneGoalCount, earliestPlayedAt, playedDayCount } from '../../services/play-summary'
import type { Game, JournalRecord } from '../../types/catalog'

const theme = appearanceTheme
const screenStyle = computed(() => ({ background: theme.value.pageBg, minHeight: '100vh', color: theme.value.text }))
const gameId = ref('')
const game = ref<Game | undefined>()
const phase = ref<'loading' | 'failed' | 'missing' | 'unsealed' | 'ready'>('loading')
const stale = ref(false)
const moments = ref<JournalRecord[]>([])
const usingFeatured = ref(false)
const journalTotal = ref<number | null>(null)
const countState = ref<'idle' | 'loading' | 'ok' | 'failed'>('idle')
const countStale = ref(false)
const listState = ref<'idle' | 'loading' | 'ok' | 'failed'>('idle')
const listStale = ref(false)
const featuredState = ref<'idle' | 'ok' | 'failed'>('idle')
const dayLimit = ref(10)
const introOpen = ref(false)
const broken = ref(false)
const tab = ref('journal')
const tabs = [{label:'手账',value:'journal'},{label:'游玩历程',value:'history'}]

let alive = true
let generation = 0
let unsealDoneAt = 0
let countFlight = false
let listFlight = false
let countSeq = 0
let listSeq = 0

const cover = computed(() => (game.value ? gameCover(game.value) : ''))
const platformName = computed(() => (game.value ? platformLabel(game.value.platform) : ''))
const sealed = computed(() => (game.value ? `封盘于 ${sealDateText(game.value.shelfAt)}` : ''))
const goals = computed(() => (game.value ? doneGoalCount(game.value) : 0))
const days = computed(() => (game.value ? playedDayCount(game.value) : 0))
const stats = computed(() => [
  { label: '游玩天数', value: days.value },
  { label: '达成目标', value: goals.value },
  { label: '手账', value: journalTotal.value ?? '—' },
])
const earliest = computed(() => {
  if (!game.value) return ''
  const at = earliestPlayedAt(game.value)
  if (at == null) return ''
  return shanghaiDateText(at)
})

const groups = computed(() => memoryTimeline(game.value))
const shownGroups = computed(() => groups.value.slice(0, dayLimit.value))

function currentId() {
  return gameId.value
}

async function fetchCount(id: string, force = false) {
  if (countFlight && !force) return
  countFlight = true
  const seq = ++countSeq
  const gen = generation
  if (countState.value === 'idle') countState.value = 'loading'
  try {
    const count = await journalCount(id)
    if (!alive || seq !== countSeq || gen !== generation || id !== currentId()) return
    journalTotal.value = count.entries
    countState.value = 'ok'
    countStale.value = false
  } catch {
    if (!alive || seq !== countSeq || gen !== generation) return
    if (journalTotal.value == null) countState.value = 'failed'
    else countStale.value = true
  } finally {
    if (seq === countSeq) countFlight = false
  }
}

async function fetchLists(id: string, force = false) {
  if (listFlight && !force) return
  listFlight = true
  const seq = ++listSeq
  const gen = generation
  const hadList = listState.value === 'ok' || moments.value.length > 0
  if (listState.value === 'idle') listState.value = 'loading'
  const [featuredResult, plainResult] = await Promise.allSettled([
    listJournals({ userGameId: id, featured: true }),
    listJournals({ userGameId: id }),
  ])
  if (!alive || seq !== listSeq || gen !== generation || id !== currentId()) {
    if (seq === listSeq) listFlight = false
    return
  }
  const featuredOk = featuredResult.status === 'fulfilled'
  const plainOk = plainResult.status === 'fulfilled'
  const outcome = momentListStatus(
    featuredOk,
    featuredOk ? featuredResult.value.items : [],
    plainOk,
    plainOk ? plainResult.value.items : [],
    hadList,
  )
  featuredState.value = outcome.featuredFailed ? 'failed' : 'ok'
  if (outcome.state === 'ok' && outcome.items) {
    moments.value = outcome.items
    usingFeatured.value = outcome.usingFeatured
    listState.value = 'ok'
    listStale.value = false
  } else if (outcome.state === 'stale') {
    listStale.value = true
  } else {
    listState.value = 'failed'
  }
  listFlight = false
}

function retryFeatured() {
  if (!game.value || stale.value || listFlight) return
  fetchLists(game.value.id)
}

function retryCount() {
  if (!game.value || stale.value || countFlight) return
  fetchCount(game.value.id)
}

function retryList() {
  if (!game.value || stale.value || listFlight) return
  fetchLists(game.value.id)
}

async function refresh() {
  const id = gameId.value
  if (!id) {
    phase.value = 'missing'
    return
  }
  const seq = ++generation
  const started = Date.now()
  const previous = getGame(id)
  if (previous) {
    game.value = previous
    phase.value = previous.onShelf ? 'ready' : 'unsealed'
  }
  const ok = await reloadFromStorage()
  if (!alive || seq !== generation || id !== currentId()) return
  if (!ok) {
    const cached = getGame(id)
    if (!cached) {
      phase.value = 'failed'
      return
    }
    game.value = cached
    stale.value = true
    phase.value = cached.onShelf ? 'ready' : 'unsealed'
    return
  }
  stale.value = false
  const found = getGame(id)
  if (!found) {
    phase.value = 'missing'
    game.value = undefined
    return
  }
  if (unsealDoneAt > started && found.onShelf) {
    phase.value = 'unsealed'
    game.value = { ...found, onShelf: false }
    return
  }
  game.value = found
  phase.value = found.onShelf ? 'ready' : 'unsealed'
  if (found.onShelf) {
    fetchCount(id, true)
    fetchLists(id, true)
  }
}

function openDetail() {
  uni.navigateTo({ url: `/pages/game/detail?id=${gameId.value}` })
}

function openJournal(id: string) {
  uni.navigateTo({ url: `/pages/journal/detail?id=${id}` })
}

function allJournals() {
  uni.navigateTo({ url: `/pages/journal/index?userGameId=${gameId.value}` })
}

function moreDays() {
  dayLimit.value += 10
}

function leaveAfterUnseal() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/home/index' })
}

function unseal() {
  if (!game.value || stale.value) return
  const { id, version } = game.value
  uni.showModal({
    title: '开封继续玩',
    content: '这款游戏会移出封盘回忆，记录仍会保留',
    success: async (result) => {
      if (!alive || !result.confirm) return
      const seq = ++generation
      const updated = await setOnShelf(id, false, version)
      if (!alive) return
      if (!updated) {
        if (seq === generation) uni.showToast({ title: '开封失败', icon: 'none' })
        return
      }
      unsealDoneAt = Date.now()
      game.value = updated
      phase.value = 'unsealed'
      stale.value = false
      if (seq !== generation) return
      leaveAfterUnseal()
    },
  })
}

onLoad((query) => {
  gameId.value = typeof query?.id === 'string' ? query.id : ''
})

onShow(() => {
  refresh()
})

onUnload(() => {
  alive = false
  generation += 1
})
</script>

<style scoped>
.page { padding: 24rpx 28rpx 64rpx; }
.status { padding: 80rpx 28rpx; text-align: center; }
.lead, .hint, .warn, .link, .section, .day, .meta, .body, .name, .retry { display: block; }
.lead { font-size: 32rpx; font-weight: 700; }
.hint, .warn { margin-top: 12rpx; font-size: 24rpx; line-height: 1.5; }
.link, .retry { margin-top: 20rpx; font-size: 28rpx; font-weight: 700; }
.album { padding: 30rpx; border-radius: 32rpx; box-shadow: 0 10rpx 34rpx rgba(30,35,40,.05); }
.head { display: flex; align-items: center; gap: 32rpx; }
.fallback { display: flex; align-items: center; justify-content: center; font-size: 70rpx; color: white; font-weight: 700; }
.platform { font-size: 25rpx; font-weight: 600; }
.cover { width: 170rpx; height: 255rpx; box-shadow: 0 8rpx 18rpx rgba(0,0,0,.14); border-radius: 12rpx; flex-shrink: 0; background: rgba(0,0,0,0.04); }
.head-copy { flex: 1; min-width: 0; }
.name { margin: 12rpx 0 18rpx; overflow-wrap: anywhere; font-size: 40rpx; font-weight: 700; line-height: 1.3; }
.meta { margin-top: 8rpx; font-size: 24rpx; }
.stats { display: flex; margin-top: 28rpx; border-top: 1px solid rgba(128,128,128,.16); padding-top: 26rpx; }
.stat + .stat { border-left: 1px solid rgba(128,128,128,.16); }
.stat { flex: 1; text-align: center; }
.num { display: block; font-size: 36rpx; font-weight: 700; }
.label { display: block; margin-top: 6rpx; font-size: 24rpx; }
.section { margin-top: 40rpx; font-size: 30rpx; font-weight: 700; }
.row { margin-top: 16rpx; padding: 20rpx; border-radius: 20rpx; }
.tag { font-size: 22rpx; }
.body { margin-top: 8rpx; font-size: 28rpx; line-height: 1.5; }
.day { margin-top: 24rpx; font-size: 28rpx; font-weight: 700; }
.intro { margin: 20rpx 10rpx 0; }
.summary-toggle { display: flex; justify-content: space-between; padding: 0; background: transparent; color: inherit; font-size: 30rpx; font-weight: 650; line-height: 80rpx; }
.summary-toggle::after,.resume::after { border: none; }
.fold,.genres { font-size: 25rpx; font-weight: 500; }
.summary { display: block; font-size: 28rpx; line-height: 1.7; overflow-wrap: anywhere; }
.clipped { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.genres { display: block; margin-top: 16rpx; }
.tabs { margin: 36rpx 0 24rpx; }
.memories { padding: 0 8rpx; }
.actions { display: flex; align-items: center; justify-content: space-between; margin: 36rpx 6rpx 0; padding-top: 26rpx; border-top: 1px solid rgba(128,128,128,.18); }
.actions .link { margin: 0; padding: 16rpx; }
.resume { margin: 0; padding: 0 40rpx; border-radius: 48rpx; font-size: 28rpx; font-weight: 650; line-height: 84rpx; }
</style>

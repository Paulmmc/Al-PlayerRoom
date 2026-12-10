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
      <view class="head">
        <image v-if="cover" class="cover" :src="cover" mode="aspectFit" />
        <view v-else class="cover fallback" :style="{ background: game.coverColor }" />
        <view class="head-copy">
          <text class="name" :style="{ color: theme.text }">{{ game.title }}</text>
          <text class="meta" :style="{ color: theme.muted }">{{ platformName }}</text>
          <text class="meta" :style="{ color: theme.muted }">{{ sealed }}</text>
          <text v-if="earliest" class="meta" :style="{ color: theme.muted }">最早记录于 {{ earliest }}</text>
        </view>
      </view>
      <view class="stats" :style="{ background: theme.cardBg }">
        <view class="stat">
          <text class="num" :style="{ color: theme.text }">{{ days }}</text>
          <text class="label" :style="{ color: theme.muted }">已游玩天数</text>
        </view>
        <view class="stat">
          <text class="num" :style="{ color: theme.text }">{{ goals }}</text>
          <text class="label" :style="{ color: theme.muted }">达成目标</text>
        </view>
        <view class="stat">
          <text class="num" :style="{ color: theme.text }">{{ journalTotal == null ? '—' : journalTotal }}</text>
          <text class="label" :style="{ color: theme.muted }">手账条数</text>
        </view>
      </view>
      <text v-if="countStale" class="warn" :style="{ color: theme.accent }">手账数量为上次读取</text>
      <text v-else-if="countState === 'failed'" class="warn" :style="{ color: theme.accent }">手账数量暂未读取</text>
      <text v-if="countState === 'failed' || countStale" class="retry" :style="{ color: theme.accent }" @click="retryCount">重试数量</text>

      <text class="section" :style="{ color: theme.text }">留下的瞬间</text>
      <text v-if="featuredState === 'failed'" class="warn" :style="{ color: theme.accent }">精选暂未读取</text>
      <text v-if="featuredState === 'failed'" class="retry" :style="{ color: theme.accent }" @click="retryFeatured">重试精选</text>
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
      <text class="link" :style="{ color: theme.accent }" @click="allJournals">查看这款游戏的手账 ›</text>

      <text class="section" :style="{ color: theme.text }">一路做过的事</text>
      <text v-if="!shownGroups.length" class="hint" :style="{ color: theme.muted }">还没有已游玩的安排或完成的目标</text>
      <text v-if="!shownGroups.length && goals > 0" class="hint" :style="{ color: theme.muted }">目标总数包含其他日期记录</text>
      <view v-for="group in shownGroups" :key="group.day">
        <text class="day" :style="{ color: theme.text }">{{ group.label }}</text>
        <view v-for="row in group.rows" :key="row.key" class="row" :style="{ background: theme.cardBg }">
          <text class="tag" :style="{ color: row.kind === 'played' ? theme.accent : theme.muted }">{{ row.kind === 'played' ? '已游玩' : '目标记录' }}</text>
          <text class="body" :style="{ color: theme.text }">{{ row.text }}</text>
        </view>
      </view>
      <text v-if="shownGroups.length < groups.length" class="link" :style="{ color: theme.accent }" @click="moreDays">加载更多经历</text>

      <text v-if="!stale" class="primary" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="writeMemory">补一笔回忆</text>
      <text v-else class="hint" :style="{ color: theme.muted }">请先重试读取，再补记录或开封</text>
      <view class="actions">
        <text class="link" :style="{ color: theme.accent }" @click="openDetail">查看游戏详情</text>
        <text v-if="!stale" class="link" :style="{ color: theme.accent }" @click="unseal">开封继续玩</text>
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
import { gameCover, getGame, journalCount, listJournals, platformLabel, reloadFromStorage, setOnShelf } from '../../services/catalog'
import { memoryTimeline, pickMoments } from '../../services/memory-view'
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

let alive = true
let generation = 0
let unsealDoneAt = 0
let countFlight = false
let listFlight = false
let featuredFlight = false
let countSeq = 0
let listSeq = 0
let featuredSeq = 0

const cover = computed(() => (game.value ? gameCover(game.value) : ''))
const platformName = computed(() => (game.value ? platformLabel(game.value.platform) : ''))
const sealed = computed(() => (game.value ? `封盘于 ${sealDateText(game.value.shelfAt)}` : ''))
const goals = computed(() => (game.value ? doneGoalCount(game.value) : 0))
const days = computed(() => (game.value ? playedDayCount(game.value) : 0))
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

function applyLists(featuredOk: boolean, featuredItems: JournalRecord[], plainOk: boolean, plainItems: JournalRecord[]) {
  const picked = pickMoments(featuredOk, featuredItems, plainOk, plainItems)
  featuredState.value = picked.featuredFailed ? 'failed' : 'ok'
  if (picked.items) {
    moments.value = picked.items
    usingFeatured.value = picked.usingFeatured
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
  if (!featuredOk && !plainOk) {
    if (hadList) listStale.value = true
    else listState.value = 'failed'
  } else {
    listStale.value = false
    listState.value = 'ok'
    applyLists(
      featuredOk,
      featuredOk ? featuredResult.value.items : [],
      plainOk,
      plainOk ? plainResult.value.items : [],
    )
  }
  listFlight = false
}

async function retryFeatured() {
  if (featuredFlight || !game.value) return
  featuredFlight = true
  const seq = ++featuredSeq
  const gen = generation
  const id = game.value.id
  try {
    const featured = await listJournals({ userGameId: id, featured: true })
    if (!alive || seq !== featuredSeq || gen !== generation || id !== currentId()) return
    featuredState.value = 'ok'
    if (featured.items.length) {
      moments.value = featured.items.slice(0, 3)
      usingFeatured.value = true
      listState.value = 'ok'
      listStale.value = false
    }
  } catch {
    if (!alive || seq !== featuredSeq || gen !== generation) return
    featuredState.value = 'failed'
  } finally {
    if (seq === featuredSeq) featuredFlight = false
  }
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
  if (phase.value === 'loading' && !game.value) {
    /* keep the first-load status */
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

function writeMemory() {
  if (stale.value || !game.value) return
  uni.navigateTo({ url: `/pages/journal/edit?userGameId=${gameId.value}` })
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
  const id = game.value.id
  uni.showModal({
    title: '开封继续玩',
    content: '这款游戏会移出封盘回忆，记录仍会保留',
    success: async (result) => {
      if (!alive || !result.confirm) return
      const seq = ++generation
      const updated = await setOnShelf(id, false)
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
.head { display: flex; gap: 20rpx; }
.cover { width: 144rpx; height: 216rpx; border-radius: 12rpx; flex-shrink: 0; background: rgba(0,0,0,0.04); }
.head-copy { flex: 1; min-width: 0; }
.name { font-size: 36rpx; font-weight: 700; line-height: 1.3; }
.meta { margin-top: 8rpx; font-size: 24rpx; }
.stats { display: flex; margin-top: 28rpx; border-radius: 20rpx; padding: 20rpx 0; }
.stat { flex: 1; text-align: center; }
.num { display: block; font-size: 36rpx; font-weight: 700; }
.label { display: block; margin-top: 6rpx; font-size: 24rpx; }
.section { margin-top: 40rpx; font-size: 30rpx; font-weight: 700; }
.row { margin-top: 16rpx; padding: 20rpx; border-radius: 20rpx; }
.tag { font-size: 22rpx; }
.body { margin-top: 8rpx; font-size: 28rpx; line-height: 1.5; }
.day { margin-top: 24rpx; font-size: 28rpx; font-weight: 700; }
.primary {
  display: block;
  margin-top: 40rpx;
  height: 88rpx;
  line-height: 88rpx;
  text-align: center;
  border-radius: 20rpx;
  font-size: 30rpx;
  font-weight: 700;
}
.actions { display: flex; justify-content: space-between; }
</style>

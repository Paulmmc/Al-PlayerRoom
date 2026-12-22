<template>
  <view class="screen" :style="screenStyle">
    <SubNav title="封盘库" />
    <view class="page">
      <SlidePick
        :options="platformOptions"
        :value="scope"
        v-bind="pickColors"
        @pick="pickPlatform"
      />
      <view v-if="!ready && !loadError" class="status">
        <text :style="{ color: theme.muted }">正在读取封盘回忆</text>
      </view>
      <view v-else-if="!ready" class="status">
        <text class="error" :style="{ color: theme.accent }">{{ loadError }}</text>
        <text class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
      </view>
      <template v-else>
        <text v-if="stale" class="stale" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
        <text v-if="stale" class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
        <view v-if="groups.length">
          <view v-for="group in groups" :key="group.key" class="year-block">
            <view class="year">
              <text class="year-title" :style="{ color: theme.text }">{{ group.title }}</text>
              <view class="line" :style="{ background: theme.muted }" />
              <text class="year-count" :style="{ color: theme.muted }">{{ group.count }} 款</text>
            </view>
            <view class="cards">
              <view v-for="game in group.games" :key="game.id" class="card" @click="openMemory(game.id)">
                <view class="frame" :style="{ background: theme.cardBg }">
                  <image
                    v-if="game.coverImage && !failed[game.id]"
                    class="cover"
                    :src="game.coverImage"
                    mode="aspectFit"
                    lazy-load
                    @error="markFailed(game.id)"
                  />
                  <view v-else class="missing" :style="{ background: game.coverColor }">{{ game.title.slice(0, 1) }}</view>
                </view>
                <text class="title" :style="{ color: theme.text }">{{ game.title }}</text>
                <text class="goals" :style="{ color: theme.muted }">{{ scope === 'all' ? platformLabel(game.platform) + ' · ' : '' }}{{ storyLine(game) }}</text>
                <text
                  v-if="countPhase(game.id) === 'failed'"
                  class="retry card-retry"
                  :style="{ color: theme.accent }"
                  @click.stop="retryCount(game.id)"
                >重试</text>
              </view>
            </view>
          </view>
        </view>
        <view v-else class="status">
          <text class="empty" :style="{ color: theme.text }">{{ emptyTitle }}</text>
          <text class="hint" :style="{ color: theme.muted }">{{ emptyHint }}</text>
          <text v-if="!sealedElsewhere" class="retry" :style="{ color: theme.accent }" @click="openLibrary">去游戏库</text>
        </view>
      </template>
    </view>
    <BackTop :distance="distance" @top="toTop" />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import BackTop from '../../components/BackTop.vue'
import { usePageOffset } from '../../composables/usePageOffset'
import { onLoad, onShow } from '@dcloudio/uni-app'
import SubNav from '../../components/SubNav.vue'
import SlidePick from '../../components/SlidePick.vue'
import { appearanceTheme } from '../../services/appearance'
import { albumStoryLine, groupArchive } from '../../services/archive-album'
import {
  journalCount,
  libraryError,
  listMyGames,
  listSealedGames,
  listShelfGames,
  platformLabel,
  libraryLoaded,
  reloadFromStorage,
} from '../../services/catalog'
import { setLibraryPlatform } from '../../services/library-theme'
import { PLATFORM_SCOPE_OPTIONS, parseScope } from '../../services/platform-scope'
import type { PlatformScope } from '../../services/platform-scope'
import { doneGoalCount, playedDayCount } from '../../services/play-summary'
import type { Game } from '../../types/catalog'

const { distance, toTop } = usePageOffset()
const theme = appearanceTheme
const screenStyle = computed(() => ({
  background: theme.value.pageBg,
  minHeight: '100vh',
  color: theme.value.text,
}))
const pickColors = computed(() => ({
  track: theme.value.tabBg,
  thumb: theme.value.tabActiveBg,
  active: theme.value.tabActiveText,
  muted: theme.value.muted,
  accent: theme.value.accent,
}))
const platformOptions = PLATFORM_SCOPE_OPTIONS
const scope = ref<PlatformScope>('all')
const games = ref<Game[]>([])
const ready = ref(false)
const stale = ref(false)
const loadError = ref('')
const failed = ref<Record<string, boolean>>({})
let ticket = 0

const groups = computed(() => groupArchive(games.value))
const sealedElsewhere = computed(() =>
  scope.value !== 'all' && listMyGames().some((game) => game.onShelf && game.platform !== scope.value),
)
const emptyTitle = computed(() => (sealedElsewhere.value ? '这个平台还没有封盘回忆' : '还没有封盘回忆'))
const emptyHint = computed(() =>
  sealedElsewhere.value ? '切到全部平台可以看见已经封盘的游戏' : '游戏封盘后，可在这里回看经历',
)
const counts = ref<Record<string, { phase: 'loading' | 'ok' | 'failed'; value: number | null; ticket: number }>>({})

function countPhase(id: string) {
  return counts.value[id]?.phase ?? 'loading'
}

function storyLine(game: Game) {
  const slot = counts.value[game.id]
  if (slot?.phase === 'ok' && slot.value != null) {
    const days = playedDayCount(game)
    if (days) return '游玩 ' + days + ' 天'
    if (slot.value) return slot.value + ' 条手账'
    if (doneGoalCount(game)) return doneGoalCount(game) + ' 项目标'
    return '暂无记录'
  }
  return albumStoryLine(playedDayCount(game), slot?.value ?? null, doneGoalCount(game), slot?.phase ?? 'loading')
}

function requestCount(id: string) {
  const prev = counts.value[id]
  const ticket = (prev?.ticket ?? 0) + 1
  counts.value = {
    ...counts.value,
    [id]: {
      phase: prev?.phase === 'ok' ? 'ok' : 'loading',
      value: prev?.phase === 'ok' ? prev.value : null,
      ticket,
    },
  }
  journalCount(id)
    .then((result) => {
      const current = counts.value[id]
      if (!current || current.ticket !== ticket) return
      counts.value = { ...counts.value, [id]: { phase: 'ok', value: result.entries, ticket } }
    })
    .catch(() => {
      const current = counts.value[id]
      if (!current || current.ticket !== ticket) return
      counts.value = { ...counts.value, [id]: { phase: 'failed', value: null, ticket } }
    })
}

function retryCount(id: string) {
  const slot = counts.value[id]
  if (slot?.phase === 'loading') return
  requestCount(id)
}

function markFailed(id: string) {
  failed.value = { ...failed.value, [id]: true }
}

function cachedShelf() {
  return scope.value === 'all' ? listSealedGames() : listShelfGames(scope.value)
}

function loadShelf() {
  games.value = cachedShelf()
  for (const id of games.value.map((game) => game.id)) requestCount(id)
}

async function refresh() {
  const mine = ++ticket
  if (libraryLoaded()) {
    ready.value = true
    games.value = cachedShelf()
  }
  const ok = await reloadFromStorage()
  if (mine !== ticket) return
  if (ok) {
    ready.value = true
    stale.value = false
    loadError.value = ''
    loadShelf()
    return
  }
  if (ready.value) {
    for (const game of games.value) {
      if (!counts.value[game.id]) requestCount(game.id)
    }
    stale.value = true
    return
  }
  loadError.value = libraryError() || '游戏库暂时没有连上'
}

function pickPlatform(value: string) {
  const next = parseScope(value)
  if (!next || next === scope.value) return
  scope.value = next
  if (next !== 'all') setLibraryPlatform(next)
  if (ready.value) loadShelf()
}

function openMemory(id: string) {
  uni.navigateTo({ url: `/pages/game/memory?id=${id}` })
}

function openLibrary() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/home/index' })
}

onLoad((query) => {
  const fromScope = parseScope(query?.scope)
  const fromPlatform = parseScope(query?.platform)
  if (fromScope) scope.value = fromScope
  else if (fromPlatform && fromPlatform !== 'all') scope.value = fromPlatform
  else if (!query?.scope && !query?.platform) scope.value = 'all'
  else scope.value = 'all'
})

onShow(() => {
  refresh()
})
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 28rpx 48rpx;
  box-sizing: border-box;
  overflow-x: hidden;
}
.status { margin-top: 80rpx; text-align: center; }
.error, .stale, .empty, .hint, .retry { display: block; }
.error, .stale { margin-top: 28rpx; font-size: 26rpx; line-height: 1.4; text-align: center; }
.retry { margin-top: 16rpx; font-size: 28rpx; font-weight: 700; text-align: center; }
.card-retry { text-align: left; margin-top: 8rpx; }
.empty { font-size: 32rpx; font-weight: 700; }
.hint { margin-top: 12rpx; font-size: 24rpx; line-height: 1.4; }
.year-block { margin-top: 40rpx; }
.year { display: flex; align-items: center; }
.year-title { flex-shrink: 0; font-size: 36rpx; font-weight: 700; }
.line { flex: 1; height: 1px; min-width: 24rpx; margin: 0 16rpx; opacity: 0.7; }
.year-count { flex-shrink: 0; font-size: 24rpx; }
.cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 28rpx 24rpx;
  margin-top: 20rpx;
}
.frame {
  position: relative;
  width: 100%;
  height: 0;
  padding-bottom: 145%;
  border-radius: 12rpx;
  overflow: hidden;
}
.cover, .missing {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 100%;
}
.missing {
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 50rpx;
  text-align: center;
  padding: 12rpx;
  box-sizing: border-box;
}
.title {
  display: -webkit-box;
  max-height: 70rpx;
  margin-top: 12rpx;
  overflow: hidden;
  font-size: 28rpx;
  font-weight: 600;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.goals {
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  display: block;
  margin-top: 4rpx;
  font-size: 24rpx;
}
</style>

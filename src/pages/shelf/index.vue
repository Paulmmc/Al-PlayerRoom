<template>
  <view class="screen" :style="screenStyle">
    <NavMenu title="归档室" current="shelf" />
    <view class="page" :class="motionClass">
      <SlidePick
        :options="platformOptions"
        :value="platform"
        v-bind="pickColors"
        @pick="pickPlatform"
      />
      <view v-if="!ready && !loadError" class="status">
        <text :style="{ color: theme.muted }">正在读取归档</text>
      </view>
      <view v-else-if="!ready" class="status">
        <text class="error" :style="{ color: theme.accent }">{{ loadError }}</text>
        <text class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
      </view>
      <template v-else>
        <text v-if="stale" class="stale" :style="{ color: theme.accent }">未能刷新，以下为上次读取的内容</text>
        <text v-if="stale" class="retry" :style="{ color: theme.accent }" @click="refresh">重试</text>
        <view class="head">
          <text class="collect" :style="{ color: theme.text }">我的游戏收藏</text>
          <text class="total" :style="{ color: theme.muted }">已归档 {{ games.length }} 款</text>
          <text class="hint" :style="{ color: theme.muted }">按最近封盘的年份整理</text>
        </view>
        <view v-if="groups.length">
          <view v-for="group in groups" :key="group.key" class="year-block">
            <view class="year">
              <text class="year-title" :style="{ color: theme.text }">{{ group.title }}</text>
              <view class="line" :style="{ background: theme.muted }" />
              <text class="year-count" :style="{ color: theme.muted }">{{ group.count }} 款</text>
            </view>
            <view class="cards">
              <view v-for="game in group.games" :key="game.id" class="card" @click="openGame(game.id)">
                <view class="frame" :style="{ background: theme.cardBg }">
                  <image
                    v-if="game.coverImage && !failed[game.id]"
                    class="cover"
                    :src="game.coverImage"
                    mode="aspectFit"
                    lazy-load
                    @error="markFailed(game.id)"
                  />
                  <view v-else class="missing">
                    <text :style="{ color: theme.muted }">封面暂不可用</text>
                  </view>
                </view>
                <text class="title" :style="{ color: theme.text }">{{ game.title }}</text>
                <text class="goals" :style="{ color: theme.muted }">达成目标 {{ goals(game) }}</text>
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
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import NavMenu from '../../components/NavMenu.vue'
import SlidePick from '../../components/SlidePick.vue'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import { appearanceTheme } from '../../services/appearance'
import { groupArchive } from '../../services/archive-album'
import {
  libraryError,
  listMyGames,
  listShelfGames,
  PLATFORM_LABELS,
  PLATFORMS,
  reloadFromStorage,
} from '../../services/catalog'
import { libraryPlatform, setLibraryPlatform } from '../../services/library-theme'
import { doneGoalCount } from '../../services/play-summary'
import { goRootPage } from '../../services/root-transition'
import type { Game, Platform } from '../../types/catalog'

const { motionClass } = useRootPageMotion()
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
const platformOptions = PLATFORMS.map((item) => ({ value: item, label: PLATFORM_LABELS[item] }))
const platform = libraryPlatform
const games = ref<Game[]>([])
const ready = ref(false)
const stale = ref(false)
const loadError = ref('')
const failed = ref<Record<string, boolean>>({})
let ticket = 0

const groups = computed(() => groupArchive(games.value))
const sealedElsewhere = computed(() =>
  listMyGames().some((game) => game.onShelf && game.platform !== platform.value),
)
const emptyTitle = computed(() => (sealedElsewhere.value ? '这个平台还没有归档的游戏' : '还没有归档的游戏'))
const emptyHint = computed(() =>
  sealedElsewhere.value ? '换一个平台可以看见已经封盘的游戏' : '在游戏详情中封盘后，会出现在这里',
)

function goals(game: Game) {
  return doneGoalCount(game)
}

function markFailed(id: string) {
  failed.value = { ...failed.value, [id]: true }
}

function loadShelf() {
  games.value = listShelfGames(platform.value)
}

async function refresh() {
  const mine = ++ticket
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
    stale.value = true
    return
  }
  loadError.value = libraryError() || '游戏库暂时没有连上'
}

function pickPlatform(value: string) {
  if (!PLATFORMS.includes(value as Platform)) return
  setLibraryPlatform(value as Platform)
  if (ready.value) loadShelf()
}

function openGame(id: string) {
  uni.navigateTo({ url: `/pages/game/detail?id=${id}` })
}

function openLibrary() {
  goRootPage('shelf', 'home', '/pages/home/index')
}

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
.empty { font-size: 32rpx; font-weight: 700; }
.hint { margin-top: 12rpx; font-size: 24rpx; line-height: 1.4; }
.head { margin-top: 32rpx; }
.collect { display: block; font-size: 40rpx; font-weight: 700; }
.total { display: block; margin-top: 8rpx; font-size: 26rpx; }
.head .hint { text-align: left; }
.year-block { margin-top: 40rpx; }
.year { display: flex; align-items: center; }
.year-title { flex-shrink: 0; font-size: 36rpx; font-weight: 700; }
.line { flex: 1; height: 1px; min-width: 24rpx; margin: 0 16rpx; opacity: 0.7; }
.year-count { flex-shrink: 0; font-size: 24rpx; }
.cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28rpx 24rpx;
  margin-top: 20rpx;
}
.frame {
  position: relative;
  width: 100%;
  height: 0;
  padding-bottom: 150%;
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
  font-size: 22rpx;
  text-align: center;
  padding: 12rpx;
  box-sizing: border-box;
}
.title {
  display: -webkit-box;
  height: 70rpx;
  margin-top: 12rpx;
  overflow: hidden;
  font-size: 28rpx;
  font-weight: 600;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.goals {
  display: block;
  margin-top: 4rpx;
  font-size: 24rpx;
}
</style>

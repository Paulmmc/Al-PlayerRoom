<template>
  <view class="screen" :style="screenStyle">
  <NavMenu :title="player?.name || '我的'" current="profile" />
  <view v-if="player" class="page" :class="motionClass">
    <view class="header">
      <view class="avatar" :style="{ backgroundColor: theme.accent }">
        <text class="avatar-text">{{ player.initial }}</text>
      </view>
      <text class="name">{{ player.name }}</text>
      <text class="bio">{{ player.bio }}</text>
      <text class="count">游戏库 · {{ totalCount }} 款</text>
      <view class="appearance-row" @click="openAppearance">
        <text>外观</text>
        <text>{{ appearanceTheme.name }}　›</text>
      </view>
    </view>
  </view>
  <view v-else class="page empty" :class="motionClass">
    <text class="empty-text">玩家不存在</text>
  </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import {
  CURRENT_PLAYER_ID,
  getMe,
  getPlayer,
  listMyGames,
  reloadFromStorage,
} from '../../services/catalog'
import type { Player } from '../../types/catalog'
import NavMenu from '../../components/NavMenu.vue'
import { libraryPlatform } from '../../services/library-theme'
import { appearanceTheme, openAppearance } from '../../services/appearance'
import { useRootPageMotion } from '../../composables/useRootPageMotion'

const { motionClass } = useRootPageMotion()
const player = ref<Player | undefined>()
const theme = appearanceTheme
const screenStyle = computed(() => ({
  background: theme.value.pageBg,
  minHeight: '100vh',
  '--page': theme.value.pageBg,
  '--card': theme.value.cardBg,
  '--text': theme.value.text,
  '--muted': theme.value.muted,
  '--accent': theme.value.accent,
  '--on-accent': theme.value.tabActiveText,
  '--line': theme.value.tabBg,
}))
const totalCount = ref(0)

async function refresh(id: string) {
  await reloadFromStorage()
  const resolvedId = id || CURRENT_PLAYER_ID
  player.value = getPlayer(resolvedId) ?? getMe()
  totalCount.value = listMyGames().length
}

let pageId = CURRENT_PLAYER_ID

onLoad((query) => {
  pageId = query?.id || CURRENT_PLAYER_ID
  refresh(pageId)
})

onShow(() => {
  refresh(pageId)
})

</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 32rpx 28rpx 48rpx;
  background: var(--page);
  box-sizing: border-box;
}

.header {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 36rpx;
}

.avatar {
  width: 120rpx;
  height: 120rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20rpx;
}

.avatar-text {
  color: var(--on-accent);
  font-size: 36rpx;
  font-weight: 700;
}

.name {
  color: var(--text);
  font-size: 36rpx;
  font-weight: 700;
  margin-bottom: 10rpx;
}

.bio {
  color: var(--muted);
  font-size: 26rpx;
  text-align: center;
  line-height: 1.5;
  padding: 0 24rpx;
  margin-bottom: 12rpx;
}

.count {
  color: var(--muted);
  font-size: 24rpx;
}

.appearance-row {
  width: 100%;
  margin-top: 20rpx;
  padding: 22rpx 8rpx;
  display: flex;
  justify-content: space-between;
  font-size: 28rpx;
}

.status-list {
  background: var(--card);
  border-radius: 16rpx;
  overflow: hidden;
}

.status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28rpx 32rpx;
  border-bottom: 1px solid var(--line);
}

.status-row:last-child {
  border-bottom: none;
}

.status-name {
  font-size: 30rpx;
  font-weight: 700;
}

.status-count {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 700;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 200rpx;
}

.empty-text {
  color: var(--muted);
  font-size: 28rpx;
}
</style>

<template>
  <view class="screen" :class="motionClass" :style="screenStyle">
  <SubNav title="设置" manual @back="leave" />
  <view v-if="player" class="page">
    <view class="header">
      <view class="avatar" :style="{ backgroundColor: theme.accent }">
        <text class="avatar-text">{{ player.initial }}</text>
      </view>
      <text class="name">{{ player.name }}</text>
      <text class="bio">{{ player.bio }}</text>
      <view class="appearance-row" @click="openAppearance">
        <text>外观</text>
        <text>{{ appearanceTheme.name }}　›</text>
      </view>
    </view>
  </view>
  <view v-else class="page empty">
    <text class="empty-text">玩家不存在</text>
  </view>
  </view>
  <AppearanceSheet />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBackPress, onLoad, onShow } from '@dcloudio/uni-app'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import {
  CURRENT_PLAYER_ID,
  getMe,
  getPlayer,
  reloadFromStorage,
} from '../../services/catalog'
import type { Player } from '../../types/catalog'
import SubNav from '../../components/SubNav.vue'
import AppearanceSheet from '../../components/AppearanceSheet.vue'
import { appearanceOpen, appearanceTheme, closeAppearance, openAppearance } from '../../services/appearance'
import { closeSettingsPage } from '../../services/root-transition'
const { motionClass } = useRootPageMotion('profile')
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
async function refresh(id: string) {
  await reloadFromStorage()
  const resolvedId = id || CURRENT_PLAYER_ID
  player.value = getPlayer(resolvedId) ?? getMe()
}

let pageId = CURRENT_PLAYER_ID

onLoad((query) => {
  pageId = query?.id || CURRENT_PLAYER_ID
  refresh(pageId)
})

onShow(() => {
  refresh(pageId)
})

function leave() {
  if (appearanceOpen.value) {
    closeAppearance()
    return
  }
  closeSettingsPage()
}

onBackPress(() => {
  leave()
  return true
})

</script>

<style scoped>
.page {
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
  color: var(--text);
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

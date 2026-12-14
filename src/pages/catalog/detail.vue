<template>
  <view class="page" :style="pageTheme">
    <view v-if="loading" class="hint">正在加载</view>
    <view v-else-if="failed" class="hint">
      <text>{{ failed }}</text>
      <button class="retry" @click="load()">重试</button>
      <button class="retry" @click="leave">返回</button>
    </view>
    <template v-else-if="edition">
      <view class="hero">
        <view class="hero-ratio">
          <image v-if="edition.coverImage && !broken" class="cover" :src="edition.coverImage" mode="aspectFit" @error="broken = true" />
          <view v-else class="cover fallback" :style="{ background: edition.coverColor }">
            <text>{{ edition.title.slice(0, 1) }}</text>
          </view>
        </view>
      </view>
      <text class="title">{{ edition.title }}</text>
      <text class="meta">{{ labels[edition.platform] }}</text>
      <text class="tags">{{ edition.tags.join(' · ') }}</text>
      <text class="label">游戏介绍</text>
      <text class="summary">{{ edition.summary.trim() || '暂无介绍' }}</text>
      <view class="spacer" />
      <view class="bar dock">
        <button v-if="edition.status === 'archived' && !edition.owned" class="action" disabled>该版本暂不可加入</button>
        <button v-else-if="edition.owned" class="action" :class="{ 'pr-pop': joined }" @click="openMine">✓ 查看我的游戏</button>
        <button v-else class="action" :disabled="joining" @click="join">{{ joining ? '加入中' : '加入我的游戏库' }}</button>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { useCue } from '../../composables/useMotion'
const { cue: joined, play: joinedNow } = useCue()
import { computed, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { getEdition, joinEdition } from '../../services/catalog'
import { applyLibraryNav, libraryPlatform } from '../../services/library-theme'
import { appearanceTheme } from '../../services/appearance'
import type { CatalogEdition, Platform } from '../../types/catalog'
import { PLATFORM_LABELS, PLATFORMS } from '../../types/catalog'

const labels = PLATFORM_LABELS
const editionId = ref('')
const platform = ref<Platform>('switch')
const edition = ref<CatalogEdition | null>(null)
const loading = ref(true)
const failed = ref('')
const joining = ref(false)
const broken = ref(false)
let alive = true

const theme = appearanceTheme
const pageTheme = computed(() => ({ background: theme.value.pageBg, color: theme.value.text }))

onLoad((query) => {
  editionId.value = String(query?.editionId || '')
  const value = String(query?.platform || '')
  if (PLATFORMS.includes(value as Platform)) platform.value = value as Platform
  applyLibraryNav('游戏介绍')
  load()
})

onShow(() => {
  applyLibraryNav('游戏介绍')
  if (edition.value) load(false)
})

onUnload(() => { alive = false })

async function load(initial = true) {
  if (!editionId.value) {
    failed.value = '没有这款游戏'
    loading.value = false
    return
  }
  if (initial) loading.value = true
  failed.value = ''
  try {
    const next = await getEdition(editionId.value)
    if (!alive) return
    edition.value = next
    platform.value = next.platform
  } catch (error) {
    if (!alive) return
    const code = (error as { code?: string }).code
    failed.value = code === 'not_found' ? '没有这款游戏' : '资料库暂时没有连上'
    if (initial) edition.value = null
  } finally {
    if (alive) loading.value = false
  }
}

async function join() {
  if (!edition.value || joining.value || edition.value.owned) return
  joining.value = true
  try {
    const result = await joinEdition(edition.value.editionId)
    if (!alive) return
    edition.value.owned = true
    joinedNow(edition.value.editionId)
    edition.value.userGameId = result.game.id
    if (result.status === 'restored') uni.showToast({ title: '已恢复，手账和排期还在', icon: 'none' })
  } catch {
    if (alive) uni.showToast({ title: '加入失败', icon: 'none' })
  } finally {
    joining.value = false
  }
}

function openMine() {
  const id = edition.value?.userGameId
  if (!id) {
    load(false)
    return
  }
  uni.navigateTo({ url: `/pages/game/detail?id=${id}` })
}

function leave() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.redirectTo({ url: `/pages/catalog/index?platform=${platform.value}` })
}
</script>

<style scoped>
.page { min-height: 100vh; padding: 28rpx 28rpx 160rpx; box-sizing: border-box; }
.hero { width: 400rpx; max-width: 100%; margin: 0 auto; }
.hero-ratio {
  position: relative;
  width: 100%;
  height: 0;
  padding-top: 150%;
  border-radius: 16rpx;
  overflow: hidden;
  background: rgba(0,0,0,.12);
}
.cover, .fallback { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.fallback { display: flex; align-items: center; justify-content: center; font-size: 64rpx; }
.title { display: block; margin-top: 24rpx; font-size: 40rpx; font-weight: 700; line-height: 1.35; }
.meta, .tags, .label, .summary, .hint { display: block; }
.meta, .tags { margin-top: 10rpx; opacity: .72; font-size: 26rpx; }
.label { margin-top: 28rpx; font-size: 28rpx; font-weight: 650; }
.summary { margin-top: 12rpx; font-size: 28rpx; line-height: 1.6; white-space: pre-line; }
.bar.dock {
  position: fixed; left: 0; right: 0; bottom: 0; padding: 16rpx 28rpx calc(16rpx + env(safe-area-inset-bottom));
  background: inherit;
}
.action { width: 100%; }
.hint { text-align: center; margin-top: 80rpx; }
</style>

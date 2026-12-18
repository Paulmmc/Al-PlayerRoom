<template>
  <view class="page" :style="{ background: theme.pageBg, color: theme.text }">
    <view class="bar-slot" :style="{ height: (statusBar + 44) + 'px' }">
    <view class="bar pr-topbar" :style="{ paddingTop: statusBar + 'px', background: theme.navBg, color: navColor }">
      <text class="side" @click="leave">返回</text>
      <text class="title">月度回顾</text>
      <text class="side"></text>
    </view>
    </view>
    <view class="body">
      <view class="nav">
        <text @click="move(-1)">上月</text>
        <text class="month">{{ monthTitle(month) }}</text>
        <text :style="{ opacity: month >= current ? 0.35 : 1 }" @click="move(1)">下月</text>
      </view>
      <view class="banner" :style="{ background: theme.nestBg }">
        <text class="scope" :style="{ color: theme.muted }">全游戏月度回顾</text>
        <text class="banner-title">这个月，留下了这些冒险</text>
      </view>
      <view v-if="error" class="empty">{{ error }}</view>
      <template v-else-if="review">
        <view class="stats" :style="{ background: theme.cardBg }">
          <view class="stat">
            <text class="num">{{ review.entries }}</text>
            <text class="label" :style="{ color: theme.muted }">条记录</text>
          </view>
          <view class="rule" :style="{ background: theme.muted }" />
          <view class="stat">
            <text class="num">{{ review.games }}</text>
            <text class="label" :style="{ color: theme.muted }">款游戏</text>
          </view>
          <view class="rule" :style="{ background: theme.muted }" />
          <view class="stat">
            <text class="num">{{ review.featured }}</text>
            <text class="label" :style="{ color: theme.muted }">条喜爱</text>
          </view>
        </view>
        <view v-if="review.covers.length" class="covers">
          <view v-for="cover in review.covers" :key="cover.userGameId" class="cover-item">
            <image class="cover" :src="cover.coverImage" mode="aspectFill" />
            <text class="cover-name">{{ cover.title }}</text>
          </view>
        </view>
        <text v-if="!review.entries" class="empty">这个月还没有手账</text>
        <text v-else class="scope" :style="{ color: theme.muted }">{{ review.usingRecent ? '最近记录' : '喜爱记录' }}</text>
        <text v-if="!review.entries" class="link" :style="{ color: theme.accent }" @click="write">写补记</text>
        <JournalCard
          v-for="item in review.items"
          :key="item.id"
          compact
          :item="item"
          @open="openItem(item.id)"
          @menu="menu(item)"
          @preview="preview(item, $event)"
        />
        <view v-if="review.entries" class="share" :style="{ background: theme.accent, color: theme.tabActiveText }" @click="share = true">生成月度分享卡</view>
        <text v-if="review.entries" class="share-note" :style="{ color: theme.muted }">预览后选择内容，保存为图片</text>
      </template>
      <text v-else class="empty" :style="{ color: theme.muted }">正在读取</text>
    </view>
    <ShareCard
      v-if="share && review"
      mode="month"
      :title="monthTitle(month)"
      :date="monthTitle(month)"
      text=""
      :images="[]"
      :stats="{ entries: review.entries, games: review.games, featured: review.featured }"
      :covers="review.covers"
      @close="share = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import JournalCard from '../../components/JournalCard.vue'
import ShareCard from '../../components/ShareCard.vue'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import { appearanceTheme } from '../../services/appearance'
import { deleteJournal, journalReview, patchJournal } from '../../services/catalog'
import { monthTitle, shanghaiToday, shiftMonth } from '../../services/journal-date'
import { journalState, openJournalMenu } from '../../services/journal-state'
import type { JournalRecord, JournalReview } from '../../types/catalog'

const theme = appearanceTheme
const navColor = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))
const statusBar = ref(0)
const month = ref(shanghaiToday().slice(0, 7))
const current = shanghaiToday().slice(0, 7)
const review = ref<JournalReview | null>(null)
const error = ref('')
const share = ref(false)

try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

onLoad((query) => {
  if (typeof query?.month === 'string' && /^\d{4}-\d{2}$/.test(query.month) && query.month <= current) month.value = query.month
})

onShow(() => {
  void load()
})

async function load() {
  error.value = ''
  try {
    review.value = await journalReview(month.value)
  } catch (reason) {
    review.value = null
    error.value = (reason as ApiFailure).message || '回顾暂时没有连上'
  }
}

function move(delta: number) {
  const next = shiftMonth(month.value, delta)
  if (next > current) return
  month.value = next
  share.value = false
  void load()
}

function leave() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/journal/index' })
}

function write() {
  uni.navigateTo({ url: '/pages/journal/edit' })
}
function openItem(id: string) {
  uni.navigateTo({ url: `/pages/journal/detail?id=${id}` })
}
function preview(item: JournalRecord, index: number) {
  uni.previewImage({ urls: item.images.map((image) => mediaUrl(image.url)), current: index })
}
function menu(item: JournalRecord) {
  openJournalMenu(item.featured, {
    edit: () => uni.navigateTo({ url: `/pages/journal/edit?id=${item.id}` }),
    feature: () => void feature(item),
    remove: () => remove(item),
  })
}
async function feature(item: JournalRecord) {
  try {
    await patchJournal(item.id, { featured: !item.featured, version: item.version })
    journalState.dirty = true
    await load()
  } catch (reason) {
    uni.showToast({ title: (reason as ApiFailure).message || '没有保存', icon: 'none' })
  }
}
function remove(item: JournalRecord) {
  uni.showModal({
    title: '删除这条手账？',
    content: '游戏和排期不会删除',
    confirmColor: '#e60012',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteJournal(item.id, item.version)
        journalState.dirty = true
        await load()
      } catch (reason) {
        uni.showToast({ title: (reason as ApiFailure).message || '删除失败', icon: 'none' })
      }
    },
  })
}
</script>

<style scoped>
.page { min-height: 100vh; }
.bar, .nav, .stats { display: flex; align-items: center; }
.bar { height: 44px; box-sizing: content-box; }
.side { width: 120rpx; padding-left: 24rpx; font-size: 28rpx; }
.title { flex: 1; text-align: center; font-size: 32rpx; font-weight: 700; }
.body { padding: 24rpx 28rpx 80rpx; }
.nav { justify-content: space-between; font-size: 28rpx; }
.month { font-size: 36rpx; font-weight: 700; }
.banner { margin-top: 20rpx; padding: 28rpx; border-radius: 20rpx; }
.banner-title { display: block; margin-top: 8rpx; font-size: 36rpx; font-weight: 700; }
.scope, .empty, .link, .share-note { display: block; margin-top: 12rpx; font-size: 24rpx; }
.stats { margin-top: 16rpx; border-radius: 20rpx; padding: 20rpx 8rpx; }
.stat { flex: 1; text-align: center; }
.num, .label, .cover-name { display: block; }
.num { font-size: 40rpx; font-weight: 700; }
.label, .cover-name { font-size: 22rpx; margin-top: 4rpx; }
.rule { width: 2rpx; height: 48rpx; opacity: 0.35; }
.covers { display: flex; gap: 12rpx; margin-top: 16rpx; }
.cover-item { width: 140rpx; }
.cover { width: 140rpx; height: 200rpx; border-radius: 12rpx; }
.cover-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.share { margin-top: 24rpx; min-height: 80rpx; line-height: 80rpx; text-align: center; border-radius: 16rpx; font-size: 30rpx; font-weight: 700; }
.share-note { text-align: center; }
</style>

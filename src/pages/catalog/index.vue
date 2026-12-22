<template>
  <view class="page" :style="pageTheme">
    <view class="search-row">
      <input
        class="search"
        type="text"
        v-model="keyword"
        placeholder="搜索游戏名称"
        placeholder-class="placeholder"
        confirm-type="search"
        @input="queueSearch"
        @confirm="searchNow(true)" maxlength="120"
      />
      <text v-if="keyword" class="clear" @click="clearKeyword">清空</text>
    </view>
    <SlidePick :options="platformOptions" :value="scope" v-bind="pickColors" @pick="setScope" />
    <view v-if="loading && !items.length" class="hint">正在加载</view>
    <view v-else-if="failed && !items.length" class="hint">
      <text>资料库暂时没有连上</text>
      <button class="retry" @click="searchNow(true)">重试</button>
    </view>
    <view v-else-if="ready && !items.length" class="hint">{{ emptyText }}</view>
    <view v-else class="grid">
      <view v-for="item in items" :key="item.editionId" class="card">
        <view class="cover-wrap" @click="openEdition(item)">
          <image v-if="item.coverImage && !broken[item.editionId]" class="cover" :src="item.coverImage" mode="aspectFit" @error="broken[item.editionId] = true" />
          <view v-else class="cover fallback" :style="{ background: item.coverColor }">
            <text>{{ item.title.slice(0, 1) }}</text>
          </view>
        </view>
        <text class="name" @click="openEdition(item)">{{ item.title }}</text>
        <view class="foot">
          <text class="platform">{{ labels[item.platform] }}</text>
          <button class="join" :class="{ 'pr-pop': joined === item.editionId }" :disabled="item.owned || joining === item.editionId" @click.stop="join(item)">
            {{ item.owned ? '✓ 已加入' : joining === item.editionId ? '加入中' : '＋ 加入' }}
          </button>
        </view>
      </view>
    </view>
    <button v-if="nextCursor" class="more" :disabled="loading" @click="loadMore">{{ moreFailed ? '加载失败，重试' : '加载更多' }}</button>
    <text v-else-if="ready && items.length" class="end">已经到底了</text>
    <BackTop :distance="distance" @top="toTop" />
  </view>
</template>

<script setup lang="ts">
import { useCue } from '../../composables/useMotion'
const { cue: joined, play: joinedNow } = useCue()
import { computed, reactive, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import BackTop from '../../components/BackTop.vue'
import { usePageOffset } from '../../composables/usePageOffset'
import SlidePick from '../../components/SlidePick.vue'
import { joinEdition, searchCatalog } from '../../services/catalog'
import { applyLibraryNav, setLibraryPlatform } from '../../services/library-theme'
import { PLATFORM_SCOPE_OPTIONS, parseScope } from '../../services/platform-scope'
import type { PlatformScope } from '../../services/platform-scope'
import { appearanceTheme } from '../../services/appearance'
import type { CatalogEdition } from '../../types/catalog'
import { PLATFORM_LABELS } from '../../types/catalog'

const { distance, toTop } = usePageOffset()
const labels = PLATFORM_LABELS
const platformOptions = PLATFORM_SCOPE_OPTIONS
const scope = ref<PlatformScope>('all')
const keyword = ref('')
const items = ref<CatalogEdition[]>([])
const nextCursor = ref<string | null>(null)
const loading = ref(false)
const failed = ref(false)
const moreFailed = ref(false)
const ready = ref(false)
const joining = ref('')
const broken = reactive<Record<string, boolean>>({})
const scrollTop = ref(0)
let requestId = 0
let debounce: ReturnType<typeof setTimeout> | undefined
let shown = false

const theme = appearanceTheme
const pageTheme = computed(() => ({
  background: theme.value.pageBg,
  color: theme.value.text,
}))
const pickColors = computed(() => ({
  track: theme.value.tabBg,
  thumb: theme.value.tabActiveBg,
  active: theme.value.tabActiveText,
  muted: theme.value.muted,
  accent: theme.value.accent,
}))

onLoad((query) => {
  const fromScope = parseScope(query?.scope)
  const fromPlatform = parseScope(query?.platform)
  if (fromScope) scope.value = fromScope
  else if (fromPlatform) scope.value = fromPlatform
  else scope.value = 'all'
  applyLibraryNav('添加游戏')
})

onShow(() => {
  applyLibraryNav('添加游戏')
  if (!shown) {
    shown = true
    searchNow()
    return
  }
  refreshOwned()
})

function queueSearch() {
  if (debounce) clearTimeout(debounce)
  ++requestId
  debounce = setTimeout(() => searchNow(), 300)
}

function clearKeyword() {
  keyword.value = ''
  searchNow()
}

function catalogPlatform() {
  return scope.value === 'all' ? undefined : scope.value
}

function setScope(value: string) {
  const next = parseScope(value)
  if (!next || next === scope.value) return
  scope.value = next
  if (next !== 'all') setLibraryPlatform(next)
  items.value = []
  nextCursor.value = null
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
  searchNow()
}

const emptyText = ref('')
const messages: Record<string,string> = {
  queued: '本地暂无匹配，正在查找',
  review: '已找到候选，待核对',
  unavailable: '外部资料暂时不可用',
  empty: '没有找到这款游戏',
}
onUnload(() => {
  ++requestId
  if (debounce) clearTimeout(debounce)
})

async function searchNow(discover = false, polls = 0) {
  if (debounce) clearTimeout(debounce)
  const id = ++requestId
  loading.value = true
  failed.value = false
  moreFailed.value = false
  try {
    const page = await searchCatalog(catalogPlatform(), keyword.value, undefined, discover)
    if (id !== requestId) return
    emptyText.value = messages[page.discovery || ''] || (keyword.value.trim() ? '本地暂无匹配，按搜索键继续查找' : '暂无游戏')
    if (page.discovery === 'queued' && polls < 4) {
      debounce = setTimeout(() => searchNow(true, polls + 1), 2000)
    }
    items.value = page.items
    nextCursor.value = page.nextCursor
    ready.value = true
  } catch {
    if (id !== requestId) return
    failed.value = true
    items.value = []
    nextCursor.value = null
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function loadMore() {
  if (!nextCursor.value || loading.value) return
  const id = requestId
  const cursor = nextCursor.value
  loading.value = true
  moreFailed.value = false
  try {
    const page = await searchCatalog(catalogPlatform(), keyword.value, cursor)
    if (id !== requestId) return
    items.value = [...items.value, ...page.items]
    nextCursor.value = page.nextCursor
  } catch {
    if (id === requestId) moreFailed.value = true
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function refreshOwned() {
  const id = ++requestId
  const wanted = Math.max(items.value.length, 20)
  const collected: CatalogEdition[] = []
  let cursor: string | undefined
  try {
    while (collected.length < wanted) {
      const page = await searchCatalog(catalogPlatform(), keyword.value, cursor)
      if (id !== requestId) return
      collected.push(...page.items)
      if (!page.nextCursor) {
        nextCursor.value = null
        break
      }
      cursor = page.nextCursor
      nextCursor.value = page.nextCursor
    }
    items.value = collected
    ready.value = true
    failed.value = false
  } catch {
    uni.showToast({ title: '刷新失败', icon: 'none' })
  }
}

async function join(item: CatalogEdition) {
  if (item.owned || joining.value) return
  joining.value = item.editionId
  try {
    const result = await joinEdition(item.editionId)
    const current = items.value.find((row) => row.editionId === item.editionId)
    if (current) {
      current.owned = true
      joinedNow(item.editionId)
      current.userGameId = result.game.id
    }
    if (result.status === 'restored') uni.showToast({ title: '已恢复，手账和排期还在', icon: 'none' })
  } catch {
    uni.showToast({ title: '加入失败', icon: 'none' })
  } finally {
    joining.value = ''
  }
}

function openEdition(item: CatalogEdition) {
  uni.navigateTo({ url: `/pages/catalog/detail?editionId=${item.editionId}&platform=${item.platform}` })
}
</script>

<style scoped>
.page { min-height: 100vh; padding: 24rpx 24rpx 48rpx; box-sizing: border-box; }
.search-row { display: flex; align-items: center; gap: 16rpx; margin-bottom: 20rpx; }
.search { flex: 1; height: 72rpx; padding: 0 20rpx; border-radius: 12rpx; background: var(--field, rgba(255,255,255,.08)); color: inherit; }
.clear, .platform, .end, .hint { color: inherit; opacity: .72; font-size: 24rpx; }
.grid { display: flex; flex-wrap: wrap; gap: 16rpx; margin-top: 20rpx; }
.card { width: calc(50% - 8rpx); display: flex; flex-direction: column; }
.cover-wrap {
  position: relative;
  width: 100%;
  height: 0;
  padding-top: 150%;
  border-radius: 12rpx;
  overflow: hidden;
  background: rgba(0,0,0,.12);
}
.cover, .fallback { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.fallback { display: flex; align-items: center; justify-content: center; font-size: 40rpx; }
.name {
  height: 72rpx; margin-top: 10rpx; font-size: 26rpx; line-height: 36rpx; font-weight: 650;
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.foot { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; margin-top: 8rpx; }
.join { margin: 0; padding: 0 12rpx; height: 52rpx; line-height: 52rpx; font-size: 22rpx; }
.more, .retry { margin-top: 24rpx; }
.end, .hint { display: block; text-align: center; margin-top: 28rpx; }
</style>

<template>
  <view class="page" :style="{ background: theme.pageBg, color: theme.text }">
    <view class="bar-slot" :style="{ height: (statusBar + 44) + 'px' }">
    <view class="bar pr-topbar" :style="{ paddingTop: statusBar + 'px', background: theme.navBg, color: navColor }">
      <text class="side" @click="requestClose">取消</text>
      <text class="title">{{ entryId ? '编辑手账' : '记一笔' }}</text>
      <view class="side right">
        <view class="save" :style="saveStyle" @click="save">{{ saving ? '保存中' : '保存' }}</view>
      </view>
    </view>
    </view>
    <view v-if="blocked" class="blocked">
      <text>{{ blocked }}</text>
      <text class="link" :style="{ color: theme.accent }" @click="leave">返回</text>
    </view>
    <view v-else-if="choosing" class="body">
      <text class="back" :style="{ color: theme.accent }" @click="choosing = false">‹ 返回</text>
      <input v-model="gameQuery" class="field" placeholder="搜索游戏名称" :style="{ color: theme.text, background: theme.cardBg }" />
      <view v-for="game in visibleGames" :key="game.id" class="game" :style="{ background: theme.cardBg }" @click="selectGame(game.id)">
        <image class="cover" :src="game.coverImage" mode="aspectFill" />
        <view>
          <text class="name">{{ game.title }}</text>
          <text class="muted" :style="{ color: theme.muted }">{{ platformLabel(game.platform) }}</text>
        </view>
      </view>
      <text v-if="!visibleGames.length" class="muted" :style="{ color: theme.muted }">个人库里没有可写的游戏</text>
    </view>
    <view v-else class="body">
      <view class="game" :style="{ background: theme.nestBg }" @click="changeGame">
        <image v-if="selected" class="cover" :src="selected.coverImage" mode="aspectFill" />
        <view class="grow">
          <text class="name">{{ selected ? selected.title : '选择游戏' }}</text>
          <text v-if="selected" class="muted" :style="{ color: theme.muted }">{{ platformLabel(selected.platform) }}</text>
        </view>
        <text v-if="!entryId" :style="{ color: theme.muted }">更换　›</text>
      </view>
      <picker mode="date" :value="entryDate" :end="today" :disabled="saving" @change="entryDate = $event.detail.value">
        <view class="field date" :style="{ background: theme.cardBg }">
          <text class="date-label" :style="{ color: theme.muted }">日期</text>
          <text class="date-value">{{ journalDateLabel(entryDate) }}</text>
          <text class="caret" :style="{ color: theme.muted }">›</text>
        </view>
      </picker>
      <view class="kinds">
        <text
          v-for="item in kinds"
          :key="item.id"
          class="chip"
          :style="kind === item.id ? { background: theme.tabActiveBg, color: theme.tabActiveText } : { background: theme.tabBg, color: theme.text }"
          @click="kind = item.id"
        >{{ item.label }}</text>
      </view>
      <view class="editor" :style="{ background: theme.cardBg }">
        <textarea
          v-model="text"
          class="text"
          :disabled="saving"
          placeholder="写今天玩到哪了"
          :style="{ color: theme.text }"
        />
        <text class="count" :style="{ color: theme.muted }">{{ points }}/1000</text>
      </view>
      <view class="photo-head">
        <text>图片 {{ images.length }}/3</text>
        <text class="muted" :style="{ color: theme.muted }">最多 3 张，可删除后重选</text>
      </view>
      <view class="photos">
        <view v-for="(image, index) in images" :key="image.local + image.assetId" class="photo">
          <image class="shot" :src="image.local || mediaUrl(image.url)" mode="aspectFill" @error="imageFailed(index)" />
          <text v-if="image.status === 'uploading'" class="badge">上传中</text>
          <text v-else-if="image.status === 'failed'" class="badge" @click="retry(index)">{{ image.error || '重试' }}</text>
          <text class="remove" aria-label="移除图片" @click="removeImage(index)">×</text>
        </view>
        <view v-if="images.length < 3" class="photo add" :style="{ color: theme.muted }" @click="pickImages">＋</view>
      </view>
      <text v-if="draftLabel" class="draft" :style="{ color: draftState === 'failed' ? '#e85a5a' : theme.muted }">{{ draftLabel }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBackPress, onHide, onLoad, onUnload } from '@dcloudio/uni-app'
import { mediaUrl } from '../../services/api'
import type { ApiFailure } from '../../services/api'
import { appearanceTheme } from '../../services/appearance'
import { isSealed, openGames, sealedJournalMessage } from '../../services/seal'
import { createJournal, getJournal, listMyGames, patchJournal, platformLabel, reloadFromStorage } from '../../services/catalog'
import { JOURNAL_KINDS, countPoints, journalDateLabel, shanghaiToday } from '../../services/journal-date'
import { clearJournalDraft, journalState, readJournalDraft, writeJournalDraft } from '../../services/journal-state'
import { sessionGeneration } from '../../services/session'
import { prepareImage, uploadJournalImage } from '../../services/journal-upload'
import type { JournalKind } from '../../types/catalog'

type LocalImage = {
  local: string
  assetId: string
  url: string
  status: 'uploading' | 'done' | 'failed'
  error: string
}

const theme = appearanceTheme
const navColor = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))
const kinds = JOURNAL_KINDS
const statusBar = ref(0)
const entryId = ref('')
const presetGame = ref('')
const gameId = ref('')
const entryDate = ref(shanghaiToday())
const kind = ref<JournalKind>('note')
const text = ref('')
const images = ref<LocalImage[]>([])
const version = ref(0)
const choosing = ref(false)
const gameQuery = ref('')
const saving = ref(false)
const draftState = ref<'idle' | 'pending' | 'saved' | 'failed'>('idle')
const blocked = ref('')
const ready = ref(false)
const today = shanghaiToday()
let timer: ReturnType<typeof setTimeout> | null = null
let saveKey = ''
let saveSnapshot = ''
let alive = true
let baseline = ''

try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

const points = computed(() => countPoints(text.value))
const canSave = computed(() => {
  if (saving.value || blocked.value || choosing.value || !gameId.value || isSealed(selected.value)) return false
  if (images.value.some((image) => image.status !== 'done')) return false
  const body = text.value.replace(/^\s+|\s+$/g, '')
  return Boolean(body || images.value.length)
})
const saveStyle = computed(() => (
  canSave.value
    ? { background: theme.value.accent, color: theme.value.tabActiveText }
    : { background: theme.value.tabBg, color: theme.value.muted }
))
const draftLabel = computed(() => {
  if (draftState.value === 'pending') return '正在保存草稿'
  if (draftState.value === 'saved') return '草稿已保存'
  if (draftState.value === 'failed') return '草稿未保存'
  return ''
})
const games = computed(() => listMyGames())
const writableGames = computed(() => openGames(games.value))
const visibleGames = computed(() => {
  const query = gameQuery.value.trim().toLowerCase()
  return writableGames.value.filter((game) => !query || game.title.toLowerCase().includes(query))
})
const selected = computed(() => games.value.find((game) => game.id === gameId.value))

watch(text, (value) => {
  const chars = Array.from(value)
  if (chars.length > 1000) text.value = chars.slice(0, 1000).join('')
})

watch([gameId, entryDate, kind, text, images], () => scheduleDraft(), { deep: true })

onLoad((query) => {
  entryId.value = typeof query?.id === 'string' ? query.id : ''
  presetGame.value = typeof query?.userGameId === 'string' ? query.userGameId : ''
  void boot()
})

onHide(() => flushDraft())
onUnload(() => {
  alive = false
  flushDraft()
})
onBackPress((event) => {
  if (event?.from === 'navigateBack') return false
  requestClose()
  return true
})

async function boot() {
  const loaded = await reloadFromStorage()
  if (!alive) return
  if (!loaded && !listMyGames().length) {
    blocked.value = '游戏库暂时没有连上'
    return
  }
  if (entryId.value) {
    try {
      const entry = await getJournal(entryId.value)
      if (!alive) return
      if (!entry.editable) {
        blocked.value = '游戏已移出个人库'
        return
      }
      gameId.value = entry.game.userGameId
      if (games.value.find((game) => game.id === gameId.value)?.onShelf) {
        blocked.value = sealedJournalMessage
        return
      }
      entryDate.value = entry.entryDate
      kind.value = entry.kind
      text.value = entry.text
      version.value = entry.version
      images.value = entry.images.map((image) => ({
        local: '',
        assetId: image.assetId,
        url: image.url,
        status: 'done',
        error: '',
      }))
    } catch (error) {
      blocked.value = (error as ApiFailure).message || '没有这条手账'
      return
    }
  } else if (presetGame.value && writableGames.value.some((game) => game.id === presetGame.value)) {
    gameId.value = presetGame.value
  } else if (presetGame.value && games.value.some((game) => game.id === presetGame.value)) {
    blocked.value = sealedJournalMessage
    return
  } else if (presetGame.value) {
    uni.showToast({ title: '这款游戏已不在库里，请重新选择', icon: 'none' })
  }
  baseline = snapshot()
  ready.value = true
  const draft = readJournalDraft(entryId.value)
  if (!draft || draftSnapshot(draft) === baseline) return
  const changed = draft.version !== undefined && version.value && draft.version !== version.value
  uni.showModal({
    title: changed ? '手账已在别处改过' : '继续上次的草稿？',
    content: changed ? '草稿还在。继续会留下草稿，载入会用服务器上的内容。' : '可以接着写，也可以丢掉这份草稿。',
    confirmText: changed ? '继续草稿' : '继续',
    cancelText: changed ? '载入服务器' : '放弃',
    success: (res) => {
      if (res.confirm) applyDraft(draft)
      else clearJournalDraft(entryId.value)
    },
  })
}

function draftSnapshot(draft: { userGameId: string; entryDate: string; kind: string; text: string; assetIds: string[] }) {
  return JSON.stringify({
    userGameId: draft.userGameId,
    entryDate: draft.entryDate,
    kind: draft.kind,
    text: draft.text,
    assetIds: draft.assetIds,
  })
}

function snapshot() {
  return JSON.stringify({
    userGameId: gameId.value,
    entryDate: entryDate.value,
    kind: kind.value,
    text: text.value,
    assetIds: images.value.filter((image) => image.status === 'done' && image.assetId).map((image) => image.assetId),
  })
}

function applyDraft(draft: NonNullable<ReturnType<typeof readJournalDraft>>) {
  gameId.value = entryId.value ? gameId.value : draft.userGameId
  entryDate.value = draft.entryDate || entryDate.value
  if (kinds.some((item) => item.id === draft.kind)) kind.value = draft.kind as JournalKind
  text.value = draft.text
  images.value = draft.assetIds.map((assetId) => ({
    local: '',
    assetId,
    url: `/me/assets/${assetId}/content`,
    status: 'done',
    error: '',
  }))
}

function scheduleDraft() {
  if (!ready.value || saving.value) return
  if (snapshot() === baseline) {
    draftState.value = 'idle'
    return
  }
  draftState.value = 'pending'
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => flushDraft(), 500)
}

const editSession = sessionGeneration()
function flushDraft() {
  if (editSession !== sessionGeneration()) return
  if (!ready.value || saving.value) return
  if (snapshot() === baseline) {
    draftState.value = 'idle'
    return
  }
  const ok = writeJournalDraft(entryId.value, {
    userGameId: gameId.value,
    entryDate: entryDate.value,
    kind: kind.value,
    text: text.value,
    assetIds: images.value.filter((image) => image.status === 'done' && image.assetId).map((image) => image.assetId),
    version: version.value || undefined,
    updatedAt: Date.now(),
  })
  draftState.value = ok ? 'saved' : 'failed'
  if (!ok) uni.showToast({ title: '草稿未保存', icon: 'none' })
}

function selectGame(id: string) {
  if (saving.value || entryId.value) return
  gameId.value = id
  choosing.value = false
}

function changeGame() {
  if (entryId.value || saving.value) return
  choosing.value = true
}

function imageFailed(index: number) {
  const image = images.value[index]
  if (!image || image.local) return
  image.status = 'failed'
  image.error = '草稿图片已失效，请重新选择'
}

async function addPath(path: string) {
  const image: LocalImage = { local: path, assetId: '', url: '', status: 'uploading', error: '' }
  images.value = [...images.value, image]
  try {
    const prepared = await prepareImage(path)
    if (editSession !== sessionGeneration()) return
    image.local = prepared
    const asset = await uploadJournalImage(prepared)
    image.assetId = asset.id
    image.url = asset.url
    image.status = 'done'
  } catch (error) {
    image.status = 'failed'
    image.error = error instanceof Error ? error.message : '上传失败'
  }
}

function pickImages() {
  if (saving.value) return
  uni.chooseImage({
    count: 3 - images.value.length,
    sizeType: ['compressed', 'original'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const paths = Array.isArray(res.tempFilePaths) ? res.tempFilePaths : [res.tempFilePaths]
      paths.forEach((path) => {
        if (path && images.value.length < 3) void addPath(path)
      })
    },
  })
}

function retry(index: number) {
  const image = images.value[index]
  if (!image?.local) {
    images.value.splice(index, 1)
    return
  }
  image.status = 'uploading'
  image.error = ''
  void uploadJournalImage(image.local).then((asset) => {
    image.assetId = asset.id
    image.url = asset.url
    image.status = 'done'
  }).catch((error: Error) => {
    image.status = 'failed'
    image.error = error.message || '上传失败'
  })
}

function removeImage(index: number) {
  if (saving.value) return
  images.value.splice(index, 1)
}

function requestClose() {
  if (saving.value) return
  if (choosing.value) {
    choosing.value = false
    return
  }
  if (!ready.value || snapshot() === baseline) {
    leave()
    return
  }
  uni.showActionSheet({
    itemList: ['保存草稿并返回', '放弃草稿'],
    success: (res) => {
      if (res.tapIndex === 0) {
        flushDraft()
        leave()
        return
      }
      clearJournalDraft(entryId.value)
      ready.value = false
      leave()
    },
  })
}

function leave() {
  ready.value = false
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/journal/index' })
}

async function save() {
  if (saving.value || blocked.value) return
  if (!gameId.value) {
    uni.showToast({ title: '先选择游戏', icon: 'none' })
    choosing.value = true
    return
  }
  if (entryDate.value > today) {
    uni.showToast({ title: '不能记未来的日期', icon: 'none' })
    return
  }
  if (images.value.some((image) => image.status === 'uploading')) {
    uni.showToast({ title: '图片还在上传', icon: 'none' })
    return
  }
  if (images.value.some((image) => image.status === 'failed')) {
    uni.showToast({ title: '有图片上传失败', icon: 'none' })
    return
  }
  const body = text.value.replace(/^\s+|\s+$/g, '')
  const assetIds = images.value.map((image) => image.assetId)
  if (!body && !assetIds.length) {
    uni.showToast({ title: '写一句或加一张图', icon: 'none' })
    return
  }
  const snap = snapshot()
  if (saveSnapshot !== snap) {
    saveKey = `${Date.now()}-${Math.random().toString(16).slice(2)}`
    saveSnapshot = snap
  }
  saving.value = true
  try {
    const entry = entryId.value
      ? await patchJournal(entryId.value, {
        entryDate: entryDate.value,
        text: body,
        kind: kind.value,
        images: assetIds.map((assetId) => ({ assetId })),
        version: version.value,
      })
      : await createJournal(gameId.value, {
        entryDate: entryDate.value,
        text: body,
        kind: kind.value,
        images: assetIds.map((assetId) => ({ assetId })),
        idempotencyKey: saveKey,
      })
    ready.value = false
    clearJournalDraft(entryId.value)
    journalState.dirty = true
    journalState.focusId = entry.id
    journalState.createdId = entryId.value ? '' : entry.id
    uni.showToast({ title: '已保存', icon: 'none' })
    leave()
  } catch (error) {
    const failure = error as ApiFailure
    if (failure.code === 'conflict') {
      uni.showModal({
        title: '这条手账刚被改过',
        content: '草稿还留着。载入会换成服务器上的内容。',
        confirmText: '继续编辑',
        cancelText: '载入服务器',
        success: async (res) => {
          if (res.confirm || !entryId.value) return
          ready.value = false
          clearJournalDraft(entryId.value)
          await boot()
        },
      })
    } else uni.showToast({ title: failure.message || '保存失败，可再试一次', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.page { min-height: 100vh; }
.bar {
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 24rpx;
  box-sizing: content-box;
}
.side { width: 180rpx; flex-shrink: 0; font-size: 28rpx; }
.side.right { display: flex; justify-content: flex-end; }
.save { min-height: 64rpx; line-height: 64rpx; padding: 0 28rpx; border-radius: 999rpx; font-size: 28rpx; font-weight: 700; }
.title { flex: 1; text-align: center; font-size: 32rpx; font-weight: 700; }
.body, .blocked { padding: 24rpx 28rpx 80rpx; }
.blocked { font-size: 28rpx; }
.link { display: block; margin-top: 20rpx; font-weight: 700; }
.game, .field, .kinds { display: flex; align-items: center; }
.game, .field {
  margin-bottom: 16rpx;
  padding: 16rpx;
  border-radius: 16rpx;
  gap: 16rpx;
}
.grow { flex: 1; }
.cover { width: 64rpx; height: 96rpx; border-radius: 8rpx; background: rgba(127,127,127,0.15); }
.name, .muted, .count, .back { display: block; }
.name { font-size: 30rpx; font-weight: 700; }
.muted, .count, .back { font-size: 24rpx; }
.kinds { gap: 12rpx; flex-wrap: wrap; margin-bottom: 16rpx; }
.date { justify-content: space-between; }
.date-label, .date-value, .caret, .draft { font-size: 28rpx; }
.date-value { flex: 1; text-align: right; margin-right: 12rpx; }
.chip { min-height: 64rpx; line-height: 64rpx; padding: 0 22rpx; border-radius: 999rpx; font-size: 24rpx; font-weight: 700; }
.editor { position: relative; border-radius: 16rpx; }
.text {
  width: 100%;
  min-height: 280rpx;
  padding: 20rpx 20rpx 48rpx;
  box-sizing: border-box;
  font-size: 30rpx;
  line-height: 1.5;
}
.count { position: absolute; right: 16rpx; bottom: 12rpx; font-size: 22rpx; }
.photo-head { display: flex; justify-content: space-between; margin-top: 20rpx; font-size: 26rpx; }
.photos { display: flex; gap: 12rpx; margin-top: 12rpx; }
.photo { position: relative; width: 200rpx; height: 200rpx; }
.shot, .add { width: 200rpx; height: 200rpx; border-radius: 12rpx; }
.add { display: flex; align-items: center; justify-content: center; font-size: 48rpx; border: 2rpx dashed rgba(127,127,127,0.55); box-sizing: border-box; }
.badge {
  position: absolute;
  left: 8rpx;
  right: 8rpx;
  bottom: 8rpx;
  font-size: 20rpx;
  color: #fff;
  background: rgba(0,0,0,0.55);
  border-radius: 8rpx;
  text-align: center;
}
.remove {
  position: absolute;
  top: 8rpx;
  right: 8rpx;
  width: 40rpx;
  height: 40rpx;
  line-height: 40rpx;
  text-align: center;
  color: #fff;
  background: rgba(0,0,0,0.6);
  border-radius: 999rpx;
  font-size: 28rpx;
}
.draft { display: block; margin-top: 16rpx; font-size: 24rpx; }
</style>

<template>
  <view class="mask" @click.self="emit('close')">
    <view class="sheet" :style="{ background: theme.cardBg }">
      <view class="head">
        <text class="title" :style="{ color: theme.text }">分享预览</text>
        <text class="close" :style="{ color: theme.muted }" @click="emit('close')">关闭</text>
      </view>
      <view class="options">
        <text class="label" :style="{ color: theme.muted }">外观</text>
        <view class="row">
          <text v-for="item in looks" :key="item.id" class="chip" :style="chipStyle(look === item.id)" @click="look = item.id">{{ item.name }}</text>
        </view>
        <template v-if="mode === 'entry'">
          <text class="label" :style="{ color: theme.muted }">文字</text>
          <view class="row">
            <text class="chip" :style="chipStyle(textMode === 'none')" @click="textMode = 'none'">不带文字</text>
            <text class="chip" :style="chipStyle(textMode === 'summary')" @click="textMode = 'summary'">摘要</text>
            <text class="chip" :style="chipStyle(textMode === 'full')" @click="textMode = 'full'">完整长图</text>
          </view>
          <view class="row">
            <text class="chip" :style="chipStyle(withImages)" @click="withImages = !withImages">图片</text>
            <text class="chip" :style="chipStyle(withDate)" @click="withDate = !withDate">日期</text>
            <text class="chip" :style="chipStyle(withName)" @click="withName = !withName">昵称</text>
          </view>
        </template>
        <template v-else>
          <text class="label" :style="{ color: theme.muted }">封面（最多 4 个）</text>
          <view class="row">
            <text
              v-for="cover in covers"
              :key="cover.userGameId"
              class="chip"
              :style="chipStyle(picked.includes(cover.userGameId))"
              @click="toggleCover(cover.userGameId)"
            >{{ cover.title }}</text>
          </view>
        </template>
      </view>
      <image v-if="preview" class="preview" :src="preview" mode="widthFix" />
      <text v-if="hint" class="hint">{{ hint }}</text>
      <view class="actions">
        <view class="btn" :style="{ background: theme.accent, color: theme.tabActiveText, opacity: drawing ? 0.6 : 1 }" @click="generate">{{ drawing ? '生成中' : '生成图片' }}</view>
        <view class="btn ghost" :style="{ color: preview ? theme.text : theme.muted, borderColor: theme.accent }" @click="save">保存图片</view>
      </view>
      <canvas canvas-id="journalShare" id="journalShare" class="canvas" :style="{ width: width + 'px', height: height + 'px' }" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { getCurrentInstance, ref } from 'vue'
import { mediaUrl } from '../services/api'
import { appearanceTheme } from '../services/appearance'
import { getMe, refreshPlayer } from '../services/catalog'
import { APPEARANCES, APPEARANCE_ORDER } from '../theme/store'
import type { AppearanceId } from '../theme/store'

const props = defineProps<{
  mode: 'entry' | 'month'
  title: string
  date: string
  text: string
  images: string[]
  stats?: { entries: number; games: number; featured: number }
  covers?: { userGameId: string; title: string; coverImage: string }[]
}>()
const profileReady = refreshPlayer()
const emit = defineEmits<{ close: [] }>()

const theme = appearanceTheme
function chipStyle(on: boolean) {
  return on
    ? { background: theme.value.tabActiveBg, color: theme.value.tabActiveText }
    : { background: theme.value.tabBg, color: theme.value.text }
}
const looks = APPEARANCE_ORDER.map((id) => APPEARANCES[id])
const look = ref<AppearanceId>(theme.value.id)
const textMode = ref<'none' | 'summary' | 'full'>('summary')
const withImages = ref(props.images.length > 0)
const withDate = ref(true)
const withName = ref(false)
const picked = ref((props.covers ?? []).slice(0, 4).map((item) => item.userGameId))
const preview = ref('')
const hint = ref('')
const drawing = ref(false)
const width = ref(320)
const height = ref(420)
const instance = getCurrentInstance()

function toggleCover(id: string) {
  if (picked.value.includes(id)) {
    picked.value = picked.value.filter((item) => item !== id)
    return
  }
  if (picked.value.length >= 4) return
  picked.value = [...picked.value, id]
}

function summaryOf(value: string) {
  const chars = Array.from(value.replace(/\s+/g, ' ').trim())
  if (chars.length <= 80) return chars.join('')
  return `${chars.slice(0, 80).join('')}…`
}

function loadImage(src: string) {
  const url = mediaUrl(src)
  return new Promise<string>((resolve, reject) => {
    uni.getImageInfo({
      src: url,
      success: (res) => resolve(res.path || url),
      fail: () => reject(new Error('image')),
    })
  })
}

function wrap(context: UniApp.CanvasContext, value: string, max: number) {
  const lines: string[] = []
  for (const paragraph of value.split('\n')) {
    let line = ''
    const chars = Array.from(paragraph)
    if (!chars.length) {
      lines.push('')
      continue
    }
    for (const char of chars) {
      const next = line + char
      if (line && context.measureText(next).width > max) {
        lines.push(line)
        line = char
      } else line = next
    }
    lines.push(line)
    if (lines.length > 200) break
  }
  return lines.slice(0, 200)
}

async function generate() {
  if (drawing.value) return
  drawing.value = true
  hint.value = ''
  preview.value = ''
  try {
    const palette = APPEARANCES[look.value]
    const context = uni.createCanvasContext('journalShare', instance?.proxy)
    const text = props.mode === 'entry'
      ? textMode.value === 'full'
        ? props.text
        : textMode.value === 'summary'
          ? summaryOf(props.text)
          : ''
      : ''
    context.setFontSize(16)
    const lines = text ? wrap(context, text, 272) : []
    const imageSources = props.mode === 'entry' && withImages.value ? props.images.slice(0, 3) : []
    const coverSources = props.mode === 'month'
      ? (props.covers ?? []).filter((item) => picked.value.includes(item.userGameId)).map((item) => item.coverImage)
      : []
    const paths: string[] = []
    let missed = false
    for (const src of [...imageSources, ...coverSources]) {
      try {
        paths.push(await loadImage(src))
      } catch {
        missed = true
      }
    }
    const photoRows = props.mode === 'entry' ? paths.length : 0
    const coverRows = props.mode === 'month' && paths.length ? 1 : 0
    height.value = 148 + lines.length * 24 + photoRows * 150 + coverRows * 120
    width.value = 320
    await new Promise((resolve) => setTimeout(resolve, 30))
    context.setFillStyle(palette.pageBg)
    context.fillRect(0, 0, width.value, height.value)
    context.setFillStyle(palette.cardBg)
    context.fillRect(16, 16, 288, height.value - 32)
    context.setFillStyle(palette.text)
    context.setFontSize(18)
    context.fillText(props.title, 32, 48)
    let top = 78
    context.setFontSize(13)
    context.setFillStyle(palette.muted)
    if (props.mode === 'month' && props.stats) {
      context.fillText(`${props.stats.entries} 条记录 · ${props.stats.games} 款游戏 · ${props.stats.featured} 条喜爱`, 32, top)
      top += 28
    }
    if (withDate.value && props.date) {
      context.fillText(props.date, 32, top)
      top += 24
    }
    if (withName.value) {
      await profileReady
      context.fillText(getMe().name, 32, top)
      top += 24
    }
    context.setFillStyle(palette.text)
    context.setFontSize(15)
    for (const line of lines) {
      context.fillText(line, 32, top)
      top += 24
    }
    let imageTop = top + 8
    if (props.mode === 'entry') {
      paths.forEach((path, index) => {
        context.drawImage(path, 32, imageTop + index * 150, 256, 140)
      })
    } else {
      paths.slice(0, 4).forEach((path, index) => {
        context.drawImage(path, 32 + (index % 4) * 68, imageTop, 60, 90)
      })
    }
    await new Promise<void>((resolve) => context.draw(false, () => resolve()))
    preview.value = await new Promise<string>((resolve, reject) => {
      uni.canvasToTempFilePath({
        canvasId: 'journalShare',
        destWidth: width.value * 2,
        destHeight: height.value * 2,
        success: (res) => resolve(res.tempFilePath),
        fail: () => reject(new Error('export')),
      }, instance?.proxy)
    })
    hint.value = missed ? '有图片没能放进分享卡，可以关掉图片后再生成' : ''
  } catch {
    hint.value = '分享卡没有生成，可以再试一次'
  } finally {
    drawing.value = false
  }
}

function save() {
  if (!preview.value) return
  uni.saveImageToPhotosAlbum({
    filePath: preview.value,
    success: () => uni.showToast({ title: '已保存', icon: 'none' }),
    fail: () => {
      // #ifdef H5
      const link = document.createElement('a')
      link.href = preview.value
      link.download = 'playerroom-journal.png'
      link.click()
      // #endif
      uni.showToast({ title: '未获得相册权限，仍可预览', icon: 'none' })
    },
  })
}
</script>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 50;
  display: flex;
  align-items: flex-end;
}
.sheet {
  width: 100%;
  max-height: 88vh;
  overflow: auto;
  border-radius: 24rpx 24rpx 0 0;
  padding: 28rpx 28rpx calc(28rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.head, .row, .actions {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.head { justify-content: space-between; }
.title { font-size: 32rpx; font-weight: 700; }
.label, .hint { display: block; font-size: 24rpx; margin: 16rpx 0 8rpx; }
.chip {
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 127, 0.16);
  font-size: 24rpx;
}
.chip.on { font-weight: 700; }
.preview { width: 100%; margin-top: 20rpx; border-radius: 12rpx; }
.actions { margin-top: 20rpx; }
.btn { flex: 1; min-height: 80rpx; line-height: 80rpx; text-align: center; border-radius: 16rpx; font-size: 28rpx; font-weight: 700; }
.btn.ghost { background: transparent; border-width: 2rpx; border-style: solid; }
.canvas { position: fixed; left: -9999px; top: 0; }
</style>

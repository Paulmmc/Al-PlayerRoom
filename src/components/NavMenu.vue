<template>
  <view class="shell">
    <view class="nav" :style="{ paddingTop: statusBar + 'px', background: background }">
      <view class="row">
        <view class="side">
          <view class="btn" :class="{ open }" @click.stop="toggle">
            <view class="line" :style="{ background: color }" />
            <view class="line" :style="{ background: color }" />
            <view class="line" :style="{ background: color }" />
          </view>
        </view>
        <text class="title" :style="{ color }">{{ title }}</text>
        <view class="side right">
          <view class="look" :style="{ color }" aria-label="外观" @click.stop="openLook">
            <!-- #ifndef MP -->
            <svg class="palette" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                fill-rule="evenodd"
                d="M12 3.1a8.9 8.9 0 1 0 4.9 16.3c.5-.3.8-.9.8-1.5 0-.9-.7-1.6-1.6-1.6h-1.5a1.35 1.35 0 0 1 0-2.7h.8A3.5 3.5 0 0 0 19.8 10 8.9 8.9 0 0 0 12 3.1zM9.1 16.2a1.45 1.45 0 1 0 0-2.9 1.45 1.45 0 0 0 0 2.9z"
              />
              <circle cx="8.3" cy="9.1" r="1.25" fill="#E60012" />
              <circle cx="12.1" cy="7.2" r="1.25" fill="#0070E0" />
              <circle cx="15.5" cy="9.5" r="1.25" fill="#66C0F4" />
            </svg>
            <!-- #endif -->
            <!-- #ifdef MP -->
            <view class="mp-palette">
              <view class="dot dot-a" />
              <view class="dot dot-b" />
              <view class="dot dot-c" />
              <view class="hole" />
            </view>
            <!-- #endif -->
          </view>
        </view>
      </view>
    </view>
    <view v-if="panel" class="mask" :class="{ on: open }" @click="close" />
    <view
      v-if="panel"
      class="menu"
      :class="{ on: open }"
      :style="{ top: statusBar + 48 + 'px', background: theme.cardBg }"
      @click.stop
    >
        <view
          v-for="item in items"
          :key="item.key"
          class="item"
          @click="go(item)"
        >
        <text
          :style="{
            color: item.key === current ? theme.accent : theme.text,
            fontWeight: item.key === current ? 700 : 400,
          }"
        >{{ item.label }}</text>
      </view>
    </view>
    <AppearanceSheet />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { appearanceTheme, appearanceOpen, closeAppearance, openAppearance } from '../services/appearance'
import AppearanceSheet from './AppearanceSheet.vue'
import { goRootPage } from '../services/root-transition'
import type { RootPage } from '../services/root-transition'

const props = defineProps<{
  title: string
  current: RootPage
}>()

const theme = appearanceTheme
const background = computed(() => theme.value.navBg)
const color = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))

const open = ref(false)
const panel = ref(false)
const statusBar = ref(0)
let closeTimer: ReturnType<typeof setTimeout> | null = null

try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

const items = [
  { key: 'home' as const, label: '游戏库', url: '/pages/home/index' },
  { key: 'shelf' as const, label: '归档室', url: '/pages/shelf/index' },
  { key: 'schedule' as const, label: '排期', url: '/pages/schedule/index' },
  { key: 'journal' as const, label: '手账', url: '/pages/journal/index' },
  { key: 'profile' as const, label: '我的', url: '/pages/player/profile' },
]

function toggle() {
  if (open.value) close()
  else show()
}

function show() {
  closeAppearance()
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
  panel.value = true
  nextTick(() => {
    open.value = true
  })
}

function close() {
  open.value = false
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    if (!open.value) panel.value = false
    closeTimer = null
  }, 200)
}

function openLook() {
  close()
  openAppearance()
}

function go(item: (typeof items)[number]) {
  close()
  if (item.key === props.current) return
  goRootPage(props.current, item.key, item.url)
}
</script>

<style scoped>
.shell {
  position: relative;
  z-index: 40;
}

.nav {
  position: relative;
  z-index: 42;
}

.row {
  height: 44px;
  display: flex;
  align-items: center;
}

.side {
  width: 88px;
  flex-shrink: 0;
}

.btn {
  width: 44px;
  height: 44px;
  margin-left: 8px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 4px;
  padding-left: 10px;
  box-sizing: border-box;
}

.line {
  width: 18px;
  height: 2px;
  border-radius: 1px;
}

.look {
  width: 44px;
  height: 44px;
  margin-left: auto;
  margin-right: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.palette { width: 22px; height: 22px; display: block; }
.mp-palette {
  position: relative;
  width: 22px;
  height: 22px;
  border: 2px solid currentColor;
  border-radius: 50% 50% 46% 50%;
  box-sizing: border-box;
}
.dot { position: absolute; width: 4px; height: 4px; border-radius: 50%; }
.dot-a { left: 4px; top: 6px; background: #E60012; }
.dot-b { left: 9px; top: 3px; background: #0070E0; }
.dot-c { left: 14px; top: 7px; background: #66C0F4; }
.hole {
  position: absolute;
  right: 2px;
  bottom: 2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.title {
  flex: 1;
  text-align: center;
  font-size: 17px;
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 41;
}

.menu {
  position: fixed;
  left: 12px;
  z-index: 43;
  min-width: 196px;
  padding: 8px 0;
  border-radius: 14px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  opacity: 0;
  transition: opacity 0.15s ease;
  pointer-events: none;
}

.menu.on {
  opacity: 1;
  pointer-events: auto;
}

.item {
  height: 44px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  font-size: 15px;
}
</style>

<template>
  <view class="shell" :style="{ height: (statusBar + 44) + 'px', background: background }">
    <view class="nav pr-topbar" :style="{ paddingTop: statusBar + 'px', background: background }">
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
          <view class="look" :style="{ color }" aria-label="设置" @click.stop="openSettings">
            <!-- #ifndef MP -->
            <svg class="palette" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.4 13.5a7.7 7.7 0 0 0 .1-1.5 7.7 7.7 0 0 0-.1-1.5l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-2.6-1.5l-.4-2.6h-4l-.4 2.6a7.4 7.4 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.7 7.7 0 0 0-.1 1.5 7.7 7.7 0 0 0 .1 1.5l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 2.6 1.5l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6zM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5z"
              />
            </svg>
            <!-- #endif -->
            <!-- #ifdef MP -->
            <text class="gear-label">设置</text>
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
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { appearanceTheme, closeAppearance } from '../services/appearance'
import { goRootPage, openSettingsPage } from '../services/root-transition'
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
  { key: 'dashboard' as const, label: '首页', url: '/pages/dashboard/index' },
  { key: 'home' as const, label: '游戏库', url: '/pages/home/index' },
  { key: 'schedule' as const, label: '排期', url: '/pages/schedule/index' },
  { key: 'journal' as const, label: '手账', url: '/pages/journal/index' },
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
  }, 150)
}

onUnmounted(() => {
  if (closeTimer) clearTimeout(closeTimer)
})

function openSettings() {
  close()
  openSettingsPage(props.current)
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
  flex-shrink: 0;
}

.nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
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
.gear-label { font-size: 14px; }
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
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms ease;
}

.mask.on {
  opacity: 1;
  pointer-events: auto;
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
  transition: opacity 150ms ease;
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

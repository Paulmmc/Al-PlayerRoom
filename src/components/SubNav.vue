<template>
  <view class="slot" :style="{ height: (statusBar + 44) + 'px' }">
  <view class="nav pr-topbar" :style="{ paddingTop: statusBar + 'px', background: theme.navBg }">
    <view class="row">
      <view class="back" aria-label="返回" @click="back">
        <text class="mark" :style="{ color }">‹</text>
      </view>
      <text class="title" :style="{ color }">{{ title }}</text>
      <view class="back" />
    </view>
  </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { appearanceTheme } from '../services/appearance'

const props = defineProps<{ title: string; manual?: boolean }>()
const emit = defineEmits<{ back: [] }>()

const theme = appearanceTheme
const color = computed(() => (theme.value.navText === 'white' ? '#ffffff' : '#000000'))
const statusBar = ref(0)

try {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0
} catch {
  statusBar.value = 0
}

function back() {
  if (props.manual) {
    emit('back')
    return
  }
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/home/index' })
}
</script>

<style scoped>
.slot { flex-shrink: 0; }
.nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
}
.row {
  height: 44px;
  display: flex;
  align-items: center;
}
.back {
  width: 88px;
  height: 44px;
  display: flex;
  align-items: center;
  padding-left: 12px;
  box-sizing: border-box;
}
.mark { font-size: 28px; line-height: 1; }
.title {
  flex: 1;
  text-align: center;
  font-size: 17px;
  font-weight: 600;
}
</style>

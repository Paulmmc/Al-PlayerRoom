<template>
  <view v-if="message" class="notice" :style="{ background: theme.cardBg, color: theme.text }">
    <text>{{ message }}</text>
    <button v-if="action" size="mini" :style="{ color: theme.accent }" @click="$emit('action')">{{ action }}</button>
    <button v-if="action === '返回' && note" size="mini" :style="{ color: theme.accent }" @click="copy">复制备注</button>
  </view>
</template>

<script setup lang="ts">
import { appearanceTheme as theme } from '../services/appearance'
const props = defineProps<{ message: string; action: string; note: string }>()
defineEmits<{ action: [] }>()
function copy() {
  uni.setClipboardData({ data: props.note })
}
</script>

<style scoped>
.notice { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 12rpx; padding: 20rpx; border-radius: 16rpx; font-size: 26rpx; }
.notice button { background: transparent; margin: 0; }
</style>

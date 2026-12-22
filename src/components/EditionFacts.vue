<template>
  <view v-if="rows.length" class="facts">
    <button class="toggle" :aria-expanded="open" @click="open = !open">
      <text>版本资料</text><text class="mark">{{ open ? '−' : '＋' }}</text>
    </button>
    <view v-if="open">
      <view v-for="row in rows" :key="row[0]" class="fact">
        <text class="label">{{ row[0] }}</text><text class="value">{{ row[1] }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
const props = defineProps<{ item: { originalTitle?: string; details?: Record<string,string> } }>()
const open = ref(false)
const rows = computed(() => {
  const d = props.item.details || {}
  return [
    ['原名', props.item.originalTitle], ['版本', d.version], ['开发', d.developer],
    ['发行', d.publisher], ['发售日', d.releaseDate], ['模式', d.mode],
    ['语言', d.language], ['地区', d.region], ['AppID', d.storeId],
  ].filter(row => !!row[1])
})
</script>

<style scoped>
.facts { margin-top: 20rpx; border-top: 1px solid rgba(128,128,128,.16); }
.toggle { display: flex; justify-content: space-between; align-items: center; line-height: 80rpx; font-weight: 600; font-size: 26rpx; color: inherit; background: transparent; padding: 0; }
.toggle::after { border: 0; }
.mark { font-size: 34rpx; font-weight: 400; }
.fact { display: flex; gap: 20rpx; font-size: 25rpx; line-height: 1.55; margin-bottom: 14rpx; }
.label { width: 100rpx; opacity: .72; }
.value { flex: 1; overflow-wrap: anywhere; }
</style>

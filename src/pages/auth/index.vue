<template>
  <view class="login" :style="{ background: theme.pageBg, color: theme.text, '--accent': theme.accent, '--muted': theme.muted, '--card': theme.cardBg }">
    <view class="brand">
      <view class="mark">
        <view class="pad"><view class="cross"/><view class="key one"/><view class="key two"/></view>
      </view>
      <text class="name">PlayerRoom</text>
      <text class="tagline">收藏游戏，安排下一次冒险。</text>
    </view>
    <view class="actions">
      <text v-if="error" class="notice" role="alert">{{ error }}</text>
      <text v-if="checking" class="hint">正在检查登录状态…</text>
      <button v-else-if="offline" class="secondary" @click="restore">重新连接</button>
      <template v-else-if="external">
        <text class="hint">请在微信中打开此页面登录</text>
        <button class="secondary" @click="copyLink">复制链接</button>
      </template>
      <template v-else>
        <button class="login-button" :loading="busy" :disabled="busy" @click="login">{{ channel === 'WEB' ? '微信扫码登录' : '微信一键登录' }}</button>
        <text class="hint">首次登录将自动创建账号</text>
        <view class="agreement">
          <view role="checkbox" :aria-checked="agreed" class="agree" @click="agreed = !agreed">
            <view class="tick" :class="{ checked: agreed }">{{ agreed ? '✓' : '' }}</view>
            <text>我已阅读并同意</text>
          </view>
          <text class="link" @click="policy('terms')">《用户协议》</text>
          <text>和</text>
          <text class="link" @click="policy('privacy')">《隐私政策》</text>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { appearanceTheme as theme } from '../../services/appearance'
import { api, type ApiFailure } from '../../services/api'
import { applyPlayer } from '../../services/catalog'
import { beginSession, forgetSession, termsVersion } from '../../services/session'
import type { Player } from '../../types/catalog'

const checking = ref(true)
const offline = ref(false)
const busy = ref(false)
const error = ref('')
const agreed = ref(false)
const channel = ref('MP')
const external = ref(false)
// #ifdef H5
const ua = navigator.userAgent
channel.value = /MicroMessenger/i.test(ua) ? 'OA' : 'WEB'
external.value = channel.value === 'WEB' && /iPhone|iPad|Android|Mobile/i.test(ua)
// #endif

function enter(fresh = false) {
  uni.reLaunch({ url: fresh ? '/pages/player/profile?welcome=1' : '/pages/dashboard/index' })
}

async function restore() {
  checking.value = true
  offline.value = false
  error.value = ''
  try {
    const player = await api<Player>('GET', '/me', undefined, true)
    beginSession()
    applyPlayer(player)
    enter()
  } catch (failure) {
    if ((failure as ApiFailure).code === 'unauthorized') forgetSession()
    else {
      offline.value = true
      error.value = '暂时无法连接 PlayerRoom，请检查网络或服务状态。'
    }
  } finally {
    checking.value = false
  }
}

onLoad(query => {
  if (query?.loggedOut || query?.error) {
    checking.value = false
    if (query.error) error.value = query.error === 'conflict' ? '微信身份存在冲突，未合并账号' : '授权未完成，请重试'
  } else void restore()
})

function policy(type: string) { uni.navigateTo({ url: '/pages/auth/policy?type=' + type }) }
function copyLink() {
  // #ifdef H5
  uni.setClipboardData({ data: location.origin + '/' })
  // #endif
}

async function login() {
  if (busy.value) return
  if (!agreed.value) {
    error.value = '请先阅读并同意用户协议和隐私政策'
    return
  }
  busy.value = true
  error.value = ''
  try {
    // #ifdef MP-WEIXIN
    const code = await new Promise<string>((resolve, reject) => uni.login({
      provider: 'weixin',
      success: result => result.code ? resolve(result.code) : reject(),
      fail: () => reject(),
    }))
    const login = await api<{ token: string; fresh: boolean }>('POST', '/auth/mini', { code, terms: termsVersion })
    beginSession(login.token)
    enter(login.fresh)
    // #endif
    // #ifdef H5
    const { url } = await api<{ url: string }>('POST', '/auth/start', { channel: channel.value, terms: termsVersion })
    if (new URL(url).origin !== 'https://open.weixin.qq.com') throw new Error()
    location.assign(url)
    // #endif
  } catch (failure) {
    error.value = (failure as ApiFailure)?.message || '微信授权未完成，请重试'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.login { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; box-sizing: border-box; padding: 12vh 48rpx calc(60rpx + env(safe-area-inset-bottom)); }
.brand { display: flex; flex-direction: column; flex: 1; justify-content: center; align-items: center; padding-bottom: 10vh; }
.mark { width: 156rpx; height: 156rpx; background: var(--accent); border-radius: 45rpx; display: flex; justify-content: center; align-items: center; transform: rotate(-8deg); }
.pad { position: relative; width: 88rpx; height: 54rpx; border: 8rpx solid #fff; border-radius: 30rpx; }
.cross,.cross::after,.key { position: absolute; background: #fff; border-radius: 8rpx; }
.cross { width: 26rpx; height: 8rpx; top: 23rpx; left: 12rpx; }
.cross::after { content: ''; inset: 0; transform: rotate(90deg); }
.key { width: 12rpx; height: 12rpx; }
.one { right: 24rpx; top: 26rpx; }
.two { right: 10rpx; top: 13rpx; }
.name { font-size: 64rpx; font-weight: 800; letter-spacing: -2rpx; margin: 40rpx 0 16rpx; }
.tagline { font-size: 28rpx; color: var(--muted); }
.actions { width: 100%; text-align: center; }
button { font-size: 32rpx; font-weight: 600; line-height: 96rpx; border-radius: 24rpx; }
.login-button { background: #087e45; color: white; }
.secondary { background: var(--card); color: var(--accent); }
.hint,.notice { display: block; font-size: 26rpx; color: var(--muted); margin: 24rpx 0; line-height: 1.6; }
.notice { color: var(--accent); }
.agreement,.agree { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; font-size: 23rpx; color: var(--muted); }
.agree,.link { padding: 20rpx 0; }
.tick { width: 30rpx; height: 30rpx; border: 2rpx solid var(--muted); border-radius: 50%; margin-right: 10rpx; line-height: 30rpx; }
.checked { color: white; background: #087e45; border-color: #087e45; }
.link { color: var(--accent); }
</style>

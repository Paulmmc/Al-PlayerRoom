<template>
  <view class="policy" :style="{ background: theme.pageBg, color: theme.text }">
    <text class="title">{{ privacy ? '隐私政策' : '用户协议' }}</text>
    <text class="version" :style="{color:theme.muted}">PlayerRoom · {{ termsVersion }} 测试版</text>
    <template v-if="privacy">
      <text>微信登录时，服务端使用微信返回的应用身份标识建立账号。微信提供跨应用标识且各端绑定同一开放平台时，用它识别同一账号。无需提交手机号、邮箱或密码。</text>
      <text>我们保存你填写的昵称、头像、简介，以及游戏、备注、排期、目标、手账和照片，以便在登录后展示和同步。上传图片时才需要选择照片或使用相机。你可以跳过资料设置。</text>
      <text>登录凭证用于维持会话，最长 30 天。手账草稿保存在当前设备。退出会清除本机当前账号的草稿与登录状态，不删除已同步的个人记录。</text>
      <text>在设置中可以修改资料、退出或注销账号。注销后会撤销所有登录会话，删除账号与个人记录，并清理上传的文件。已自行保存或分享的副本不在本应用控制范围内。</text>
    </template>
    <template v-else>
      <text>PlayerRoom 用于管理个人游戏收藏、排期与手账。首次完成微信登录时创建账号。请使用本人微信账号并妥善保管登录设备。</text>
      <text>请只上传有权使用的图片和文字，尊重他人的隐私。游戏资料仅供参考，具体平台与版本以发行方和商店为准。</text>
      <text>登录依赖对应的微信身份。不同入口未能确认属于同一账号时，数据会独立保存。请在切换入口前确认账号和游戏库。</text>
      <text>退出登录会结束本次会话。注销账号将删除本人的游戏记录、手账和照片，无法撤销。请在注销前自行保存需要保留的内容。</text>
    </template>
    <button :style="{background:theme.cardBg,color:theme.accent}" @click="back">返回</button>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { appearanceTheme as theme } from '../../services/appearance'
import { termsVersion } from '../../services/session'
const privacy = ref(false)
onLoad(query => {
  privacy.value = query?.type === 'privacy'
  uni.setNavigationBarTitle({ title: privacy.value ? '隐私政策' : '用户协议' })
})
function back() {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({url:'/pages/auth/index'})
}
</script>

<style scoped>
.policy { padding: 44rpx 38rpx; box-sizing: border-box; min-height: 100vh; }
text { display: block; font-size: 28rpx; line-height: 1.85; margin-bottom: 30rpx; }
.title { font-size: 44rpx; font-weight: 700; margin-bottom: 0; }
.version { font-size: 24rpx; }
button { font-size: 30rpx; }
</style>

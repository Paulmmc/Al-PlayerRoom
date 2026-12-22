<template>
  <view class="screen" :class="motionClass" :style="screenStyle">
  <SubNav :title="welcome ? '欢迎加入' : '设置'" manual @back="leave" />
  <view v-if="player" class="page">
    <view class="header">
      <view v-if="welcome" class="welcome">账号已创建，给自己取个名字吧</view>
      <view class="avatar" @click="chooseAvatar" :style="{ backgroundColor: theme.accent }">
        <image v-if="portrait" class="portrait" :src="portrait" mode="aspectFill" />
        <text v-else class="avatar-text">{{ player.initial }}</text>
      </view>
      <template v-if="editing">
        <text class="action" @click="chooseAvatar">{{ uploading ? '上传中…' : '选择头像' }}</text>
        <input v-model="draftName" class="editor" maxlength="24" placeholder="昵称" :disabled="saving" />
        <input v-model="draftBio" class="editor" maxlength="100" placeholder="写一句个人简介（选填）" :disabled="saving" />
        <button class="primary" :disabled="saving || uploading || !draftName.trim()" :loading="saving" @click="save">保存</button>
        <button class="cancel" :disabled="saving || uploading" @click="cancelEdit">{{ welcome ? '跳过，进入首页' : '取消' }}</button>
      </template>
      <template v-else>
        <text class="name">{{ player.name }}</text>
        <text class="bio">{{ player.bio }}</text>
        <text class="action" @click="startEdit">编辑个人资料</text>
      </template>
      <text v-if="player.local" class="account-note">本地开发模式 · 固定测试账号</text>
      <text v-else-if="player.linked === false" class="account-note">当前微信身份仅在此入口生效，其他入口可能是独立账号。</text>
      <text v-if="error" class="account-note">{{ error }}</text>
      <template v-if="!editing">
      <view class="appearance-row" @click="openAppearance">
        <text>外观</text>
        <text>{{ appearanceTheme.name }}　›</text>
      </view>
      <view class="appearance-row" @click="policy('terms')">用户协议 <text>›</text></view>
      <view class="appearance-row" @click="policy('privacy')">隐私政策 <text>›</text></view>
      <template v-if="!player.local">
        <button class="cancel" :disabled="saving" @click="exit(false)">退出登录</button>
        <button class="danger" :disabled="saving" @click="exit(true)">注销账号</button>
      </template>
      </template>
    </view>
  </view>
  <view v-else class="page empty">
    <text class="empty-text">玩家不存在</text>
  </view>
  </view>
  <AppearanceSheet />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBackPress, onLoad, onShow } from '@dcloudio/uni-app'
import { useRootPageMotion } from '../../composables/useRootPageMotion'
import { getMe, applyPlayer, saveProfile } from '../../services/catalog'
import { api, mediaUrl, type ApiFailure } from '../../services/api'
import { prepareImage, uploadJournalImage } from '../../services/journal-upload'
import { toLogin, sessionGeneration } from '../../services/session'
import type { Player } from '../../types/catalog'
import SubNav from '../../components/SubNav.vue'
import AppearanceSheet from '../../components/AppearanceSheet.vue'
import { appearanceOpen, appearanceTheme, closeAppearance, openAppearance } from '../../services/appearance'
import { closeSettingsPage } from '../../services/root-transition'
const { motionClass } = useRootPageMotion('profile')
const player = getMe()
const editing = ref(false)
const welcome = ref(false)
const saving = ref(false)
const uploading = ref(false)
const error = ref('')
const draftName = ref('')
const draftBio = ref('')
const draftAvatar = ref('')
const portrait = computed(() => {
  const id = editing.value ? draftAvatar.value : player.avatarId
  return id ? mediaUrl('/me/assets/' + id + '/content') : ''
})
const theme = appearanceTheme
const screenStyle = computed(() => ({
  background: theme.value.pageBg,
  minHeight: '100vh',
  '--page': theme.value.pageBg,
  '--card': theme.value.cardBg,
  '--text': theme.value.text,
  '--muted': theme.value.muted,
  '--accent': theme.value.accent,
  '--on-accent': theme.value.tabActiveText,
  '--line': theme.value.tabBg,
}))
onLoad(query => { welcome.value = query?.welcome === '1' })
onShow(async () => {
  try {
    applyPlayer(await api<Player>('GET', '/me'))
    if (welcome.value && !editing.value) startEdit()
  } catch (failure) {
    error.value = (failure as ApiFailure).message || '暂时无法读取个人资料'
  }
})

function startEdit() {
  error.value = ''
  draftName.value = player.name
  draftBio.value = player.bio
  draftAvatar.value = player.avatarId || ''
  editing.value = true
}

function chooseAvatar() {
  if (saving.value || uploading.value) return
  if (!editing.value) startEdit()
  const epoch = sessionGeneration()
  uni.chooseImage({
    count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'],
    success: async result => {
      uploading.value = true
      try {
        const paths = result.tempFilePaths
        const path = await prepareImage(Array.isArray(paths) ? paths[0] : paths)
        if (epoch !== sessionGeneration()) return
        draftAvatar.value = (await uploadJournalImage(path)).id
      } catch (failure) {
        error.value = (failure as Error).message || '上传失败'
      } finally { uploading.value = false }
    },
  })
}

function cancelEdit() {
  if (saving.value || uploading.value) return
  editing.value = false
  error.value = ''
  if (welcome.value) uni.reLaunch({ url: '/pages/dashboard/index' })
}

async function save() {
  if (saving.value || uploading.value || !draftName.value.trim()) return
  saving.value = true
  try {
    await saveProfile(draftName.value.trim(), draftBio.value.trim(), draftAvatar.value)
    saving.value = false
    cancelEdit()
  } catch (failure) {
    error.value = (failure as ApiFailure).message || '保存失败'
  } finally { saving.value = false }
}

function policy(type: string) { uni.navigateTo({ url: '/pages/auth/policy?type=' + type }) }

function exit(remove: boolean) {
  if (saving.value) return
  uni.showModal({
    title: remove ? '确认注销账号？' : '退出登录？',
    content: remove ? '所有设备会退出登录。个人游戏、排期、手账、照片和本机草稿将被永久删除，无法恢复。' : '会清除本机当前账号的手账草稿，已同步的记录会保留。',
    confirmText: remove ? '确认注销' : '退出登录',
    confirmColor: remove ? '#cf4141' : theme.value.accent,
    success: async result => {
      if (!result.confirm || saving.value) return
      saving.value = true
      try {
        if (remove) await api('DELETE', '/me', { confirm: '注销账号' })
        else await api('POST', '/auth/logout')
        toLogin(true)
      } catch (failure) {
        error.value = (failure as ApiFailure).message || '操作未完成，请重试'
      } finally { saving.value = false }
    },
  })
}

function leave() {
  if (editing.value || welcome.value) return cancelEdit()
  if (appearanceOpen.value) {
    closeAppearance()
    return
  }
  closeSettingsPage()
}

onBackPress(() => {
  leave()
  return true
})

</script>

<style scoped>
.portrait { width: 100%; height: 100%; border-radius: 50%; }
.action { padding: 12rpx 18rpx; color: var(--accent); font-size: 28rpx; }
.editor { width: 100%; background: var(--card); color: var(--text); border-radius: 18rpx; padding: 20rpx; height: 86rpx; box-sizing: border-box; margin-top: 18rpx; font-size: 28rpx; }
button { width: 100%; font-size: 29rpx; margin-top: 20rpx; border-radius: 18rpx; }
button::after { border: none; }
.primary { background: var(--accent); color: var(--on-accent); }
.cancel { background: var(--card); color: var(--text); }
.danger { color: #db5050; background: transparent; }
.account-note { font-size: 25rpx; color: var(--muted); margin-top: 22rpx; line-height: 1.6; }
.welcome { margin-bottom: 40rpx; font-size: 32rpx; color: var(--text); }
.page {
  padding: 32rpx 28rpx 48rpx;
  background: var(--page);
  box-sizing: border-box;
}

.header {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 36rpx;
}

.avatar {
  width: 120rpx;
  height: 120rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20rpx;
}

.avatar-text {
  color: var(--on-accent);
  font-size: 36rpx;
  font-weight: 700;
}

.name {
  color: var(--text);
  font-size: 36rpx;
  font-weight: 700;
  margin-bottom: 10rpx;
}

.bio {
  color: var(--muted);
  font-size: 26rpx;
  text-align: center;
  line-height: 1.5;
  padding: 0 24rpx;
  margin-bottom: 12rpx;
}

.count {
  color: var(--muted);
  font-size: 24rpx;
}

.appearance-row {
  width: 100%;
  margin-top: 20rpx;
  padding: 22rpx 8rpx;
  display: flex;
  justify-content: space-between;
  color: var(--text);
  font-size: 28rpx;
}

.status-list {
  background: var(--card);
  border-radius: 16rpx;
  overflow: hidden;
}

.status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28rpx 32rpx;
  border-bottom: 1px solid var(--line);
}

.status-row:last-child {
  border-bottom: none;
}

.status-name {
  font-size: 30rpx;
  font-weight: 700;
}

.status-count {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 700;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 200rpx;
}

.empty-text {
  color: var(--muted);
  font-size: 28rpx;
}
</style>

import { reactive } from 'vue'
import { libraryOwner, resetLibrary } from './game-store'
import { clearAdventureSession } from './dashboard-feed'
import { journalState } from './journal-state'

export const termsVersion = '0.51'
const key = 'playerroom.wxSession'
let generation = 0
let leaving = false
let token = ''
let resetProfile: (() => void) | undefined
const files = reactive<Record<string, string>>({})
const loading = new Set<string>()

// #ifdef MP-WEIXIN
try { token = uni.getStorageSync(key) || '' } catch {}
// #endif

export function onResetProfile(fn: () => void) { resetProfile = fn }
export function sessionGeneration() { return generation }
export function headers(): Record<string,string> {
  const values: Record<string,string> = {}
  if (token) values.Authorization = 'Bearer ' + token
  if (libraryOwner()) values['X-Player-Id'] = libraryOwner()
  return values
}

export function beginSession(value = token) {
  leaving = false
  token = value
  if (value) {
    try { uni.setStorageSync(key, value) } catch { /* 只保持本次会话 */ }
  }
}

export function forgetSession(removeDrafts = false) {
  generation++
  const id = libraryOwner()
  token = ''
  try {
    uni.removeStorageSync(key)
    if (removeDrafts && id) {
      for (const name of uni.getStorageInfoSync().keys) {
        if (name.startsWith('playerroom.journalDraft.' + id + '.')) uni.removeStorageSync(name)
      }
    }
  } catch {}
  loading.clear()
  for (const name of Object.keys(files)) delete files[name]
  clearAdventureSession()
  Object.assign(journalState, { dirty: false, focusId: '', createdId: '' })
  resetLibrary()
  resetProfile?.()
}

export function toLogin(removeDrafts = false) {
  if (leaving) return
  leaving = true
  // #ifdef H5
  if (removeDrafts) {
    try { localStorage.setItem('playerroom.signedOut', String(Date.now())) } catch {}
  }
  // #endif
  forgetSession(removeDrafts)
  uni.reLaunch({ url: '/pages/auth/index?loggedOut=1' })
}

// 小程序 image 组件不带自定义请求头。只把鉴权下载后的临时路径交给组件。
export function privateImage(url: string) {
  if (!token) return url
  const cached = files[url]
  if (cached !== undefined || loading.has(url)) return cached || ''
  const start = generation
  loading.add(url)
  uni.downloadFile({
    url, header: headers(),
    success: result => {
      if (generation !== start) return
      if (result.statusCode === 401) return toLogin()
      files[url] = result.statusCode === 200 ? result.tempFilePath : ''
    },
    fail: () => { if (generation === start) files[url] = '' },
    complete: () => { if (generation === start) loading.delete(url) },
  })
  return ''
}

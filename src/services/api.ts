import { headers, privateImage, sessionGeneration, toLogin } from './session'

function apiBase() {
  // #ifdef H5
  if (import.meta.env.PROD) return '/api/v1'
  // #endif
  // #ifdef MP-WEIXIN
  const origin = import.meta.env.VITE_PLAYERROOM_API_ORIGIN
  if (origin && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) return origin + '/api/v1'
  // #endif
  return 'http://127.0.0.1:3000/api/v1'
}

export const API = apiBase()

export function mediaUrl(url: string) {
  if (!url) return ''
  if (/^(https?:|data:|blob:|wxfile:|file:)/.test(url)) return url
  if (url.startsWith('/me/')) return privateImage(`${API}${url}`)
  return url
}

export type ApiFailure = {
  code: string
  message: string
}

export function api<T>(method: string, path: string, data?: unknown, checkOnly = false): Promise<T> {
  return new Promise((resolve, reject) => {
    const generation = sessionGeneration()
    uni.request({
      header: headers(),
      url: `${API}${path}`,
      method: method as 'GET',
      data: data as string | Record<string, unknown> | undefined,
      timeout: 8000,
      success: (res) => {
        if (generation !== sessionGeneration()) return reject({ code: 'expired', message: '账号已切换' })
        if (res.statusCode === 401 && !checkOnly) toLogin()
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data as T)
        else reject((res.data || { code: 'failed', message: '保存失败' }) as ApiFailure)
      },
      fail: () => reject({ code: 'failed', message: '游戏库暂时没有连上' } as ApiFailure),
    })
  })
}

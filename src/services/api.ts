const API = 'http://127.0.0.1:3000/api/v1'

export type ApiFailure = {
  code: string
  message: string
}

export function api<T>(method: string, path: string, data?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${API}${path}`,
      method: method as 'GET',
      data: data as string | Record<string, unknown> | undefined,
      timeout: 8000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data as T)
        else reject((res.data || { code: 'failed', message: '保存失败' }) as ApiFailure)
      },
      fail: () => reject({ code: 'failed', message: '游戏库暂时没有连上' } as ApiFailure),
    })
  })
}

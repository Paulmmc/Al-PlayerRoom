import { AsyncLocalStorage } from 'node:async_hooks'
import { ApiError } from './errors'

export type Actor = { userId: string; session: string; recent: boolean }
export const actors = new AsyncLocalStorage<Actor>()

export function actor() {
  const identity = actors.getStore()
  if (!identity?.userId) throw new ApiError(401, 'unauthorized', '请先登录')
  return identity
}

export function currentUser() {
  return actor().userId
}

// 仅供隔离测试和维护命令使用，HTTP 请求必须由认证守卫建立身份。
export function asUser<T>(userId: string, work: () => T) {
  return actors.run({ userId, session: '', recent: false }, work)
}

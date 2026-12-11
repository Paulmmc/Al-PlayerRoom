import type { Platform } from '../types/catalog'
import { PLATFORM_LABELS, PLATFORMS } from '../types/catalog'

/** 查询范围。all 不是游戏的 platform 字段。 */
export type PlatformScope = 'all' | Platform

export const PLATFORM_SCOPE_OPTIONS: { value: PlatformScope; label: string }[] = [
  { value: 'all', label: '全部平台' },
  ...PLATFORMS.map((item) => ({ value: item, label: PLATFORM_LABELS[item] })),
]

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as string[]).includes(value)
}

export function parseScope(value: unknown): PlatformScope | null {
  if (value === 'all') return 'all'
  if (typeof value === 'string' && isPlatform(value)) return value
  return null
}

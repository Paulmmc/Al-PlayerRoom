import { journalDateLabel } from './journal-date'

/** 封盘回忆按最近一次封盘的上海年份分组。小于可信下界或晚于本次计算的时间归入未知。 */

export const ARCHIVE_TIME_MIN = Date.parse('2000-01-01T00:00:00+08:00')

export interface ArchiveStamp {
  id: string
  title: string
  shelfAt: number
}

export interface ArchiveGroup<T extends ArchiveStamp> {
  key: string
  title: string
  count: number
  games: T[]
}

function shanghaiDay(ms: number): string {
  const shifted = new Date(ms + 8 * 3600 * 1000)
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${shifted.getUTCFullYear()}-${month}-${day}`
}

export function shanghaiDateText(ms: number): string {
  if (!Number.isSafeInteger(ms)) return ''
  const shifted = new Date(ms + 8 * 3600 * 1000)
  if (Number.isNaN(shifted.getTime())) return ''
  return journalDateLabel(shanghaiDay(ms))
}

export function sealDateText(shelfAt: number, now = Date.now()): string {
  if (archiveYear(shelfAt, now) == null) return '封盘日期未知'
  return shanghaiDateText(shelfAt)
}

export function archiveYear(shelfAt: number, now: number): number | null {
  if (!Number.isSafeInteger(shelfAt) || !Number.isSafeInteger(now)) return null
  if (shelfAt < ARCHIVE_TIME_MIN || shelfAt > now) return null
  const shifted = new Date(shelfAt + 8 * 3600 * 1000)
  if (Number.isNaN(shifted.getTime())) return null
  return shifted.getUTCFullYear()
}

export function groupArchive<T extends ArchiveStamp>(games: T[], now = Date.now()): ArchiveGroup<T>[] {
  const known = new Map<number, T[]>()
  const unknown: T[] = []
  for (const game of games) {
    const year = archiveYear(game.shelfAt, now)
    if (year == null) unknown.push(game)
    else {
      const list = known.get(year) ?? []
      list.push(game)
      known.set(year, list)
    }
  }
  const groups: ArchiveGroup<T>[] = [...known.keys()]
    .sort((a, b) => b - a)
    .map((year) => {
      const list = (known.get(year) ?? []).slice().sort((a, b) => b.shelfAt - a.shelfAt || a.id.localeCompare(b.id))
      return { key: String(year), title: String(year), count: list.length, games: list }
    })
  if (unknown.length) {
    const list = unknown.slice().sort((a, b) => a.title.localeCompare(b.title, 'zh') || a.id.localeCompare(b.id))
    groups.push({ key: 'unknown', title: '封盘年份未知', count: list.length, games: list })
  }
  return groups
}

/** 相册卡片摘要。notes 为 null 表示手账条数还没读到，不能当成 0。 */
export function albumStoryLine(days: number, notes: number | null, goals: number, phase: 'loading' | 'ok' | 'failed'): string {
  if (phase === 'loading') return '正在读取手账'
  if (phase !== 'ok' || notes == null) {
    return goals > 0 ? `达成目标 ${goals} · 手账数量暂未读取` : '手账数量暂未读取'
  }
  if (days === 0 && notes === 0 && goals === 0) return '尚未留下记录'
  if (days === 0 && notes === 0) return `已达成 ${goals} 项目标`
  return `已游玩 ${days} 天 · ${notes} 条手账`
}

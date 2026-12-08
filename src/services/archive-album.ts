/** 归档室按最近一次封盘的上海年份分组。小于可信下界或晚于本次计算的时间归入未知。 */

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
    groups.push({ key: 'unknown', title: '归档年份未知', count: list.length, games: list })
  }
  return groups
}

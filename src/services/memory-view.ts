import type { Game, JournalRecord } from '../types/catalog'
import { shanghaiToday } from './journal-date'

export type MemoryRow = { key: string; kind: 'played' | 'goals'; text: string }
export type MemoryDay = { day: string; label: string; rows: MemoryRow[] }

export function memoryTimeline(game: Game | undefined, today = shanghaiToday()): MemoryDay[] {
  if (!game) return []
  const map = new Map<string, MemoryRow[]>()
  for (const plan of game.plans ?? []) {
    const day = shanghaiToday(plan.at)
    if (!plan.played && day > today) continue
    const done = (plan.tasks ?? []).filter((task) => task.done).map((task) => task.text)
    if (plan.played) {
      const list = map.get(day) ?? []
      list.push({ key: plan.id, kind: 'played', text: done.length ? done.join('、') : '这天玩过' })
      map.set(day, list)
    } else if (done.length) {
      const list = map.get(day) ?? []
      list.push({ key: plan.id, kind: 'goals', text: done.join('、') })
      map.set(day, list)
    }
  }
  return [...map.keys()].sort((a, b) => (a < b ? 1 : -1)).map((day) => ({
    day,
    label: day.replace('-', '年').replace('-', '月') + '日',
    rows: map.get(day) ?? [],
  }))
}

export function momentNeedsFull(text: string) {
  return text.split('\n').length > 4 || Array.from(text).length > 72
}

export function momentTag(featured: boolean, usingFeatured: boolean) {
  return usingFeatured && featured ? '精选' : '手账'
}

/** 精选成功且有内容才用精选。普通列表失败时不把已有瞬间清成空数组。 */
export function pickMoments(
  featuredOk: boolean,
  featuredItems: JournalRecord[],
  plainOk: boolean,
  plainItems: JournalRecord[],
): { items: JournalRecord[] | null; usingFeatured: boolean; featuredFailed: boolean } {
  if (featuredOk && featuredItems.length) {
    return { items: featuredItems.slice(0, 3), usingFeatured: true, featuredFailed: false }
  }
  if (plainOk) {
    return { items: plainItems.slice(0, 3), usingFeatured: false, featuredFailed: !featuredOk }
  }
  return { items: null, usingFeatured: false, featuredFailed: !featuredOk }
}

/** 没有可用的新列表时不能记成成功。有旧内容则保留为上次读取。 */
export function momentListStatus(
  featuredOk: boolean,
  featuredItems: JournalRecord[],
  plainOk: boolean,
  plainItems: JournalRecord[],
  hadList: boolean,
): {
  state: 'ok' | 'stale' | 'failed'
  items: JournalRecord[] | null
  usingFeatured: boolean
  featuredFailed: boolean
} {
  const picked = pickMoments(featuredOk, featuredItems, plainOk, plainItems)
  if (picked.items) {
    return {
      state: 'ok',
      items: picked.items,
      usingFeatured: picked.usingFeatured,
      featuredFailed: picked.featuredFailed,
    }
  }
  return {
    state: hadList ? 'stale' : 'failed',
    items: null,
    usingFeatured: false,
    featuredFailed: picked.featuredFailed,
  }
}

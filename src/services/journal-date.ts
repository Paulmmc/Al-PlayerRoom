import type { JournalKind } from '../types/catalog'

export const JOURNAL_KINDS: { id: JournalKind; label: string }[] = [
  { id: 'note', label: '随记' },
  { id: 'progress', label: '进度' },
  { id: 'completion', label: '通关' },
  { id: 'screenshot', label: '截图' },
]

export function journalKindLabel(kind: string) {
  return JOURNAL_KINDS.find((item) => item.id === kind)?.label || '随记'
}

export function shanghaiToday(now = Date.now()) {
  const shifted = new Date(now + 8 * 3600 * 1000)
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${shifted.getUTCFullYear()}-${month}-${day}`
}

export function journalDateLabel(entryDate: string) {
  const [year, month, day] = entryDate.split('-')
  if (!year || !month || !day) return entryDate
  if (year === shanghaiToday().slice(0, 4)) return `${Number(month)}月${Number(day)}日`
  return `${year}年${Number(month)}月${Number(day)}日`
}

export function journalFullDate(entryDate: string) {
  const [year, month, day] = entryDate.split('-')
  if (!year || !month || !day) return entryDate
  return `${year}年${Number(month)}月${Number(day)}日`
}

export function monthTitle(month: string) {
  const [year, value] = month.split('-')
  if (!year || !value) return month
  return `${year}年${Number(value)}月`
}

export function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split('-').map((part) => Number(part))
  const date = new Date(Date.UTC(year, value - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function countPoints(value: string) {
  return Array.from(value).length
}

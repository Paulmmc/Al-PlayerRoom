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

const SHANGHAI_WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

/** 0–4 与 18–23 为晚上好，5–11 为早上好，12–17 为下午好。小时取上海时间。 */
export function shanghaiGreeting(now = Date.now()) {
  const hour = new Date(now + 8 * 3600 * 1000).getUTCHours()
  if (hour < 5 || hour >= 18) return '晚上好'
  if (hour < 12) return '早上好'
  return '下午好'
}

/** 星期与 shanghaiToday 同一天，不读取设备本地星期。 */
export function shanghaiWeekday(now = Date.now()) {
  const [year, month, day] = shanghaiToday(now).split('-').map((part) => Number(part))
  return SHANGHAI_WEEKDAYS[new Date(Date.UTC(year, (month || 1) - 1, day || 1)).getUTCDay()]
}

/** 下一次问候或日期会变化的上海时刻。 */
export function msUntilShanghaiChange(now = Date.now()) {
  const shifted = new Date(now + 8 * 3600 * 1000)
  const hour = shifted.getUTCHours()
  const marks = [5, 12, 18, 24]
  const nextHour = marks.find((mark) => mark > hour) ?? 24
  const nextUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), nextHour) - 8 * 3600 * 1000
  return Math.max(1000, nextUtc - now)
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

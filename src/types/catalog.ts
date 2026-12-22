export type Platform = 'switch' | 'ps5' | 'steam'

export const CURRENT_PLAYER_ID = 'p-me'

export const PLATFORM_LABELS: Record<Platform, string> = {
  switch: 'Switch',
  ps5: 'PS5',
  steam: 'Steam',
}

export const PLATFORMS: Platform[] = ['switch', 'ps5', 'steam']

export type PlayStatus = 'backlog' | 'playing' | 'done' | 'shelved'

export const PLAY_STATUSES: PlayStatus[] = ['playing', 'backlog', 'done', 'shelved']

export const STATUS_LABELS: Record<PlayStatus, string> = {
  backlog: '想玩',
  playing: '在玩',
  done: '已通关',
  shelved: '搁置',
}

export const STATUS_COLORS: Record<PlayStatus, string> = {
  backlog: '#8b9cff',
  playing: '#3DDC97',
  done: '#E8B84A',
  shelved: '#6b7388',
}

export interface Player {
  avatarId?: string
  local?: boolean
  linked?: boolean
  id: string
  name: string
  bio: string
  /** Single letter used as avatar badge when no image is available */
  initial: string
  accent: string
}

export type JournalKind = 'note' | 'progress' | 'completion' | 'screenshot'

export interface JournalImageRef {
  id: string
  assetId: string
  url: string
  width: number | null
  height: number | null
}

export interface JournalGameBrief {
  userGameId: string
  gameId: string
  title: string
  platform: Platform
  coverImage: string
  removed: boolean
}

export interface JournalRecord {
  id: string
  entryDate: string
  at: number
  text: string
  kind: JournalKind
  featured: boolean
  version: number
  createdAt: string
  updatedAt: string
  images: JournalImageRef[]
  imageUnavailable: boolean
  editable: boolean
  game: JournalGameBrief
}

export interface JournalStats {
  entries: number
  games: number
  featured: number
  months: { month: string; count: number }[]
  nextMonthCursor: string | null
}

export interface JournalReview {
  month: string
  entries: number
  games: number
  featured: number
  covers: { userGameId: string; title: string; coverImage: string }[]
  items: JournalRecord[]
  usingRecent: boolean
}

export interface JournalEntry {
  id: string
  /** Shanghai midnight timestamp for the entry's day */
  at: number
  /** Trimmed, at most 1000 Unicode code points */
  text: string
  /** First image URL, or empty */
  image: string
  entryDate?: string
  kind?: JournalKind
  featured?: boolean
  version?: number
  images?: JournalImageRef[]
  imageUnavailable?: boolean
}

export interface CatalogEdition {
  gameId: string
  editionId: string
  title: string
  originalTitle?: string
  aliases?: string[]
  details?: Record<string,string>
  summary: string
  tags: string[]
  platform: Platform
  coverImage: string
  coverColor: string
  status: 'active' | 'archived'
  owned: boolean
  userGameId: string | null
}

export interface PlanTask {
  id: string
  text: string
  done: boolean
}

export interface PlayPlan {
  id: string
  /** Local midnight of the planned day */
  at: number
  /** false means not played yet */
  played: boolean
  /** Increases when the plan, its tasks, or played changes */
  version?: number
  /** Tasks for that day, in display order. Empty means none. */
  tasks?: PlanTask[]
  /** Legacy single aim. Migrated into tasks and not shown. */
  target?: string
}

export interface Game {
  version?: number
  id: string
  /** 资料库版本。专属目标按它匹配，旧缓存里可能没有。 */
  editionId?: string
  title: string
  originalTitle?: string
  aliases?: string[]
  details?: Record<string,string>
  summary: string
  tags: string[]
  platform: Platform
  playerId: string
  /** Fallback accent when image missing */
  coverColor: string
  /** Seed / default cover under /static/games */
  coverImage: string
  status: PlayStatus
  /** Player note, at most 40 characters */
  note: string
  journal: JournalEntry[]
  /** Planned play days. Missing storage is treated as none. */
  plans?: PlayPlan[]
  /** Whether this game sits on its platform shelf */
  onShelf: boolean
  /**
   * 最近一次封盘的毫秒时间，按 Asia/Shanghai 取年份。越大越新。
   * 开封时为 0。旧数据里可能仍是很小的排序数字，不能当成真实日期。
   */
  shelfAt: number
}

export type GamePatch = Partial<
  Pick<
    Game,
    | 'title'
    | 'summary'
    | 'coverImage'
    | 'platform'
    | 'tags'
    | 'status'
    | 'note'
    | 'onShelf'
  >
>

export type AddGameInput = {
  title: string
  summary?: string
  platform: Platform
  coverImage?: string
  coverColor?: string
  tags?: string[]
  status?: PlayStatus
  note?: string
}

export type GamesByPlatform = Record<Platform, Game[]>

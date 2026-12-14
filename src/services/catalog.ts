import { reactive } from 'vue'
import { mePlayer, seedGames } from '../data/catalog'
import { catalogGames } from '../data/game-catalog'
import type {
  AddGameInput,
  CatalogEdition,
  Game,
  GamePatch,
  GamesByPlatform,
  JournalKind,
  JournalRecord,
  JournalReview,
  JournalStats,
  Platform,
  PlayStatus,
  Player,
} from '../types/catalog'
import {
  CURRENT_PLAYER_ID,
  PLATFORM_LABELS,
  PLATFORMS,
} from '../types/catalog'
import {
  findMyGameIndex,
  getGames,
  replaceOwned,
  setGames,
  setLibraryError,
} from './game-store'
import { api } from './api'
import type { ApiFailure } from './api'
import { latestSuccess } from './latest-result'
import { isPlayStatus, normalizeNote } from './normalize'

export {
  addPlanTask,
  addPlayPlan,
  addPlayPlans,
  explainPlanRange,
  newerPlanFirst,
  removePlanTask,
  removePlayPlan,
  reschedulePlayPlan,
  restorePlayPlan,
  setPlanPlayed,
  setPlanTask,
  updatePlanTaskText,
  updatePlayPlan,
} from './plans'
export { dateInputText, parseDateInput } from './plan-range'
export { localMidnight } from './normalize'
export { libraryError } from './game-store'

const COVER_COLORS = [
  '#2F6B4A',
  '#C43B3B',
  '#6B4A1B',
  '#2B4A6F',
  '#8B3A1A',
  '#1A1F3A',
  '#7C5CFF',
  '#2EC4B6',
]

const livePlayer = reactive({ ...mePlayer })
let shownPlayerId = CURRENT_PLAYER_ID

const readLibrary = latestSuccess<Game[]>({
  load: () => api<Game[]>('GET', '/me/games'),
  commit: (list) => {
    const id = list.find((game) => game.playerId)?.playerId
    if (id) shownPlayerId = id
    setGames(list)
    setLibraryError('')
  },
  fail: (error) => {
    setLibraryError((error as ApiFailure).message || '游戏库暂时没有连上')
  },
})

async function refreshPlayer() {
  try {
    const profile = await api<{ id: string; name: string; bio: string }>('GET', '/me')
    if (profile.name) {
      livePlayer.name = profile.name
      livePlayer.initial = Array.from(profile.name)[0] || '我'
    }
    if (typeof profile.bio === 'string') livePlayer.bio = profile.bio
  } catch {
    /* 称呼保留上次读到的 */
  }
}

export function reloadFromStorage() {
  return Promise.all([refreshPlayer(), readLibrary()]).then(([, ok]) => ok)
}

export async function searchCatalog(platform?: Platform, q?: string, cursor?: string) {
  const query = [
    `platform=${platform || ''}`,
    `q=${encodeURIComponent(q || '')}`,
    `pageSize=20`,
    cursor ? `cursor=${encodeURIComponent(cursor)}` : '',
  ].filter(Boolean).join('&')
  return api<{ items: CatalogEdition[]; nextCursor: string | null }>('GET', `/catalog/games?${query}`)
}

export async function getEdition(editionId: string) {
  return api<CatalogEdition>('GET', `/catalog/editions/${editionId}`)
}

export async function joinEdition(editionId: string) {
  const result = await api<{ status: string; game: Game }>('POST', '/me/games', { editionId })
  replaceOwned(result.game)
  return result
}

export function listMyGames(): Game[] {
  return getGames().filter((game) => game.playerId === shownPlayerId)
}

/** 资料库：仅该平台的正例种子 + game-catalog（封面按平台循环本地图） */
export function listCatalogByPlatform(platform: Platform): Game[] {
  const ownedNames = new Set(
    seedGames.filter((game) => game.platform === platform).map((game) => game.title),
  )
  const fromSeed = seedGames.filter((game) => game.platform === platform)
  const fromDb = catalogGames.filter(
    (game) => game.platform === platform && !ownedNames.has(game.title),
  )
  return [...fromSeed, ...fromDb]
}

export function listGames(): Game[] {
  return listMyGames()
}

export function getGame(id: string): Game | undefined {
  return listMyGames().find((game) => game.id === id)
}

export function getPlayer(id: string): Player | undefined {
  if (id === CURRENT_PLAYER_ID || !id || id === livePlayer.id) return livePlayer
  return undefined
}

export function getMe(): Player {
  return livePlayer
}

export function listGamesByPlayer(playerId: string): Game[] {
  if (playerId !== CURRENT_PLAYER_ID) {
    return []
  }
  return listMyGames()
}

export function listMyGamesFiltered(platform: Platform, status?: PlayStatus): Game[] {
  return listMyGames().filter(
    (game) => game.platform === platform && (!status || game.status === status),
  )
}

export function countMyGamesByStatus(): Record<PlayStatus, number> {
  const counts: Record<PlayStatus, number> = {
    playing: 0,
    backlog: 0,
    done: 0,
    shelved: 0,
  }
  for (const game of listMyGames()) {
    counts[game.status] += 1
  }
  return counts
}

export function listMyGamesByPlatform(platform: Platform): Game[] {
  return listMyGamesFiltered(platform)
}

export function listShelfGames(platform: Platform): Game[] {
  return listMyGames()
    .filter((game) => game.platform === platform && game.onShelf)
    .sort((a, b) => b.shelfAt - a.shelfAt)
}

export function listSealedGames(): Game[] {
  return listMyGames()
    .filter((game) => game.onShelf)
    .sort((a, b) => b.shelfAt - a.shelfAt)
}

async function owned(path: string, method: string, body?: unknown) {
  const game = await api<Game>(method, path, body)
  replaceOwned(game)
  return game
}

export async function setOnShelf(id: string, on: boolean): Promise<Game | undefined> {
  const current = getGames().find((game) => game.id === id)
  if (current?.onShelf === on) return current
  try {
    return await owned(`/me/games/${id}`, 'PATCH', { onShelf: on, version: current && 'version' in current ? (current as Game & { version?: number }).version : undefined })
  } catch (error) {
    if ((error as ApiFailure).code === 'shelf_full') return undefined
    return undefined
  }
}

export async function updateGame(id: string, patch: GamePatch): Promise<Game | undefined> {
  const current = getGames().find((game) => game.id === id)
  try {
    return await owned(`/me/games/${id}`, 'PATCH', {
      status: patch.status && isPlayStatus(patch.status) ? patch.status : undefined,
      note: patch.note !== undefined ? normalizeNote(patch.note) : undefined,
      version: current && 'version' in current ? (current as Game & { version?: number }).version : undefined,
    })
  } catch {
    return undefined
  }
}

export async function removeGame(id: string): Promise<boolean> {
  try {
    await api('DELETE', `/me/games/${id}`)
    setGames(getGames().filter((game) => game.id !== id))
    return true
  } catch {
    return false
  }
}

export async function journalCount(userGameId: string) {
  return api<{ entries: number }>('GET', `/me/games/${encodeURIComponent(userGameId)}/journal-count`)
}

export async function listJournals(query: {
  userGameId?: string
  month?: string
  kind?: string
  featured?: boolean
  cursor?: string
}) {
  const parts = [
    'pageSize=20',
    query.userGameId ? `userGameId=${encodeURIComponent(query.userGameId)}` : '',
    query.month ? `month=${encodeURIComponent(query.month)}` : '',
    query.kind ? `kind=${encodeURIComponent(query.kind)}` : '',
    query.featured ? 'featured=true' : '',
    query.cursor ? `cursor=${encodeURIComponent(query.cursor)}` : '',
  ].filter(Boolean)
  return api<{ items: JournalRecord[]; nextCursor: string | null }>('GET', `/me/journals?${parts.join('&')}`)
}

export async function journalStats(monthCursor?: string) {
  const path = monthCursor ? `/me/journals/stats?monthCursor=${encodeURIComponent(monthCursor)}` : '/me/journals/stats'
  return api<JournalStats>('GET', path)
}

export async function journalReview(month: string) {
  return api<JournalReview>('GET', `/me/journals/review?month=${encodeURIComponent(month)}`)
}

export async function getJournal(id: string) {
  return api<JournalRecord>('GET', `/me/journals/${id}`)
}

export async function createJournal(
  gameId: string,
  input: { entryDate: string; text: string; kind: JournalKind; images: { assetId: string }[]; idempotencyKey: string },
) {
  const result = await api<{ entry: JournalRecord; game: Game }>('POST', `/me/games/${gameId}/journals`, input)
  replaceOwned(result.game)
  return result.entry
}

export async function patchJournal(
  entryId: string,
  patch: { entryDate?: string; text?: string; kind?: JournalKind; images?: { assetId: string }[]; featured?: boolean; version: number },
) {
  const result = await api<{ entry: JournalRecord; game: Game }>('PATCH', `/me/journals/${entryId}`, patch)
  replaceOwned(result.game)
  return result.entry
}

export async function deleteJournal(entryId: string, version: number) {
  const result = await api<{ ok: boolean; game: Game }>('DELETE', `/me/journals/${entryId}`, { version })
  replaceOwned(result.game)
  return true
}

export function listGamesByPlatform(platform: Platform): Game[] {
  return listMyGamesByPlatform(platform)
}

export function listGamesByPlayerGrouped(playerId: string): GamesByPlatform {
  const owned = listGamesByPlayer(playerId)
  return {
    switch: owned.filter((game) => game.platform === 'switch'),
    ps5: owned.filter((game) => game.platform === 'ps5'),
    steam: owned.filter((game) => game.platform === 'steam'),
  }
}

export function listMyGamesGrouped(): GamesByPlatform {
  return listGamesByPlayerGrouped(CURRENT_PLAYER_ID)
}

export function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform]
}

export function gameCover(game: Game): string {
  return game.coverImage || ''
}

export function searchMyGames(keyword: string): Game[] {
  const q = keyword.trim().toLowerCase()
  const mine = listMyGames()
  if (!q) {
    return mine
  }

  return mine.filter((game) => {
    const label = PLATFORM_LABELS[game.platform].toLowerCase()
    const haystack = [
      game.title,
      game.summary,
      ...game.tags,
      game.platform,
      label,
      game.note,
      ...game.journal.map((entry) => entry.text),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}

export function searchGames(keyword: string): Game[] {
  return searchMyGames(keyword)
}

export { PLATFORMS, PLATFORM_LABELS, CURRENT_PLAYER_ID }

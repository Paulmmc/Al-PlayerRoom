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
import { isPlayStatus, normalizeNote } from './normalize'

export { explainPlanRange, newerPlanFirst } from './plans'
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

export async function reloadFromStorage() {
  try {
    const list = await api<Game[]>('GET', '/me/games')
    setGames(list)
    setLibraryError('')
    return true
  } catch (error) {
    setLibraryError((error as ApiFailure).message || '游戏库暂时没有连上')
    return false
  }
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
  return getGames().filter((game) => game.playerId === CURRENT_PLAYER_ID)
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
  if (id === CURRENT_PLAYER_ID || !id) {
    return mePlayer
  }
  return id === mePlayer.id ? mePlayer : undefined
}

export function getMe(): Player {
  return mePlayer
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

async function owned(path: string, method: string, body?: unknown) {
  const game = await api<Game>(method, path, body)
  replaceOwned(game)
  return game
}

function failCode(error: unknown) {
  return (error as ApiFailure).code || 'failed'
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

export async function addPlayPlan(gameId: string, at: number, tasks: string[] = []) {
  try {
    return await owned(`/me/games/${gameId}/plans`, 'POST', { at, tasks })
  } catch (error) {
    const code = failCode(error)
    if (code === 'duplicate' || code === 'invalid' || code === 'too_many') return code
    return 'failed' as const
  }
}

export async function addPlayPlans(gameId: string, startAt: number, endAt: number, tasks: string[] = []) {
  try {
    const result = await api<{ game: Game; added: number; skipped: number }>('POST', `/me/games/${gameId}/plans/batch`, { startAt, endAt, tasks })
    replaceOwned(result.game)
    return { status: 'saved' as const, added: result.added, skipped: result.skipped }
  } catch (error) {
    const code = failCode(error)
    if (code === 'duplicate') return { status: 'duplicate' as const }
    if (code === 'invalid') return { status: 'invalid' as const }
    if (code === 'inverted') return { status: 'inverted' as const }
    if (code === 'too_long') return { status: 'too-long' as const }
    if (code === 'too_many') return { status: 'too-many' as const }
    if (code === 'not_found') return { status: 'missing' as const }
    return { status: 'failed' as const }
  }
}

export async function setPlanPlayed(gameId: string, planId: string, played: boolean, version?: number) {
  try {
    return await owned(`/me/plans/${planId}`, 'PATCH', { played, version })
  } catch (error) {
    const code = failCode(error)
    if (code === 'conflict') return 'conflict' as const
    if (code === 'missing' || code === 'not_found') return 'missing' as const
    return 'failed' as const
  }
}

export async function setPlanTask(gameId: string, planId: string, taskId: string, done: boolean, version?: number) {
  return patchPlanTask(planId, { done, version }, taskId)
}

export async function addPlanTask(gameId: string, planId: string, text: string, version: number | undefined, idempotencyKey: string) {
  try {
    return await owned(`/me/plans/${planId}/tasks`, 'POST', { text, version, idempotencyKey })
  } catch (error) {
    return taskFailure(error)
  }
}

export async function updatePlanTaskText(gameId: string, planId: string, taskId: string, text: string, version?: number) {
  return patchPlanTask(planId, { text, version }, taskId)
}

export async function removePlanTask(gameId: string, planId: string, taskId: string, version?: number) {
  try {
    return await owned(`/me/plans/${planId}/tasks/${taskId}`, 'DELETE', { version })
  } catch (error) {
    return taskFailure(error)
  }
}

function taskFailure(error: unknown) {
  const code = failCode(error)
  if (code === 'conflict') return 'conflict' as const
  if (code === 'too_many') return 'too_many' as const
  if (code === 'invalid') return 'invalid' as const
  if (code === 'missing' || code === 'not_found') return 'missing' as const
  return 'failed' as const
}

async function patchPlanTask(planId: string, body: { done?: boolean; text?: string; version?: number }, taskId?: string) {
  const path = taskId ? `/me/plans/${planId}/tasks/${taskId}` : `/me/plans/${planId}/tasks`
  try {
    return await owned(path, 'PATCH', body)
  } catch (error) {
    return taskFailure(error)
  }
}

export async function updatePlayPlan(
  gameId: string,
  planId: string,
  patch: { at?: number; tasks?: { id?: string; text: string; done?: boolean }[]; version?: number },
) {
  try {
    return await owned(`/me/plans/${planId}`, 'PATCH', patch)
  } catch (error) {
    const code = failCode(error)
    if (code === 'duplicate') return 'duplicate' as const
    if (code === 'invalid' || code === 'too_many') return 'invalid' as const
    if (code === 'conflict') return 'conflict' as const
    if (code === 'missing' || code === 'not_found') return 'missing' as const
    return 'failed' as const
  }
}

export async function reschedulePlayPlan(gameId: string, planId: string, at: number, version?: number) {
  const result = await updatePlayPlan(gameId, planId, { at, version })
  if (result === 'missing') return undefined
  return result
}

export async function removePlayPlan(gameId: string, planId: string) {
  try {
    await owned(`/me/plans/${planId}`, 'DELETE')
    return true
  } catch {
    return false
  }
}

export async function restorePlayPlan(gameId: string, plan: { id: string; at: number; played?: boolean; tasks?: { id?: string; text: string; done?: boolean }[] }) {
  try {
    return await owned(`/me/plans/${plan.id}/restore`, 'POST', { userGameId: gameId, at: plan.at, played: plan.played, tasks: plan.tasks ?? [] })
  } catch (error) {
    const code = failCode(error)
    if (code === 'duplicate') return 'duplicate' as const
    return 'failed' as const
  }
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

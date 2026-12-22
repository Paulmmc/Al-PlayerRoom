import type { Game } from '../types/catalog'

let games: Game[] = []
let loadError = ''
let owner = ''
let revision = 0
let loaded = false

export const libraryRevision = () => revision
export const libraryLoaded = () => loaded
export const libraryOwner = () => owner

export function selectOwner(id: string) {
  if (!id || id === owner) return
  if (owner) {
    games = []
    loadError = ''
    loaded = false
    revision++
  }
  owner = id
}

export function acceptLibrary(next: Game[]) {
  if (next.length) selectOwner(next[0].playerId)
  games = next.filter(game => game.playerId === owner)
  loaded = true
  loadError = ''
}

export function getGames(): Game[] {
  return games
}

function setGames(next: Game[]) {
  revision++
  games = next
}

export function libraryError() {
  return loadError
}

export function setLibraryError(message: string) {
  loadError = message
}

export function replaceGame(index: number, next: Game): Game {
  const list = getGames()
  setGames([...list.slice(0, index), next, ...list.slice(index + 1)])
  return next
}

export function saveGames() {}

export function removeOwned(id: string) {
  setGames(games.filter(game => game.id !== id))
}

export function replaceOwned(game: Game) {
  if (owner && owner !== game.playerId) return
  selectOwner(game.playerId)
  const index = games.findIndex((item) => item.id === game.id)
  setGames(index < 0 ? [...games, game] : [...games.slice(0, index), game, ...games.slice(index + 1)])
}

export function findMyGameIndex(id: string): number {
  return games.findIndex((game) => game.id === id)
}

export function reloadFromStorage(): void {}

export function resetLibrary(): void {
  owner = ''
  loadError = ''
  loaded = false
  setGames([])
}

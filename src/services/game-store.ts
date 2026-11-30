import type { Game } from '../types/catalog'

let games: Game[] = []
let loadError = ''

export function getGames(): Game[] {
  return games
}

export function setGames(next: Game[]) {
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

export function replaceOwned(game: Game) {
  const index = games.findIndex((item) => item.id === game.id)
  games = index < 0 ? [...games, game] : [...games.slice(0, index), game, ...games.slice(index + 1)]
}

export function findMyGameIndex(id: string): number {
  return games.findIndex((game) => game.id === id)
}

export function reloadFromStorage(): void {}

export function resetLibrary(): void {
  games = []
}

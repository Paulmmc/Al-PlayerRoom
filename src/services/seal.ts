/** 已封盘：onShelf 为真。界面可以看记录，不能新开排期或写手账。 */

export const sealedPlanMessage = '已封盘，不能排期'
export const sealedJournalMessage = '已封盘，不能写手账'
export const sealedDetailState = '已封盘，不能排期或写手账'

export function isSealed(game: { onShelf?: boolean } | null | undefined) {
  return game?.onShelf === true
}

export function openGames<T extends { onShelf?: boolean }>(games: T[]) {
  return games.filter((game) => !isSealed(game))
}

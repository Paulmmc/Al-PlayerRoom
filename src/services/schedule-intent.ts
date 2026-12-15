/** Day the year shelf or homepage asks the schedule page to show in week view. */
let pending: number | null = null
/** Homepage asks the schedule page to open the existing create sheet on this day. Consumed once. */
let pendingCreate: { day: number; gameId?: string } | null = null

export function requestWeekDay(day: number): void {
  pending = day
  pendingCreate = null
}

export function requestCreateOnDay(day: number, gameId?: string): void {
  pending = day
  pendingCreate = { day, gameId }
}

export function consumeWeekDay(): number | null {
  const day = pending
  pending = null
  return day
}

export function consumeCreateDay() {
  const intent = pendingCreate
  pendingCreate = null
  return intent
}

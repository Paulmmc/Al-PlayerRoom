/** Day the year shelf or homepage asks the schedule page to show in week view. */
let pending: number | null = null
/** Homepage asks the schedule page to open the existing create sheet on this day. Consumed once. */
let pendingCreate: number | null = null

export function requestWeekDay(day: number): void {
  pending = day
}

export function requestCreateOnDay(day: number): void {
  pending = day
  pendingCreate = day
}

export function consumeWeekDay(): number | null {
  const day = pending
  pending = null
  return day
}

export function consumeCreateDay(): number | null {
  const day = pendingCreate
  pendingCreate = null
  return day
}

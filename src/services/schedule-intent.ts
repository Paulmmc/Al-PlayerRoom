/** Day the year shelf asks the schedule page to show in week view. */
let pending: number | null = null

export function requestWeekDay(day: number): void {
  pending = day
}

export function consumeWeekDay(): number | null {
  const day = pending
  pending = null
  return day
}

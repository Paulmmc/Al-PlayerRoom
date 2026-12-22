import assert from 'node:assert/strict'
import { calendarDays, explainPlanRange, newerPlanFirst, parseDateInput } from '../src/services/plan-range'

export async function checkRange() {
  const { addPlan, addPlanRange, patchPlan } = await import('../server/src/plans')
  const { getOwned } = await import('../server/src/library')
  const day = (s: string) => Date.parse(s + 'T00:00:00+08:00')
  const start = day('2026-11-25')
  const end = day('2026-12-14')
  const id = 'ug2'
  const initial = await addPlan(id, start)
  const first = initial.plans.find(p => p.at === start)!
  await patchPlan(first.id, { played: true, version: first.version })
  const { game, added, skipped } = await addPlanRange(id, start, end)
  assert.equal(added, 19)
  assert.equal(skipped, 1)
  assert.equal(game.plans.find(p => p.id === first.id)?.played, true)
  assert.equal(new Set(game.plans.map(p => p.id)).size, 21)
  assert.equal(game.plans.filter(p => p.played).length, 1)
  await assert.rejects(addPlanRange(id, start, end), { code: 'duplicate' })
  await assert.rejects(addPlan(id, start), { code: 'duplicate' })
  await assert.rejects(addPlanRange(id, end, start), { code: 'inverted' })
  await assert.rejects(addPlanRange(id, NaN, end), { code: 'invalid' })
  await assert.rejects(addPlanRange('missing', start, end), { code: 'not_found' })
  await assert.rejects(addPlanRange(id, day('2028-01-01'), day('2029-01-01')), { code: 'too_long' })
  assert.equal((await addPlanRange(id, day('2028-01-01'), day('2028-12-31'))).added, 366)
  assert.equal((await getOwned(id)).plans.length, 387)
  const local = parseDateInput
  assert.ok(Number.isNaN(local('2025-02-29')))
  assert.deepEqual(explainPlanRange(local('2024-02-28'), local('2024-03-01'), new Set([local('2024-02-29')])),
    { status: 'ready', total: 3, added: 2, skipped: 1 })
  for (const [from, to, count] of [['2026-12-30', '2027-01-02', 4], ['2026-03-07', '2026-03-09', 3]] as const) {
    const days = calendarDays(local(from), local(to))
    assert.equal(days.length, count)
  }
  assert.ok(newerPlanFirst('p-100-2', 'p-100-1') < 0)
}

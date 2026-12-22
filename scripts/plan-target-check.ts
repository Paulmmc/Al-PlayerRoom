import assert from 'node:assert/strict'
import { normalizeTarget } from '../src/services/normalize'

export async function checkTargets() {
  const { addPlan, addPlanRange, patchPlan } = await import('../server/src/plans')
  assert.equal(normalizeTarget('  探索  '), '探索')
  assert.equal(normalizeTarget(' \n '), '')
  assert.equal(normalizeTarget(' 探索\n弓箭 '), '探索\n弓箭')
  assert.equal(Array.from(normalizeTarget('🙂'.repeat(81))).length, 80)
  assert.equal(normalizeTarget(12), '')
  const mid = Date.parse('2026-11-29T00:00:00+08:00')
  const id = 'ug3'
  await addPlan(id, mid, { tasks: ['挑战灵魂大师'] })
  const batch = await addPlanRange(id, mid - 86400000, mid + 86400000, undefined, ['探索泪水之城'])
  assert.equal(batch.added, 2)
  assert.equal(batch.skipped, 1)
  const kept = batch.game.plans.find(p => p.at === mid)!
  const added = batch.game.plans.find(p => p.at === mid - 86400000)!
  assert.equal(kept.tasks[0].text, '挑战灵魂大师')
  assert.equal(added.tasks[0].text, '探索泪水之城')
  const cleared = await patchPlan(added.id, { tasks: [], version: added.version })
  assert.equal(cleared.plans.find(p => p.id === added.id)?.tasks.length, 0)
  const moved = await patchPlan(kept.id, { at: mid + 864000000, version: kept.version })
  const plan = moved.plans.find(p => p.id === kept.id)!
  assert.equal(plan.tasks[0].text, '挑战灵魂大师')
  const played = await patchPlan(plan.id, { played: true, version: plan.version })
  assert.equal(played.plans.find(p => p.id === kept.id)?.tasks[0].done, true)
}

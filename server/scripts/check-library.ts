import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { isolated, fixture } from './test-db'
import { checkRange } from '../../scripts/plan-range-check'
import { checkTargets } from '../../scripts/plan-target-check'

isolated(async pool => {
  const { getOwned, listOwned, patchOwned } = await import('../src/library')
  const plans = await import('../src/plans')
  const journal = await import('../src/journal')
  await fixture(pool, 6)
  await pool.query(`
    INSERT INTO users(id,nickname) VALUES ('other','other');
    UPDATE user_games SET user_id='other' WHERE id='ug5';
    UPDATE user_games SET removed_at=now() WHERE id='ug6';
    INSERT INTO journal_entries(id,user_game_id,at,entry_date)
      SELECT 'z'||i,'ug4',0,'2026-01-02' FROM generate_series(1,4) i;
    INSERT INTO journal_images VALUES ('second','jug1','ajug2',1);
  `)
  const games = await listOwned()
  assert.deepEqual(games.map(g => g.id), ['ug1','ug2','ug3','ug4'])
  assert.deepEqual(games[3].journal.map(j => j.id), ['z4','z3','z2'])
  assert.equal(games[3].journal[0].images.length, 0)
  assert.deepEqual(games[0].journal[0].images.map(i => i.assetId), ['ajug1','ajug2'])
  for (const game of games) assert.deepEqual(await getOwned(game.id), game)

  const id = 'ug1'
  await assert.rejects(patchOwned(id, { note: 'x' }), { code: 'invalid' })
  await assert.rejects(patchOwned('ug5', { version: 1 }), { code: 'not_found' })
  const saved = await patchOwned(id, { note: ' ok ', onShelf: true, version: 1 })
  assert.equal(saved.version, 2)
  assert.equal(saved.note, 'ok')
  assert.ok(saved.onShelf && saved.shelfAt > 0)
  assert.equal((await patchOwned(id, { note: 'next', version: 2 })).shelfAt, saved.shelfAt)
  const opened = await patchOwned(id, { note: '', onShelf: false, version: 3 })
  assert.equal(opened.note, '')
  assert.equal(opened.shelfAt, 0)
  const race = await Promise.allSettled([
    patchOwned(id, { version: 4, note: 'winner' }),
    patchOwned(id, { version: 4, onShelf: true }),
  ])
  assert.equal(race.filter(r => r.status === 'fulfilled').length, 1)
  assert.ok(race.some(r => r.status === 'rejected' && r.reason.code === 'conflict'))
  const after = await getOwned(id)
  assert.equal(after.version, 5)
  assert.equal(after.note, after.onShelf ? '' : 'winner')

  // 先占住父行，再按顺序排入两个写入，等数据库确认阻塞后才释放。
  async function ordered(first: () => Promise<unknown>, second: () => Promise<unknown>) {
    const guard = await pool.connect()
    let committed = false
    await guard.query('BEGIN')
    try {
      await guard.query("SELECT id FROM user_games WHERE id='ug1' FOR UPDATE")
      const pending = []
      for (const write of [first, second]) {
        pending.push(write().then(() => 'ok', error => error.code))
        for (let i = 0; ; i++) {
          const result = await pool.query(`SELECT pid FROM pg_stat_activity
            WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid)) > 0`)
          if (result.rowCount === pending.length) break
          if (i >= 100) throw new Error('写入没有等待游戏行锁')
          await sleep(10)
        }
      }
      await guard.query('COMMIT')
      committed = true
      return await Promise.all(pending)
    } finally {
      if (!committed) await guard.query('ROLLBACK')
      guard.release()
    }
  }

  const day = Date.parse('2026-03-01T00:00:00+08:00')
  const input = { entryDate: '2025-01-01', text: '记录', idempotencyKey: 'journal-one' }
  const writes = [
    () => plans.addPlan(id, day),
    () => plans.addPlanRange(id, day + 86400000, day + 172800000),
    () => plans.restorePlan(id, { id: 'restored', at: day + 259200000 }),
    () => plans.patchPlan('pug1', { at: day + 345600000 }),
    () => plans.addPlanTask('pug1', '追加', undefined, 'task-one'),
    () => plans.patchPlanTask('pug1', 'tpug1', { text: '改写' }),
    () => journal.createJournal(id, input),
    () => journal.patchJournal('jug1', { text: '修改', version: 1 }),
  ]
  for (const write of writes) {
    for (const sealFirst of [true, false]) {
      const current = await getOwned(id)
      const open = await patchOwned(id, { onShelf: false, version: current.version })
      const seal = () => patchOwned(id, { onShelf: true, version: open.version })
      if (sealFirst) {
        assert.deepEqual(await ordered(seal, write), ['ok', 'sealed'])
        const snapshot = await getOwned(id)
        assert.deepEqual(snapshot.plans, open.plans)
        assert.deepEqual(snapshot.journal, open.journal)
      } else {
        assert.deepEqual(await ordered(write, seal), ['ok', 'ok'])
        assert.ok((await getOwned(id)).onShelf)
      }
    }
  }
  await journal.createJournal(id, input)
  await plans.addPlanTask('pug1', '追加', undefined, 'task-one')
  assert.equal((await getOwned(id)).journal.length, 2)
  await assert.rejects(journal.patchJournal('jug1', { version: 2, featured: true, text: 'x' }), { code: 'sealed' })
  assert.ok((await journal.patchJournal('jug1', { version: 2, featured: true })).featured)
  await plans.patchPlanTask('pug1', 'tpug1', { done: true })
  await plans.patchPlan('pug1', { played: true })
  // 让连续排期的第二天失败，第一天也必须回滚。
  await pool.query("ALTER TABLE play_plans ADD CHECK (plan_date <> DATE '2031-01-02')")
  const start = Date.parse('2031-01-01T00:00:00+08:00')
  await assert.rejects(plans.addPlanRange('ug2', start, start + 172800000), { code: '23514' })
  assert.equal((await getOwned('ug2')).plans.length, 1)
  await checkRange()
  await checkTargets()
  console.log('PASS library, versions, 16 ordered races, sealed actions, ranges and tasks')
}).catch(error => { console.error(error); process.exitCode = 1 })

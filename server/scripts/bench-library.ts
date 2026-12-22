import assert from 'node:assert/strict'
import { isolated, fixture } from './test-db'

isolated(async pool => {
  const { listOwned } = await import('../src/library')
  const original = pool.query.bind(pool)
  let calls = 0
  pool.query = ((...args: any[]) => {
    calls++
    return (original as Function)(...args)
  }) as typeof pool.query
  for (const n of [0, 10, 100, 500]) {
    await pool.query('TRUNCATE games CASCADE; TRUNCATE assets CASCADE')
    await fixture(pool, n)
    const sample = await listOwned()
    assert.equal(sample.length, n)
    const times: number[] = []
    let bytes = 0
    for (let i = 0; i < 30; i++) {
      calls = 0
      const start = performance.now()
      const json = JSON.stringify(await listOwned())
      times.push(performance.now() - start)
      bytes = Buffer.byteLength(json)
      assert.equal(calls, n ? 5 : 1)
    }
    times.sort((a, b) => a - b)
    console.log({ n, calls, bytes, median: (times[14] + times[15]) / 2, p95: times[28] })
  }
}).catch(error => { console.error(error); process.exitCode = 1 })

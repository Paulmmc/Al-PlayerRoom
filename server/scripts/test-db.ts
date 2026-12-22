import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import EmbeddedPostgres from 'embedded-postgres'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'

export async function isolated(run: (pool: Pool) => Promise<void>) {
  const listener = createServer()
  await new Promise<void>((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve))
  const port = (listener.address() as { port: number }).port
  await new Promise<void>(resolve => listener.close(() => resolve()))
  const root = mkdtempSync(join(tmpdir(), 'playerroom-test-'))
  const password = randomUUID()
  const pg = new EmbeddedPostgres({
    databaseDir: join(root, 'db'), port, user: 'roomtest', password, persistent: true,
  })
  process.env.NODE_ENV = 'test'
  process.env.PLAYERROOM_USER = 'p-me'
  process.env.PLAYERROOM_DATABASE_URL = `postgres://roomtest:${password}@127.0.0.1:${port}/postgres`
  process.env.PLAYERROOM_ASSETS = join(root, 'assets')
  await pg.initialise()
  await pg.start()
  try {
    const { pool } = await import('../src/database')
    try {
      const { rows } = await pool.query('SELECT current_user AS name, inet_server_port() AS port')
      assert.deepEqual(rows[0], { name: 'roomtest', port })
      await pool.query(readFileSync(join(__dirname, '../src/schema.sql'), 'utf8'))
      await pool.query(readFileSync(join(__dirname, '../src/catalog.sql'), 'utf8'))
      const { asUser } = await import('../src/actor')
      await asUser('p-me', () => run(pool))
    } finally {
      await pool.end()
    }
  } finally {
    if (process.platform === 'win32') {
      const ctl = join(__dirname, '../node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe')
      execFileSync(ctl, ['stop', '-D', join(root, 'db'), '-m', 'fast'])
    } else await pg.stop()
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
}

export async function fixture(pool: Pool, size: number) {
  await pool.query(`
    INSERT INTO games(id,title) SELECT 'g'||i,'Game '||i FROM generate_series(1,${size}) i;
    INSERT INTO game_editions(id,game_id,platform) SELECT 'e'||id,id,'steam' FROM games;
    INSERT INTO user_games(id,user_id,edition_id) SELECT 'u'||game_id,'p-me',id FROM game_editions;
    INSERT INTO play_plans(id,user_game_id,plan_date,tasks_ready) SELECT 'p'||id,id,'2025-12-31',true FROM user_games;
    INSERT INTO plan_tasks(id,plan_id,body,position) SELECT 't'||id,id,'目标',0 FROM play_plans;
    INSERT INTO journal_entries(id,user_game_id,at,text,entry_date) SELECT 'j'||id,id,0,'记录','2026-01-01' FROM user_games;
    INSERT INTO assets(id,owner_id,storage_key,mime,bytes) SELECT 'a'||id,'p-me',id,'image/jpeg',12 FROM journal_entries;
    INSERT INTO journal_images(id,entry_id,asset_id,position) SELECT 'i'||id,id,'a'||id,0 FROM journal_entries;
  `)
}

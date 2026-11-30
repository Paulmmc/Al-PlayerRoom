import { mkdirSync, readFileSync, existsSync } from 'fs'
import path from 'path'
import EmbeddedPostgres from 'embedded-postgres'
import { Pool } from 'pg'

const root = path.join(__dirname, '..')
const dataDir = path.join(root, 'data', 'pg')
const assetDir = process.env.PLAYERROOM_ASSETS || path.join(root, 'data', 'assets')

export const pool = new Pool({
  host: '127.0.0.1',
  port: 54329,
  user: 'playerroom',
  password: 'playerroom',
  database: 'playerroom',
})

let postgres: EmbeddedPostgres | null = null

export async function startDatabase() {
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(path.join(assetDir, 'covers'), { recursive: true })
  mkdirSync(path.join(assetDir, 'journals'), { recursive: true })
  postgres = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'playerroom',
    password: 'playerroom',
    port: 54329,
    persistent: true,
  })
  if (!existsSync(path.join(dataDir, 'PG_VERSION'))) await postgres.initialise()
  await postgres.start()
  try {
    await postgres.createDatabase('playerroom')
  } catch {
    /* already created */
  }
  await pool.query(readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
}

export function assetRoot() {
  return assetDir
}

export async function stopDatabase() {
  await pool.end()
  await postgres?.stop()
}

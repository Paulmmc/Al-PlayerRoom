import { existsSync, mkdirSync, readFileSync } from 'fs'
import path from 'path'
import EmbeddedPostgres from 'embedded-postgres'
import { Pool } from 'pg'
import { loadConfig } from './config'

const config = loadConfig()

export const pool = config.databaseUrl
  ? new Pool({ connectionString: config.databaseUrl })
  : new Pool({
      host: '127.0.0.1',
      port: config.embedded?.port,
      user: config.embedded?.user,
      password: config.embedded?.password,
      database: config.embedded?.database,
    })

let postgres: EmbeddedPostgres | null = null
let ownsCluster = false

export function assetRoot() {
  return config.assets
}

function ensureAssets() {
  mkdirSync(path.join(config.assets, 'covers'), { recursive: true })
  mkdirSync(path.join(config.assets, 'journals'), { recursive: true })
}

async function usersTable() {
  const ready = await pool.query(`SELECT to_regclass('public.users') AS name`)
  return Boolean(ready.rows[0]?.name)
}

async function openEmbedded(initialise: boolean) {
  const embedded = config.embedded
  if (!embedded) return
  const version = path.join(embedded.dataDir, 'PG_VERSION')
  postgres = new EmbeddedPostgres({
    databaseDir: embedded.dataDir,
    user: embedded.user,
    password: embedded.password,
    port: embedded.port,
    persistent: true,
  })
  if (!existsSync(version)) {
    if (!initialise) throw new Error('数据库还没有建好。在 server 目录运行 npm run db:init')
    mkdirSync(embedded.dataDir, { recursive: true })
    await postgres.initialise()
  }
  try {
    await postgres.start()
    ownsCluster = true
  } catch (error) {
    try {
      await pool.query('SELECT 1')
    } catch {
      throw error
    }
  }
  if (initialise) {
    try {
      await postgres.createDatabase(embedded.database)
    } catch {
      /* already created */
    }
  }
}

/** 连接已经建好的库。不建库，不同步资料，也不清理图片。 */
export async function connectDatabase() {
  await openEmbedded(false)
  ensureAssets()
  if (!(await usersTable())) throw new Error('数据库还没有建好。在 server 目录运行 npm run db:init')
  if (config.production) {
    const found = await pool.query('SELECT 1 FROM users WHERE id = $1', [config.userId])
    if (!found.rowCount) throw new Error('正式环境没有用户 p-me，已停止启动')
  }
}

/** 第一次建库并执行表结构。库已经存在时不再重复执行。 */
export async function initDatabase() {
  await openEmbedded(true)
  if (!config.embedded) await pool.query('SELECT 1')
  ensureAssets()
  if (await usersTable()) {
    console.log('数据库已经建好，没有重复建表')
    return
  }
  await pool.query(readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  console.log('数据库已建好')
}

export async function stopDatabase() {
  await pool.end()
  if (ownsCluster) await postgres?.stop()
}

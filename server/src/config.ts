import path from 'path'

const serverRoot = path.join(__dirname, '..')

export type RuntimeConfig = {
  production: boolean
  host: string
  port: number
  databaseUrl: string | null
  embedded: null | {
    dataDir: string
    port: number
    user: string
    password: string
    database: string
  }
  assets: string
  userId: string
  origins: true | string[]
}

function required(name: string) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`正式环境缺少 ${name}`)
  return value
}

/** 读取启动配置。未设置时沿用本机开发的地址，正式环境必须显式写出。 */
export function loadConfig(): RuntimeConfig {
  const production = process.env.NODE_ENV === 'production'
  const databaseUrl = process.env.PLAYERROOM_DATABASE_URL?.trim() || null
  const userRaw = process.env.PLAYERROOM_USER?.trim() || ''
  const assetsRaw = process.env.PLAYERROOM_ASSETS?.trim() || ''
  const originsRaw = process.env.PLAYERROOM_ORIGINS?.trim() || ''

  if (production) {
    required('PLAYERROOM_HOST')
    required('PLAYERROOM_PORT')
    if (!databaseUrl) throw new Error('正式环境缺少 PLAYERROOM_DATABASE_URL')
    if (!assetsRaw) throw new Error('正式环境缺少 PLAYERROOM_ASSETS')
    if (!path.isAbsolute(assetsRaw)) throw new Error('正式环境的 PLAYERROOM_ASSETS 必须是绝对路径')
    if (userRaw !== 'p-me') throw new Error('正式环境必须把 PLAYERROOM_USER 设为 p-me')
  }

  const port = Number(process.env.PLAYERROOM_PORT || 3000)
  if (!Number.isInteger(port) || port <= 0) throw new Error('PLAYERROOM_PORT 不是有效端口')

  const origins = originsRaw
    ? originsRaw.split(',').map((item) => item.trim()).filter(Boolean)
    : production
      ? []
      : true
  if (Array.isArray(origins) && origins.includes('*')) {
    throw new Error('允许来源不能写成 *')
  }

  return {
    production,
    host: process.env.PLAYERROOM_HOST?.trim() || '127.0.0.1',
    port,
    databaseUrl,
    embedded: databaseUrl
      ? null
      : {
          dataDir: process.env.PLAYERROOM_PG_DATA?.trim() || path.join(serverRoot, 'data', 'pg'),
          port: Number(process.env.PLAYERROOM_PG_PORT || 54329),
          user: 'playerroom',
          password: 'playerroom',
          database: 'playerroom',
        },
    assets: assetsRaw || path.join(serverRoot, 'data', 'assets'),
    userId: userRaw || 'p-me',
    origins,
  }
}

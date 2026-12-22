import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import type { PoolClient } from 'pg'
import { actor, currentUser } from './actor'
import { assetRoot, pool } from './database'
import { ApiError } from './errors'

export const termsVersion = '0.51'
export const nonce = () => randomBytes(32).toString('hex')
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')

async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    if ((error as {code?: string}).code === '23505') throw conflict()
    throw error
  } finally {
    client.release()
  }
}

const conflict = () => new ApiError(409, 'identity_conflict', '微信身份与已有账号冲突，未合并数据')

export type WechatIdentity = {
  appId: string
  openId: string
  unionId?: string
  platform?: string
}

export function signIn({ appId, openId, unionId, platform }: WechatIdentity) {
  return transaction(async client => {
    // 相同微信身份的并发注册按固定顺序串行，唯一约束负责最终校验。
    const linked = Boolean(platform && unionId)
    if (linked) await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`union:${platform}:${unionId}`])
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`open:${appId}:${openId}`])
    const appUser = (await client.query(
      'SELECT user_id FROM wechat_identities WHERE app_id=$1 AND open_id=$2', [appId, openId],
    )).rows[0]?.user_id
    const unionUser = linked && (await client.query(
      'SELECT user_id FROM wechat_unions WHERE platform_id=$1 AND union_id=$2', [platform, unionId],
    )).rows[0]?.user_id
    if (appUser && unionUser && appUser !== unionUser) throw conflict()
    const fresh = !appUser && !unionUser
    const id = appUser || unionUser || randomUUID()
    if (!fresh && (await client.query('SELECT 1 FROM users WHERE id=$1 AND is_test', [id])).rowCount) throw conflict()
    if (fresh) await client.query("INSERT INTO users(id,nickname) VALUES ($1,'新玩家')", [id])
    if (!appUser) await client.query('INSERT INTO wechat_identities(app_id,open_id,user_id) VALUES ($1,$2,$3)', [appId, openId, id])
    if (linked && !unionUser) await client.query('INSERT INTO wechat_unions(platform_id,union_id,user_id) VALUES ($1,$2,$3)', [platform, unionId, id])
    await client.query('UPDATE users SET last_login_at=now(), terms_version=$2, agreed_at=now() WHERE id=$1', [id, termsVersion])
    const token = nonce()
    await client.query('DELETE FROM login_sessions WHERE expires_at <= now()')
    await client.query("INSERT INTO login_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '30 days')", [digest(token), id])
    return { id, token, fresh, linked }
  })
}

export async function profile() {
  const { rows } = await pool.query(
    `SELECT id, nickname AS name, bio, timezone, is_test AS "testAccount", avatar_id AS "avatarId",
       EXISTS (SELECT 1 FROM wechat_unions w WHERE w.user_id=users.id) AS linked
     FROM users WHERE id=$1`, [currentUser()],
  )
  if (!rows.length) throw new ApiError(401, 'unauthorized', '请重新登录')
  return { ...rows[0], local: !actor().session }
}

export async function editProfile(body: { name?: string; bio?: string; avatarId?: string }) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const bio = typeof body?.bio === 'string' ? body.bio.trim() : ''
  if (!name || Array.from(name).length > 24 || Array.from(bio).length > 100 ||
      (body.avatarId !== undefined && typeof body.avatarId !== 'string')) {
    throw new ApiError(400, 'invalid', '昵称需 1～24 字，简介最多 100 字')
  }
  const result = await pool.query(
    `UPDATE users SET nickname=$2, bio=$3, avatar_id=CASE WHEN $4::text IS NULL THEN avatar_id ELSE NULLIF($4,'') END
     WHERE id=$1 AND ($4::text IS NULL OR $4='' OR EXISTS (SELECT 1 FROM assets WHERE owner_id=$1 AND id=$4))`,
    [currentUser(), name, bio, body.avatarId],
  )
  if (!result.rowCount) throw new ApiError(400, 'invalid', '头像不可用')
  return profile()
}

export async function cleanupAssets() {
  const dir = resolve(assetRoot(), 'journals') + sep
  const { rows } = await pool.query('SELECT storage_key FROM pending_asset_deletions')
  for (const row of rows) {
    const file = resolve(assetRoot(), row.storage_key)
    if (!file.startsWith(dir)) continue
    try {
      await unlink(file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') continue
    }
    await pool.query('DELETE FROM pending_asset_deletions WHERE storage_key=$1', [row.storage_key])
  }
}

export async function closeAccount(confirmation?: string) {
  const { userId: id, session, recent } = actor()
  if (!recent || !session) throw new ApiError(403, 'reauth', '请退出并重新登录后，在 10 分钟内操作')
  if (confirmation !== '注销账号') throw new ApiError(400, 'invalid', '需要确认注销')
  await transaction(async client => {
    const query = (sql: string) => client.query(sql, [id])
    await query('SELECT id FROM users WHERE id=$1 FOR UPDATE')
    const valid = await client.query("SELECT 1 FROM login_sessions WHERE user_id=$1 AND token_hash=$2 AND issued_at>now()-interval '10 minutes' FOR UPDATE", [id, session])
    if (!valid.rowCount) throw new ApiError(401, 'unauthorized', '请重新登录')
    const mine = 'SELECT id FROM user_games WHERE user_id=$1'
    const plans = `SELECT id FROM play_plans WHERE user_game_id IN (${mine})`
    await query(`DELETE FROM plan_task_requests WHERE plan_id IN (${plans})`)
    await query(`DELETE FROM plan_tasks WHERE plan_id IN (${plans})`)
    await query(`DELETE FROM play_plans WHERE user_game_id IN (${mine})`)
    await query(`DELETE FROM journal_entries WHERE user_game_id IN (${mine})`)
    await query('DELETE FROM journal_requests WHERE owner_id=$1')
    await query('DELETE FROM user_games WHERE user_id=$1')
    await query('INSERT INTO pending_asset_deletions SELECT storage_key FROM assets WHERE owner_id=$1 ON CONFLICT DO NOTHING')
    await query('DELETE FROM assets WHERE owner_id=$1')
    await query('DELETE FROM users WHERE id=$1')
  })
  await cleanupAssets()
  return { ok: true }
}

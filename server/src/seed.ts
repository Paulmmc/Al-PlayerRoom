import { existsSync } from 'node:fs'
import path from 'node:path'
import { pool } from './database'
import { compare, readCatalog, type Entry } from './catalog-data'

const beside = path.join(__dirname, 'seed', 'catalog.json')
const master = existsSync(beside) ? beside : path.join(__dirname, '..', 'seed', 'catalog.json')

export async function seedCatalog({ input = master, dryRun = false } = {}) {
  const rows = readCatalog(input)
  const client = await pool.connect()
  try {
    await client.query(dryRun ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN')
    if (!dryRun) await client.query('LOCK TABLE games, game_editions IN SHARE ROW EXCLUSIVE MODE')
    const current = await client.query(`
      SELECT e.id,e.game_id,g.title,g.original_title AS "originalTitle",g.aliases,g.tags,g.summary,
             e.platform,e.cover_path AS "coverImage",e.cover_color AS "coverColor",e.status,
             e.details,e.reviewed_at::text AS "reviewedAt",true AS manual,
             (SELECT count(*)::int FROM user_games u WHERE u.edition_id=e.id) AS refs
      FROM game_editions e JOIN games g ON g.id=e.game_id`)
    const existing = new Map(current.rows.map(r => [r.id, r]))
    const changes = rows.map(row => {
      const { game_id, refs, ...old } = existing.get(row.id) || {}
      if (game_id && game_id !== row.id) throw Error(row.id + ' 作品关联不一致')
      if (!game_id && row.status === 'archived') {
        if (row.id !== 'db-sw-09') throw Error(row.id + ' 未知停用编号')
        return { id: row.id, platform: row.platform, action: 'same', refs: 0 }
      }
      const action = compare(game_id ? old as Entry : undefined, row)
      return { id: row.id, platform: row.platform, action, refs: refs || 0 }
    })
    const changed = changes.filter(r => r.action !== 'same')
    const final = new Map(existing)
    rows.forEach(r => final.set(r.id,r))
    const seen = new Set()
    const totals: Record<string,number> = { switch:0, ps5:0, steam:0 }
    for (const r of final.values()) {
      if (r.status !== 'active') continue
      totals[r.platform]++
      for (const key of [r.details.storeUrl,r.details.storeId].filter(Boolean)) {
        const k = r.platform + ':' + key.replace(/\/$/, '')
        if (seen.has(k)) throw Error(r.id + ' 商品已存在')
        seen.add(k)
      }
    }
    if (!dryRun && changed.length) {
      for (const r of changed.filter(x => x.action === 'archive')) {
        const row = final.get(r.id)
        await client.query("UPDATE game_editions SET status='archived', reviewed_at=$2,details=details || $3::jsonb WHERE id=$1", [r.id,row.reviewedAt,row.details])
        await client.query("UPDATE games SET status='archived',updated_at=now() WHERE id=$1",[r.id])
      }
      for (const change of changed.filter(x => x.action !== 'archive')) {
        const r: Entry = final.get(change.id)
        const game = [r.id,r.title,r.summary,r.tags,r.originalTitle,r.aliases]
        await client.query(change.action === 'add'
          ? 'INSERT INTO games(id,title,summary,tags,original_title,aliases) VALUES($1,$2,$3,$4,$5,$6)'
          : "UPDATE games SET title=$2,summary=$3,tags=$4,original_title=$5,aliases=$6,status='active',updated_at=now() WHERE id=$1", game)
        await client.query(`
          INSERT INTO game_editions(id,game_id,platform,cover_path,cover_color,details,reviewed_at,checked_at)
          VALUES($1,$1,$2,$3,$4,$5,$6,now())
          ON CONFLICT(id) DO UPDATE SET cover_path=$3,cover_color=$4,details=$5,
          reviewed_at=$6,checked_at=now(),status='active'`,[r.id,r.platform,r.coverImage,r.coverColor,r.details,r.reviewedAt])
      }
      await client.query("UPDATE catalog_revision SET version=version+1; DELETE FROM catalog_pages; DELETE FROM catalog_jobs WHERE state='empty'")
    }
    await client.query(dryRun ? 'ROLLBACK' : 'COMMIT')
    return { dryRun, totals, changes, affected: changed.reduce((n,r) => n + r.refs,0) }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
}

import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { pool } from './database'

type SeedRow = {
  id: string
  title: string
  summary: string
  tags: string[]
  platform: string
  coverImage: string
  coverColor: string
}

function catalogFile() {
  const beside = path.join(__dirname, 'seed', 'catalog.json')
  if (existsSync(beside)) return beside
  return path.join(__dirname, '..', 'seed', 'catalog.json')
}

export async function seedCatalog() {
  const file = catalogFile()
  const rows = JSON.parse(readFileSync(file, 'utf8')) as SeedRow[]
  for (const row of rows) {
    await pool.query(
      `INSERT INTO games (id, title, summary, tags)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary, tags = EXCLUDED.tags, status = 'active', updated_at = now()`,
      [row.id, row.title, row.summary, row.tags],
    )
    await pool.query(
      `INSERT INTO game_editions (id, game_id, platform, cover_path, cover_color, status)
       VALUES ($1, $1, $2, $3, $4, 'active')
       ON CONFLICT (id) DO UPDATE SET cover_path = EXCLUDED.cover_path, cover_color = EXCLUDED.cover_color, status = 'active'`,
      [row.id, row.platform, row.coverImage, row.coverColor],
    )
  }
  const ids = rows.map((row) => row.id)
  await pool.query(`UPDATE game_editions SET status = 'archived' WHERE NOT (id = ANY($1::text[]))`, [ids])
  await pool.query(`UPDATE games SET status = 'archived' WHERE NOT (id = ANY($1::text[]))`, [ids])
}

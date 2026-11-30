import { catalogGames } from '../src/data/game-catalog'
import { writeFileSync, mkdirSync } from 'fs'

const rows = catalogGames.map((game) => ({
  id: game.id,
  title: game.title,
  summary: game.summary,
  tags: game.tags,
  platform: game.platform,
  coverImage: game.coverImage || '',
  coverColor: game.coverColor,
}))
mkdirSync('server/seed', { recursive: true })
writeFileSync('server/seed/catalog.json', JSON.stringify(rows))
console.log(rows.length)

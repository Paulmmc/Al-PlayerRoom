import { connectDatabase, initDatabase, stopDatabase } from './database'
import { prepareJournal } from './journal'
import { seedCatalog } from './seed'

const command = process.argv[2]

async function main() {
  if (command === 'init') await initDatabase()
  else if (command === 'catalog') {
    await connectDatabase()
    await seedCatalog()
    console.log('资料目录已同步')
  } else if (command === 'journal') {
    await connectDatabase()
    await prepareJournal()
    console.log('手账旧图已处理')
  } else {
    console.error('用法: npm run db:init | npm run catalog:sync | npm run journal:prepare')
    process.exitCode = 1
    return
  }
  await stopDatabase()
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

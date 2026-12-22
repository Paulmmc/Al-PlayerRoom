import { parseArgs } from 'node:util'
import { connectDatabase, initDatabase, prepareCatalog, prepareAuth, stopDatabase } from './database'
import { prepareJournal } from './journal'
import { cleanupAssets } from './accounts'
import { seedCatalog } from './seed'

const command = process.argv[2]

async function main() {
  if (command === 'init') await initDatabase()
  else if (command === 'auth' || command === 'cleanup') {
    await connectDatabase()
    if (command === 'auth') await prepareAuth()
    if (command === 'cleanup') await cleanupAssets()
    console.log('账号维护完成', command)
  } else if (command === 'catalog-prepare') {
    await connectDatabase()
    await prepareCatalog()
  } else if (command === 'catalog') {
    const { values } = parseArgs({args: process.argv.slice(3),options: { input:{type:'string'}, 'dry-run':{type:'boolean'} }})
    await connectDatabase()
    const report = await seedCatalog({ input: values.input, dryRun: values['dry-run'] })
    console.table(report.changes)
    console.log(report.dryRun ? '只读预演' : '同步完成', report.totals, '关联个人记录', report.affected)
  } else if (command === 'journal') {
    await connectDatabase()
    await prepareJournal()
    console.log('手账旧图已处理')
  } else {
    console.error('用法: npm run db:init | npm run catalog:sync | npm run journal:prepare | npm run auth:prepare | npm run auth:cleanup')
    process.exitCode = 1
    return
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}).finally(stopDatabase)

process.argv.splice(2, 0, 'export')
require('../server/scripts/catalog.cjs')

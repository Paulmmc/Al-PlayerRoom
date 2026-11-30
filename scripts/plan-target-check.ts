import { addPlayPlan, addPlayPlans, listMyGames, reloadFromStorage, reschedulePlayPlan, resetLibrary, togglePlayPlan, updatePlayPlan } from '../src/services/catalog'
import { normalizeTarget } from '../src/services/normalize'

const failures: string[] = []
function check(name: string, ok: boolean) {
  if (!ok) failures.push(name)
}

check('trim', normalizeTarget('  探索  ') === '探索')
check('blank', normalizeTarget(' \n ') === '')
check('newline', normalizeTarget(' 探索\n弓箭 ') === '探索\n弓箭')
check('emoji', Array.from(normalizeTarget('🙂'.repeat(81))).length === 80)
check('bad', normalizeTarget(12) === '')

resetLibrary()
const game = listMyGames()[0]
const start = new Date(2026, 10, 28).getTime()
const mid = new Date(2026, 10, 29).getTime()
const end = new Date(2026, 10, 30).getTime()
check('seed day', typeof addPlayPlan(game.id, mid, '挑战灵魂大师') === 'object')
const batch = addPlayPlans(game.id, start, end, '探索泪水之城')
check('batch', batch.status === 'saved' && batch.added === 2 && batch.skipped === 1)
reloadFromStorage()
const plans = listMyGames().find((item) => item.id === game.id)!.plans!
const kept = plans.find((plan) => plan.at === mid)!
const added = plans.find((plan) => plan.at === start)!
check('kept target', kept.target === '挑战灵魂大师')
check('new target', added.target === '探索泪水之城' && added.played === false)
const edited = updatePlayPlan(game.id, added.id, { target: '' })
check('clear', typeof edited === 'object' && edited.plans?.find((plan) => plan.id === added.id)?.target === '')
check('other stays', listMyGames().find((item) => item.id === game.id)!.plans!.find((plan) => plan.at === mid)!.target === '挑战灵魂大师')
const moved = reschedulePlayPlan(game.id, kept.id, new Date(2034, 0, 2).getTime())
check('move keeps', typeof moved === 'object' && moved.plans?.find((plan) => plan.id === kept.id)?.target === '挑战灵魂大师')
const toggled = togglePlayPlan(game.id, kept.id)
check('toggle keeps', typeof toggled === 'object' && toggled.plans?.find((plan) => plan.id === kept.id)?.target === '挑战灵魂大师')

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('plan target checks passed')

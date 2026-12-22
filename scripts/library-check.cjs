const assert = require('node:assert/strict')
const { buildSync } = require('esbuild')

// 编译 uni-app 服务，使用可控制顺序的请求替身，绝不连接个人库。
const result = buildSync({
  stdin: { contents: `
    export * from './src/services/catalog'
    export * from './src/composables/useGameDraft'
    export * from './src/services/journal-state'
    export * from './src/services/session'
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'import.meta.env.PROD': 'true', 'import.meta.env.VITE_PLAYERROOM_API_ORIGIN': 'undefined' },
  external: ['vue'],
})
const compiled = { exports: {} }
new Function('module', 'require', result.outputFiles[0].text)(compiled, require)
const lib = compiled.exports
const pending = []
let confirm = false
const storage = new Map()
global.uni = {
  setStorageSync: (key, value) => storage.set(key, value),
  getStorageSync: key => storage.get(key),
  removeStorageSync: key => storage.delete(key),
  getStorageInfoSync: () => ({ keys: Array.from(storage.keys()) }),
  request: request => pending.push(request),
  showToast() {},
  showModal: opts => opts.success({ confirm }),
}
function next(method = 'GET') {
  const request = pending.shift()
  assert.equal(request?.method, method)
  return request
}
function respond(request, data, statusCode = 200) {
  request.success({ data, statusCode })
}
async function check() {
  const page = lib.useGameDraft()
  page.gameId.value = 'g'
  const first = page.refresh()
  assert.equal(page.message.value, '正在读取游戏')
  next().fail()
  await first
  assert.equal(page.message.value, '游戏暂时没有读到')
  const original = { id: 'g', playerId: 'me', note: '', version: 1, onShelf: false }
  const retry = page.retry()
  const shared = lib.reloadFromStorage()
  assert.equal(pending.length, 1)
  respond(next(), [original])
  assert.ok(await shared)
  await retry
  page.note.value = '修改'
  page.onShelf.value = true
  const background = page.refresh()
  respond(next(), [{ ...original, note: '别处修改', version: 2 }])
  await background
  assert.equal(page.note.value, '修改')
  const save = page.saveDraft()
  await page.saveDraft()
  assert.equal(pending.length, 1)
  const patch = next('PATCH')
  assert.deepEqual(JSON.parse(JSON.stringify(patch.data)), { version: 1, note: '修改', onShelf: true })
  respond(patch, { code: 'conflict' }, 409)
  await save
  assert.equal(page.action.value, '查看最新')
  for (confirm of [false, true]) {
    const review = page.retry()
    respond(next(), [{ ...original, note: '别处修改', version: 2 }])
    await review
    assert.equal(page.issue.value, confirm ? '' : 'conflict')
    assert.equal(page.note.value, '修改')
    assert.equal(pending.length, 0)
  }
  for (const committed of [false, true]) {
    const failed = page.saveDraft()
    const sent = next('PATCH')
    assert.equal(sent.data.version, 2)
    sent.fail()
    await failed
    assert.equal(page.action.value, '重新读取')
    const recover = page.retry()
    respond(next(), [{ ...original, version: committed ? 3 : 2, note: committed ? '修改' : '别处修改', onShelf: committed }])
    await recover
    assert.equal(page.dirty.value, !committed)
    assert.equal(page.issue.value, '')
  }
  const stale = page.refresh()
  next().fail()
  await stale
  assert.equal(page.message.value, '刷新失败，显示上次内容')
  for (const operation of ['task', 'journal', 'remove']) {
    const old = lib.reloadFromStorage()
    const delayed = next()
    const fresh = { ...original, note: operation }
    if (operation === 'task') {
      const write = lib.setPlanTask('g', 'p', 't', true, 1)
      respond(next('PATCH'), fresh)
      await write
    } else if (operation === 'journal') {
      const write = lib.patchJournal('j', { version: 1, text: '内容' })
      respond(next('PATCH'), { entry: {}, game: fresh })
      await write
    } else {
      const write = lib.removeGame('g')
      respond(next('DELETE'), { ok: true })
      await write
    }
    respond(delayed, [original])
    await new Promise(resolve => setImmediate(resolve))
    const list = operation === 'remove' ? [] : [fresh]
    assert.deepEqual(lib.listMyGames(), list)
    assert.equal(pending.length, 1)
    respond(next(), list)
    assert.ok(await old)
    assert.deepEqual(lib.listMyGames(), list)
  }
  assert.ok(lib.libraryLoaded())
  const missing = page.refresh()
  respond(next(), [])
  await missing
  assert.equal(page.message.value, '游戏不存在')
  lib.writeJournalDraft('', {text:'仅自己可见', assetIds:[]})
  assert.equal(lib.readJournalDraft('').text, '仅自己可见')
  const previous = lib.reloadFromStorage()
  const oldUser = next()
  const profile = lib.refreshPlayer()
  respond(next(), { id: 'other', name: '另一个用户', bio: '' })
  await profile
  assert.equal(lib.libraryLoaded(), false)
  const current = lib.reloadFromStorage()
  const delayedNew = next()
  respond(oldUser, [original])
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(lib.listMyGames(), [])
  delayedNew.fail()
  assert.equal(await current, false)
  assert.equal(await previous, false)
  const recovered = lib.reloadFromStorage()
  respond(next(), [{ ...original, playerId: 'other' }])
  assert.ok(await recovered)
  assert.equal(lib.listMyGames()[0].playerId, 'other')
  assert.equal(lib.readJournalDraft(''), null)
  lib.beginSession('opaque-session')
  assert.equal(lib.headers().Authorization, 'Bearer opaque-session')
  lib.writeJournalDraft('', {text:'other', assetIds:[]})
  const late = lib.refreshPlayer()
  const lateRequest = next()
  lib.forgetSession(true)
  respond(lateRequest, { id:'other', name:'迟到的账号', bio:'' })
  await late
  assert.notEqual(lib.getMe().name, '迟到的账号')
  assert.equal(lib.headers().Authorization, undefined)
  assert.equal(storage.has('playerroom.journalDraft.other.new'), false)
  assert.equal(storage.has('playerroom.journalDraft.me.new'), true)
  assert.deepEqual(lib.listMyGames(), [])
  assert.equal(pending.length, 0)
  console.log('PASS drafts, conflicts, lost replies, request merging, stale reads and empty library')
}
check().catch(error => { console.error(error); process.exitCode = 1 })

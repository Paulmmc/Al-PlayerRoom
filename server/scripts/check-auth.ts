import assert from 'node:assert/strict'
import { isolated, fixture } from './test-db'

isolated(async pool => {
  process.env.PLAYERROOM_AUTH = 'wechat'
  process.env.PLAYERROOM_WEB_ORIGIN = 'https://test.invalid'
  for (const channel of ['MP', 'OA', 'WEB']) {
    process.env[`WECHAT_${channel}_APP_ID`] = channel
    process.env[`WECHAT_${channel}_SECRET`] = 'fixture'
    process.env[`WECHAT_${channel}_PLATFORM`] = 'same'
  }
  const { prepareAuth } = await import('../src/database')
  await fixture(pool, 1)
  await prepareAuth()
  await prepareAuth()
  const { createApp } = await import('../src/main')
  const { digest } = await import('../src/accounts')
  const app = await createApp()
  await app.listen(0, '127.0.0.1')
  const base = await app.getUrl() + '/api/v1'
  const real = global.fetch
  // 仅模拟微信服务端，应用接口、数据库与文件系统使用真实实现。
  global.fetch = async input => {
    const url = new URL(String(input))
    assert.equal(url.host, 'api.weixin.qq.com')
    const code = url.searchParams.get('js_code') || url.searchParams.get('code')
    if (code === 'expired') return Response.json({ errcode: 40029 })
    return Response.json({ openid: code?.split('-')[0], unionid: code?.split('-')[1] })
  }
  async function request(path: string, token = '', method = 'GET', data?: unknown, status?: number) {
    const headers: Record<string,string> = {}
    if (token) headers.Authorization = 'Bearer ' + token
    if (data) headers['Content-Type'] = 'application/json'
    const response = await real(base + path, { method, headers, body: JSON.stringify(data) })
    const json = await response.json() as any
    assert.equal(response.status, status ?? (method === 'POST' ? 201 : 200), JSON.stringify(json))
    return json
  }
  const login = (code: string, status = 201) => request('/auth/mini', '', 'POST', { code, terms: '0.51' }, status)
  try {
    await request('/me', '', 'GET', undefined, 401)
    await request('/auth/mini', '', 'POST', { code: 'a' }, 400)
    await login('expired', 400)
    const [a, second] = await Promise.all([login('a-A'), login('a-A')])
    assert.equal(a.id, second.id)
    assert.notEqual(a.fresh, second.fresh)
    assert.notEqual(a.id, 'p-me')
    const b = await login('b-B')
    await login('a-B', 409)
    const solo = await login('noUnion')
    assert.equal(solo.linked, false)
    assert.equal((await login('noUnion')).id, solo.id)
    const mine = (await request('/me/games', a.token, 'POST', { editionId:'eg1' })).game
    for (const session of [a,b]) {
      const item = (await request('/catalog/games', session.token)).items[0]
      assert.equal(item.owned, session === a)
      assert.equal(item.userGameId, session === a ? mine.id : null)
    }
    const other = (await request('/me/games', b.token, 'POST', { editionId:'eg1' })).game
    assert.notEqual(mine.id, other.id)
    await Promise.all(Array.from({length: 20}, async (_, i) => {
      const user = i % 2 ? a : b
      assert.equal((await request('/me/games', user.token))[0].playerId, user.id)
    }))
    await request('/me/games/'+mine.id, b.token, 'PATCH', { note: 'wrong', version: 1 }, 404)
    const plan = (await request('/me/games/'+mine.id+'/plans', a.token, 'POST', { at: Date.now(), tasks:['goal'] })).plans[0]
    await request('/me/plans/'+plan.id, b.token, 'PATCH', { played:true }, 404)
    await request('/me/plans/'+plan.id+'/tasks/'+plan.tasks[0].id, b.token, 'PATCH', { done:true }, 404)
    const form = new FormData()
    form.append('file', new Blob([Buffer.from('GIF89a0000')]), 'demo.gif')
    const upload = await real(base+'/me/assets',{method:'POST',body:form,headers:{Authorization:'Bearer '+a.token}})
    const asset = await upload.json() as any
    assert.equal(upload.status, 201, JSON.stringify(asset))
    assert.equal((await real(base+asset.url,{headers:{Authorization:'Bearer '+a.token}})).status,200)
    await request(asset.url,b.token,'GET',undefined,404)
    await request('/me',b.token,'PATCH',{name:'B',avatarId:asset.id},400)
    await request('/me',a.token,'PATCH',{name:'A',bio:'hello',avatarId:asset.id})
    const entry = (await request('/me/games/'+mine.id+'/journals',a.token,'POST',{
      entryDate:'2025-01-01',text:'journal',images:[{assetId:asset.id}],idempotencyKey:'one',
    })).entry
    await request('/me/journals/'+entry.id,b.token,'GET',undefined,404)
    assert.equal((await request('/me/journals',b.token)).items.length,0)
    for (const channel of ['WEB','OA']) {
      const start = await real(base+'/auth/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel,terms:'0.51'})})
      const url = new URL(((await start.json()) as any).url)
      const cookie = start.headers.get('set-cookie')!.split(';')[0]
      const callback = base+'/auth/callback?code=web-A&state='+url.searchParams.get('state')
      const redirect = (cookie: string) => real(callback,{redirect:'manual',headers:{cookie}})
      assert.match((await redirect('')).headers.get('location')!,/error/)
      const ok = await redirect(cookie)
      assert.match(ok.headers.get('location')!,/dashboard/)
      assert.match((await redirect(cookie)).headers.get('location')!,/error/)
      const headers = { cookie: ok.headers.get('set-cookie')!.split(';')[0] }
      assert.equal(((await (await real(base+'/me',{headers})).json()) as any).id,a.id)
      assert.equal((await real(base+'/auth/logout',{method:'POST',headers})).status,403)
    }
    await request('/auth/logout',second.token,'POST')
    await request('/me',second.token,'GET',undefined,401)
    await request('/me',a.token,'DELETE',{},400)
    await pool.query("UPDATE login_sessions SET issued_at=now()-interval '11 minutes' WHERE token_hash=$1",[digest(a.token)])
    await request('/me',a.token,'DELETE',{confirm:'注销账号'},403)
    const again = await login('a-A')
    await request('/me',again.token,'DELETE',{confirm:'注销账号'})
    await request('/me',a.token,'GET',undefined,401)
    assert.equal((await request('/me/games',b.token))[0].id,other.id)
    await request('/me/games/'+other.id,b.token,'DELETE')
    assert.equal((await request('/me/games',b.token)).length,0)
    assert.equal((await request('/me/games',b.token,'POST',{editionId:'eg1'})).game.id,other.id)
    assert.equal((await pool.query('SELECT 1 FROM assets WHERE id=$1',[asset.id])).rowCount,0)
    await pool.query("UPDATE login_sessions SET expires_at=now() WHERE token_hash=$1",[digest(b.token)])
    await request('/me',b.token,'GET',undefined,401)
    const registered = await login('legacy')
    assert.notEqual(registered.id, 'p-me')
    assert.deepEqual(await request('/me/games', registered.token), [])
    await assert.rejects(pool.query("INSERT INTO wechat_identities VALUES ('MP','local','p-me')"), {code:'23514'})
    await assert.rejects(pool.query("INSERT INTO wechat_unions VALUES ('same','local','p-me')"), {code:'23514'})
    await assert.rejects(pool.query("INSERT INTO login_sessions(token_hash,user_id,expires_at) VALUES ('test','p-me',now())"), {code:'23514'})
    process.env.PLAYERROOM_AUTH = 'local'
    const local = await createApp()
    await local.listen(0, '127.0.0.1')
    try {
      const endpoint = await local.getUrl() + '/api/v1/me'
      const me = await (await real(endpoint)).json() as any
      assert.equal(me.id,'p-me')
      assert.equal(me.name,'测试账号')
      assert.equal(me.testAccount,true)
      assert.equal(((await (await real(endpoint+'/games')).json()) as any)[0].journal[0].id,'jug1')
      assert.equal((await real(endpoint,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'注销账号'})})).status,403)
      assert.equal((await real(endpoint,{headers:{Origin:'https://test.invalid'}})).status,401)
    } finally {
      await local.close()
      process.env.PLAYERROOM_AUTH = 'wechat'
    }
    console.log('PASS auth, OAuth state, registration, cross-device linking, two sessions, assets, logout, deletion, local test isolation')
  } finally {
    global.fetch = real
    await app.close()
  }
}).catch(error => { console.error(error); process.exitCode = 1 })

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { isolated } from './test-db'
import { readCatalog, validate } from '../src/catalog-data'

isolated(async pool=>{
  const {seedCatalog}=await import('../src/seed')
  const {searchCatalog,getEdition,joinEdition}=await import('../src/library')
  const {asUser}=await import('../src/actor')
  const {consume}=await import('../src/catalog-jobs')
  const base=readCatalog(path.join(__dirname,'../seed/catalog.json'))
  const row=base.find(r=>r.id==='db-st-09')!
  const query=async(sql:string)=>(await pool.query(sql)).rows
  assert.throws(()=>validate([]))
  assert.throws(()=>validate([row,row]))
  assert.throws(()=>validate([row,{...row,id:'copy',coverImage:''}]))
  assert.throws(()=>validate([{...row,summary:''}]))
  assert.throws(()=>validate([{...row,details:{...row.details,storeId:''}}]))
  await query(`INSERT INTO users(id,nickname) VALUES('other','other');
    INSERT INTO games(id,title) VALUES('db-sw-09','只狼：影逝二度');
    INSERT INTO game_editions(id,game_id,platform) VALUES('db-sw-09','db-sw-09','switch');
    INSERT INTO user_games(id,user_id,edition_id,note,shelf_at) VALUES('u','p-me','db-sw-09','keep',123);
    INSERT INTO play_plans(id,user_game_id,plan_date) VALUES('p','u','2026-01-01');
    INSERT INTO plan_tasks(id,plan_id,body,position) VALUES('t','p','目标',0);
    INSERT INTO journal_entries(id,user_game_id,at,text,entry_date) VALUES('j','u',0,'记录','2026-01-01');
    INSERT INTO assets(id,owner_id,storage_key,mime,bytes) VALUES('a','p-me','a','image/jpeg',12);
    INSERT INTO journal_images(id,entry_id,asset_id,position) VALUES('i','j','a',0)`)
  const personal=()=>Promise.all(['user_games','play_plans','plan_tasks','journal_entries','assets','journal_images'].map(t=>query('SELECT * FROM '+t)))
  const before=await personal()
  assert.equal((await seedCatalog({dryRun:true})).affected,1)
  assert.equal((await query('SELECT * FROM games')).length,1)
  await query("ALTER TABLE games ADD CONSTRAINT intentional CHECK (id<>'db-st-09')")
  await assert.rejects(seedCatalog())
  assert.equal((await query('SELECT * FROM games')).length,1)
  await query('ALTER TABLE games DROP CONSTRAINT intentional')
  assert.deepEqual((await seedCatalog()).totals,{steam:15,switch:15,ps5:15})
  assert.ok((await seedCatalog()).changes.every(c=>c.action==='same'))
  assert.deepEqual(await personal(),before)
  assert.equal((await getEdition('db-sw-09')).owned,true)
  await assert.rejects(asUser('other',()=>joinEdition('db-sw-09')))
  await query("UPDATE user_games SET removed_at=now() WHERE id='u'")
  await assert.rejects(joinEdition('db-sw-09'))
  const one=await searchCatalog()
  const two=await searchCatalog(undefined,'',one.nextCursor)
  const three=await searchCatalog(undefined,'',two.nextCursor)
  assert.equal(new Set([...one.items,...two.items,...three.items].map(r=>r.editionId)).size,45)
  const input=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'room-check-')),'steam.json')
  try {
    fs.writeFileSync(input,JSON.stringify([{...row,reviewedAt:'2027-01-01',aliases:['冥王测试']}]))
    assert.equal((await seedCatalog({input})).changes.length,1)
    await assert.rejects(seedCatalog())
    assert.equal((await searchCatalog('steam','冥王测试')).items.length,1)
    assert.equal((await searchCatalog('ps5')).items.length,15)
  } finally { fs.rmSync(input); fs.rmdirSync(path.dirname(input)) }
  await joinEdition(row.id)
  const lookup=(q:string)=>searchCatalog('steam',q,undefined,20,true)
  delete process.env.IGDB_CLIENT_ID
  assert.equal((await lookup('missing')).discovery,'unavailable')
  process.env.IGDB_CLIENT_ID='test'
  process.env.IGDB_CLIENT_SECRET='fixture'
  let calls=0, status=200
  global.fetch=async(url,options)=>{
    if (String(url).includes('twitch')) return Response.json({access_token:'token',expires_in:3600})
    calls++
    assert.ok(!String(options?.body).includes('screenshots'))
    return Response.json([],{status,headers:{'retry-after':'2'}})
  }
  await Promise.all(Array.from({length:100},()=>lookup(' HADES ')))
  assert.equal((await lookup('哈迪斯')).items[0].owned,true)
  assert.equal((await asUser('other',()=>lookup('hades'))).items[0].owned,false)
  assert.equal((await query('SELECT * FROM catalog_jobs')).length,0)
  await query("UPDATE catalog_pages SET ids='{}',expires_at=now()-interval '1 day'")
  assert.equal((await lookup('hades')).items.length,1)
  await Promise.all(Array.from({length:100},()=>lookup('unknown')))
  assert.equal((await query('SELECT * FROM catalog_jobs')).length,1)
  await consume()
  assert.equal(calls,1)
  assert.equal((await lookup('unknown')).discovery,'empty')
  await query("UPDATE catalog_jobs SET due=now()-interval '11 minutes'")
  assert.equal((await lookup('unknown')).discovery,'queued')
  status=429
  await consume()
  assert.equal((await query("SELECT * FROM catalog_jobs WHERE reason='HTTP 429' AND state='queued' AND due>now()")).length,1)
  await query("UPDATE game_editions SET checked_at=now()-interval '31 days' WHERE id='db-st-09'")
  assert.equal((await getEdition(row.id)).title,row.title)
  assert.equal((await query('SELECT * FROM catalog_jobs')).length,2)
  await query("UPDATE catalog_revision SET next_request=now(); UPDATE catalog_jobs SET state='running',due=now()-interval '2 minutes'")
  global.fetch=async()=>{throw Error('offline')}
  await consume()
  assert.equal((await query("SELECT * FROM catalog_jobs WHERE state='queued' AND reason='连接或响应异常'")).length,1)
  assert.equal((await getEdition(row.id)).title,row.title)
  await query("UPDATE catalog_revision SET next_request=now()")
  global.fetch=async()=>Response.json([{id:99,name:'PC candidate',platforms:[6]}])
  await consume()
  assert.equal((await query("SELECT * FROM catalog_jobs WHERE state='review'")).length,1)
  assert.equal((await lookup('PC candidate')).items.length,0)
  assert.equal((await getEdition(row.id)).title,row.title)
  console.log('PASS catalog')
}).catch(e=>{ console.error(e); process.exitCode=1 })

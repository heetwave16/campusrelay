import {createAPI} from '../auth.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {store,shared} from '../dist/board.js'
test('Sources → API → Slack → review → private inbox → update and reset sharing', async()=>{
 const nodes={},events={}
 globalThis.document={getElementById(id){return nodes[id]??={innerHTML:'',textContent:'',showModal(){this.open=true},close(){this.open=false}}},addEventListener(k,fn){events[k]=fn},dispatchEvent(e){events[e.type]?.()},querySelector(s){return this.getElementById(s.slice(1))},querySelectorAll(){return [{value:'0'}]}}
 globalThis.localStorage={getItem(){return null},setItem(_,v){this.getItem=()=>v}}
 globalThis.window={scrollTo(){}}
 globalThis.location=new URL('http://127.0.0.1:8787/')
 let text='Workshop tomorrow 2 PM to 4 PM <script>alert(1)</script>'
 let calls=0
 const api=createAPI({SLACK_TOKEN:'fixture-only',GOOGLE_ACCESS_TOKEN:'fixture-only'},async(url,init)=>{
  if(url.hostname==='www.googleapis.com')return Response.json({items:[{id:'lab',summary:'Private practical',start:{dateTime:'2030-01-08T10:00:00Z'},end:{dateTime:'2030-01-08T11:00:00Z'}}]})
  assert.equal(url.hostname,'slack.com');assert.equal(url.searchParams.get('channel'),'C12345')
  assert.equal(init.headers.Authorization,'Bearer fixture-only');calls++
  return Response.json({ok:true,messages:[{text,ts:'1798251234.000123'}]})
 })
 globalThis.fetch=(path,init)=>api(new Request(new URL(path,location),{...init,headers:{...init.headers,'sec-fetch-site':'same-origin'}}))
 await import('../dist/app.js')
 const click=(action,id='')=>events.click({target:{closest:()=>({dataset:{do:action,id}})}})
 const openSources=async()=>{await click('page','6');await new Promise(resolve=>setImmediate(resolve));document.getElementById('slackChannel').value='C12345'}
 await openSources()
 assert.equal(calls,0);assert.match(nodes.providerGrid.innerHTML,/Configured/)
 await click('sync','Slack')
 assert.equal(calls,1);assert.equal(store.entries.length,0)
 assert.match(nodes.inside.innerHTML,/1 new/);assert.doesNotMatch(nodes.inside.innerHTML,/<script>|fixture-only/)
 await click('accept')
 assert.equal(store.entries.length,1);assert.equal(shared().length,0)
 const entry=store.entries[0]
 assert.ok(entry.providerId.startsWith('Slack:'))
 assert.equal(entry.connector,'Slack')
 assert.equal(entry.syncMode,'Local bridge')
 entry.shared=true
 await openSources();await click('sync','Slack')
 assert.match(nodes.inside.innerHTML,/0 new · 0 changed/)
 await click('close')
 text='Workshop rescheduled to tomorrow 4 PM to 5 PM'
 await click('sync','Slack')
 assert.match(nodes.inside.innerHTML,/1 changed/);assert.doesNotMatch(nodes.inside.innerHTML,/checkbox" checked/)
 assert.equal(entry.start,'14:00')
 await click('accept')
 assert.equal(store.entries.length,1);assert.equal(entry.start,'16:00');assert.equal(shared().length,0)
 // The bridge used to discard the connector and leave approved events out of the plan.
 await openSources();await click('sync','Calendar')
 assert.equal(store.plan.length,0)
 const commit=localStorage.setItem
 localStorage.setItem=()=>{throw Error('Storage full')}
 nodes.inside.querySelector=()=>({})
 await click('accept')
 assert.equal(store.entries.length,1);assert.equal(store.plan.length,0)
 assert.equal(nodes.modal.open,true)
 localStorage.setItem=commit
 await click('accept')
 const lab=store.entries.find(e=>e.connector==='Calendar')
 assert.ok(lab&&!lab.shared)
 assert.deepEqual(store.plan,[lab.id])
 await openSources();await click('sync','Calendar')
 assert.match(nodes.inside.innerHTML,/0 new · 0 changed/)
})

test('GitHub token alone reads assigned issues instead of rejecting the empty repository',async t=>{
 const {browserFeed}=await import('../dist/intake.js')
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls++
  assert.equal(url.origin,'https://api.github.com')
  assert.equal(url.pathname,'/issues')
  assert.equal(url.searchParams.get('filter'),'assigned')
  assert.equal(init.redirect,'error')
  return Response.json([])
 })
 assert.deepEqual((await browserFeed('GitHub','','fixture-only')).out,[])
 assert.equal(calls,1)
})

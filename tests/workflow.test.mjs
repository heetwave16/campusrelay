import {createAPI} from '../auth.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {store,shared} from '../dist/board.js'
test('Sources → API → Slack → review → private inbox → update and reset sharing', async()=>{
 const nodes={},events={}
 globalThis.document={getElementById(id){return nodes[id]??={innerHTML:'',textContent:'',showModal(){this.open=true},close(){this.open=false}}},addEventListener(k,fn){events[k]=fn},dispatchEvent(e){events[e.type]?.()},querySelector(s){return this.getElementById(s.slice(1))},querySelectorAll(){return [{value:'0'}]}}
 globalThis.window={scrollTo(){}}
 globalThis.location=new URL('http://127.0.0.1:8787/')
 let text='Workshop tomorrow 2 PM to 4 PM <script>alert(1)</script>'
 let calls=0
 const api=createAPI({SLACK_TOKEN:'fixture-only'},async(url,init)=>{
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
})

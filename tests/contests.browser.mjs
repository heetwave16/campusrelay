import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
const origin='https://deadline-desk-agent.pages.dev'
const manifest={networks:[{name:'deadline_desk',front_man:'deadline_desk_assistant',hocon:'./deadline_desk.network.json'}],
 actions:{version:1,bridge:'./bridge/action-bridge.html',agentTools:['find_calls']}}
const headers={'access-control-allow-origin':'*'}
const filters={category:'hackathon',language:'English'}
const catalog={name:'find_calls',effect:'read',availability:'bridge',inputSchema:{type:'object',
 properties:{category:{enum:['hackathon']},language:{enum:['English']}}}}
const entry={...filters,open:true,title:'Student challenge',url:'https://test-event.devpost.com/',fee:'free',
 checked:'2031-04-01',deadline:'2031-04-27T14:00+05:30'}
try{
 for(const width of [375,1440]){
  const p=await browser.newPage({viewport:{width,height:850},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
  p.setDefaultTimeout(10000)
  await p.clock.install({time:new Date('2031-04-23T08:00:00+05:30')})
  const errors=[]
  let mode='declined',requests=0
  p.on('pageerror',e=>errors.push(e.name))
  await p.addInitScript(()=>{
   if(parent!==window)return
   window.calls=[]
   const post=MessagePort.prototype.postMessage
   MessagePort.prototype.postMessage=function(m,...args){
    if(m.type==='execute')window.calls.push(structuredClone(m))
    return post.call(this,m,...args)
   }
  })
  await p.route(origin+'/**',async route=>{
   requests++
   if(mode==='unreachable')return route.abort()
   if(mode==='rate')return route.fulfill({status:429,headers,body:''})
   if(route.request().url()===origin+'/agent-manifest.json')return route.fulfill({headers,json:mode==='invalid'?{}:manifest})
   assert.equal(route.request().url(),origin+'/bridge/action-bridge')
   const action=mode==='write'?{...catalog,effect:'write'}:catalog
   const record=mode==='malformed'?{...entry,title:null}:entry
   const result={ok:true,count:1,filters,calls:[record]}
   // Use a real cross-origin MessageChannel with a controlled peer site.
   const body='<script>window.onmessage=e=>{const port=e.ports[0];port.onmessage=({data:r})=>port.postMessage({id:r.id,ok:true,value:r.type==="catalog"?'+JSON.stringify([action])+':'+JSON.stringify(result)+'})};parent.postMessage({protocol:"nsdeploy-actions-v1",type:"ready"},"*")</script>'
   return route.fulfill({contentType:'text/html',body})
  })
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
  await p.goto('http://127.0.0.1:8787/#workspace/brief')
  await p.waitForSelector('#lookup-board:not([hidden])',{state:'attached'})
  await p.fill('#quick-text','Private lab today 09:00-10:00; Essay due tomorrow, 45 minutes')
  await p.click('[data-relay=accept-notice]')
  await p.waitForSelector('[data-relay=gap-contest]')
  const original=await state()
  assert.equal(original.plan.length,2)
  p.once('dialog',d=>d.dismiss())
  await p.click('[data-relay=gap-contest]')
  await p.locator('#issue-list').getByText(/Declined/).waitFor()
  assert.equal(requests,0)
  for(const kind of ['unreachable','invalid','rate','write','malformed','open']){
   mode=kind
   p.once('dialog',d=>d.accept())
   await p.click('[data-relay=contest]')
   await p.locator('#issue-list').getByText(kind==='open'?/May be outdated/:kind==='rate'?/rate limited/:/unavailable/).first().waitFor()
   assert.deepEqual(await state(),original)
   assert.equal(await p.locator('[data-relay^="stage:"]').count(),kind==='open'?1:0)
  }
  const calls=await p.evaluate(()=>window.calls)
  assert.equal(calls.length,2)
  for(const call of calls){
   assert.equal(call.name,'find_calls')
   assert.deepEqual(call.args,filters)
   assert.deepEqual(call.slyData,{})
   assert.doesNotMatch(JSON.stringify(call),/Private lab|Essay|09:00|10:00|studyStart/)
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.click('[data-relay="stage:0"]')
  assert.deepEqual(await state(),original)
  await p.locator('#screen [data-relay=yes]').first().click()
  await p.locator('.week-row a').first().waitFor()
  const saved=await state()
  assert.equal(saved.plan.length,3)
  assert.equal(saved.entries.at(-1).start,'10:45')
  assert.equal(saved.entries.at(-1).url,entry.url)
  assert.equal(saved.entries.at(-1).shared,false)
  await p.click('[data-relay=undo-plan]')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).revision===3)
  assert.deepEqual((await state()).entries,original.entries)
  assert.deepEqual(errors,[])
  await p.close()
  console.log('FIXTURE',width,'independent board protocol, decline, outages, schema, private gap, save and undo passed')
 }
}finally{await browser.close()}

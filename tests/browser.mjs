import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({reducedMotion:"reduce",viewport:{width:1440,height:980}})
 const errors=[],peer=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+' '+m.text())})
 page.on('request',r=>{if(r.url().startsWith('http://127.0.0.1:8788/'))peer.push(r.url())})
 page.setDefaultTimeout(20000)
 const click=selector=>page.locator(selector).first().click()
 const nav=i=>click('#nav [data-id="'+i+'"]')
 const act=name=>click('[data-do="'+name+'"]')
 const issue={id:1,number:12,state:'open',title:'Improve docs',html_url:'https://github.com/test/project/issues/12',labels:[{name:'good first issue'}],updated_at:'2026-01-01T00:00:00Z'}
 // Stub only GitHub, leaving the two servers, frames, MessageChannel and registry real.
 await page.route('https://api.github.com/**',route=>{
   const path=new URL(route.request().url()).pathname
   return route.fulfill({headers:{'access-control-allow-origin':'*'},json:path==='/search/issues'?{items:[issue]}:path.endsWith('/milestones')?[]:[issue]})
 })
 await page.addInitScript(()=>{
   window.outgoing=[]
   const send=MessagePort.prototype.postMessage
   MessagePort.prototype.postMessage=function(message,...rest){
     window.outgoing.push(structuredClone(message))
     return send.call(this,message,...rest)
   }
 })
 await page.goto('http://127.0.0.1:8787/')
 await page.locator('#lookup-board:not([hidden])').waitFor({state:'attached'})
 assert.equal(await page.locator('#storage').isVisible(),false)
 assert.equal(await page.evaluate(()=>localStorage.getItem('campusrelay-v3')),null)
 await click('.primaryEnter')
 await page.waitForURL('**/#workspace/brief')
 assert.equal(await page.locator('#intro').count(),0)
 await nav(1)
 await page.reload()
 await page.waitForSelector('#quick-text')
 assert.equal(await page.locator('#intro').count(),0)
 assert.ok(page.url().endsWith('#workspace/inbox'))
 await nav(0)
 await act('loadDemo')
 const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 assert.equal((await snapshot()).entries.filter(x=>x.source.startsWith('Demo')).length,7)
 assert.match(await page.locator('#screen').innerText(),/30 min overlap/i)
 await click('[data-relay="sample:0"]')
 await page.getByText(/Clash with/).first().waitFor()
 await page.setViewportSize({width:375,height:844})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Quick capture must fit a small phone')
 await page.setViewportSize({width:1440,height:980})
 const original=await snapshot()
 await click('[data-relay^="resolve:"]')
 await click('#screen [data-relay=no]')
 assert.deepEqual(await snapshot(),original)
 await nav(0)
 await act('resolve');await act('resolveNextFree')
 assert.equal(await page.locator('[data-do=resolve]').count(),0)
 await click('[data-do=focusMode][data-id=exam_crunch]');await act('undoMode')
 assert.equal(await page.locator('[data-do=undoMode]').count(),0)
 await act('focus')
 assert.equal(await page.inputValue('#duration'),'45')
 const download=page.waitForEvent('download')
 await act('lockExport')
 const ics=await readFile(await (await download).path(),'utf8')
 assert.match(ics,/^BEGIN:VCALENDAR\r\n[\s\S]*SUMMARY:Study[\s\S]*END:VCALENDAR\s*$/)
 await nav(5)
 async function save(approve){

   const result=page.evaluate(async()=>{
     const {engine}=window.__nsweb
     const entry=[...engine.actions.entries.values()].find(a=>a.name==='schedule_study_block')
     const plan=engine.actions.prepare({kind:'action',action:entry.ref,arguments:{courseCode:'CS 301',durationMinutes:45}})
     return engine.actions.execute(plan,engine.onActionConfirm,crypto.randomUUID())
   })
   await page.getByRole('dialog').getByRole('button',{name:approve?'Confirm actions':'Cancel',exact:true}).click()
   if(approve)await click("#screen [data-relay=yes]")
   return result
 }
 const before=await snapshot()
 assert.equal(await save(false),null)
 assert.deepEqual(await snapshot(),before)
 assert.equal((await save(true))[0].result.ok,true)
 assert.equal((await snapshot()).plan.length,before.plan.length+1)
 await page.keyboard.press('Control+k')
 await page.fill('#intent','Find a 45m Python sprint tomorrow')
 await page.press('#intent','Enter')
 await click('#screen [data-relay=yes]')
 await click('#close-copilot')
 await click('[data-relay^="timer:"]')
 await page.getByRole('button',{name:'Pause'}).first().click()
 await click('[data-relay^="complete:"]')
 await nav(7)
 const second=page.locator('[data-do=course]').nth(1)
 const selected=await second.getAttribute('data-id')
 await second.click()
 assert.equal(await page.getAttribute('[data-do=course].active','data-id'),selected)
 await nav(6)
 assert.equal(await page.locator('[data-do=native]').count(),8)
 const open=kind=>click('[data-do=native][data-id="'+kind+'"]')
 await open('GitHub')
 await page.fill('#nativeTarget','microsoft/vscode')
 await act('nativeFetch')
 await act('accept')
 console.log('GitHub adapter passed')
 const cases=[['Calendar','BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:test1\nSUMMARY:CS 401 Exam\nDTSTART:20350201T093000\nDTEND:20350201T100000\nEND:VEVENT\nEND:VCALENDAR'],['Slack','[{"text":"CS 302 deadline tomorrow"}]'],['Gmail','Subject: MA 301 exam\nFrom: class@example.org\n\nRoom 212 tomorrow']]
 for(const [kind,text] of cases){
  for(let i=0;i<2;i++){
   await nav(6);await open(kind);await page.fill('#nativeText',text);await act('nativeRead')
   if(!i)await act('accept')
   else {await page.getByText(/0 new · 0 changed · 1 skipped/).waitFor();await page.keyboard.press('Escape')}
  }
  console.log(kind,'idempotent')
 }
 await nav(5)
 assert.equal(peer.length,0)
 await click('#lookup-board');await page.getByRole('button',{name:'Decline',exact:true}).click()
 assert.equal(peer.length,0)
 await click('#lookup-board');await page.getByRole('button',{name:'Allow once'}).click()
 await page.locator('#board-output a').first().waitFor()
 assert.ok(peer.some(u=>u.endsWith('bridge/action-bridge.html')))
 assert.equal((await page.request.get('http://127.0.0.1:8788/agent-manifest.json')).headers()['access-control-allow-origin'],'*')
 for(const file of ['agent-manifest.json','opportunity_board.network.json'])assert.ok(peer.some(url=>url.endsWith('/'+file)))
 assert.ok(peer.every(url=>!new URL(url).search))
 const messages=await page.evaluate(()=>window.outgoing.filter(m=>m?.type==='execute'))
 assert.equal(messages.length,1)
 assert.equal(messages[0].name,'search_board')
 assert.deepEqual(messages[0].args,{language:await page.inputValue('#board-language'),label:'good first issue'})
 assert.deepEqual(messages[0].slyData,{})
 assert.doesNotMatch(JSON.stringify(messages),/Advising|CS 301|Private|campusrelay-v3/)
 assert.ok(await page.evaluate(()=>window.__nsweb.trace.events.some(e=>e.kind==='action_receipt'&&e.action==='search_board'&&e.status==='succeeded')))
 await page.getByRole('button',{name:/Developer/}).click()
 await page.getByText('+1 byte Tamper Test',{exact:true}).click()
 await page.getByText(/altered copy rejected/).waitFor()
 await nav(3)
 await click('[data-relay=scout]')
 await page.getByRole('button',{name:'Allow once'}).click()
 await click('[data-relay^="stage:"]')
 assert.match(await page.innerText('#screen .ghost-card'),/Improve docs/)
 await click('#screen [data-relay=no]')
 await page.goto('http://127.0.0.1:8787/#overview')
 await page.waitForSelector('#overview-ai')
 assert.equal(await page.locator('#workspace').isVisible(),false)
 assert.deepEqual(errors,[])
 console.log('Conflict, recalculation, export, consent, bridge, receipts and console passed')
}finally{await browser.close()}

await import('./providers.browser.mjs')

await import('./adaptive.browser.mjs')

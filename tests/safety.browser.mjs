import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
const url='http://127.0.0.1:8787/#workspace/brief'
const state=p=>p.evaluate(()=>localStorage.getItem('campusrelay-v3'))
const approve='[data-relay=accept-notice]'
try{
 for(const width of [375,1440]){
  const context=await browser.newContext({viewport:{width,height:850},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
  const errors=[]
  const tab=async()=>{
   const p=await context.newPage()
   p.setDefaultTimeout(10000)
   p.on('pageerror',e=>errors.push(e.name))
   await p.goto(url)
   await p.waitForSelector('#lookup-board:not([hidden])',{state:'attached'})
   return p
  }
  const a=await tab()
  const text='History essay due in 4 days, 90 minutes'
  await a.fill('#quick-text',text)
  await a.fill('[data-field=effort]','75')
  await a.evaluate(()=>{
   const original=Storage.prototype.setItem
   Storage.prototype.setItem=function(k,v){
    if(k==='campusrelay-v3')throw new DOMException('Full','QuotaExceededError')
    return original.call(this,k,v)
   }
  })
  await a.click(approve)
  await a.locator('#storage').getByText(/Nothing saved/).waitFor()
  assert.equal(await state(a),null)
  assert.equal(await a.inputValue('#quick-text'),text)
  assert.equal(await a.inputValue('[data-field=effort]'),'75')
  assert.equal(await a.isEnabled(approve),true)
  assert.equal(await a.locator('.week-row.saved').count(),0)
  await a.reload()
  const b=await tab()
  await Promise.all([a,b].map(p=>p.fill('#quick-text',text)))
  await Promise.all([a,b].map(p=>p.waitForSelector(approve)))
  // Hold the write lock so that both tabs queue the same reviewed draft.
  await a.evaluate(()=>new Promise(ready=>navigator.locks.request('campusrelay-plan',()=>new Promise(release=>{
   window.releaseWriter=release
   ready()
  }))))
  await Promise.all([a,b].map(p=>p.click(approve)))
  const leavingIsSafe=p=>p.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})))
  assert.equal(await a.innerText(approve),'Saving…')
  assert.equal(await leavingIsSafe(a),false)
  assert.equal(await state(a),null)
  await a.evaluate(()=>window.releaseWriter())
  await Promise.all([a,b].map(p=>p.waitForSelector('.week-row.saved')))
  assert.equal(await leavingIsSafe(a),true)
  const saved=JSON.parse(await state(a))
  assert.equal(saved.revision,1)
  assert.equal(saved.entries.length,3)
  assert.equal(saved.plan.length,2)
  const writer=await a.locator('[data-relay=undo-plan]').count()?a:b
  const other=writer===a?b:a
  await other.fill('#quick-text','Chemistry quiz due in 5 days, 45 minutes')
  await other.click(approve)
  await writer.waitForFunction(()=>document.querySelectorAll('.week-row.saved').length===3)
  assert.equal(await writer.locator('[data-relay=undo-plan]').count(),0)
  assert.equal(JSON.parse(await state(writer)).revision,2)
  await other.close()
  for(const bad of ['{','{"entries":[],"plan":["missing"]}']){
   await writer.evaluate(raw=>localStorage.setItem('campusrelay-v3',raw),bad)
   await writer.reload()
   await writer.fill('#quick-text',text)
   await writer.click(approve)
   await writer.locator('#storage').getByText(/Nothing saved/).waitFor()
   assert.equal(await state(writer),bad)
   assert.equal(await writer.inputValue('#quick-text'),text)
  }
  await writer.close()
  const p=await tab()
  await p.evaluate(()=>localStorage.removeItem('campusrelay-v3'))
  await p.reload()
  await p.waitForSelector('#lookup-board:not([hidden])',{state:'attached'})
  await p.fill('#quick-text',text)
  await p.click(approve)
  await p.waitForSelector('.week-row.saved')
  const original=await state(p)
  let mode='decline',contacts=0
  await p.route('http://127.0.0.1:8788/**',route=>{
   contacts++
   if(mode==='offline')return route.abort('failed')
   if(mode==='manifest'&&route.request().url().endsWith('/agent-manifest.json'))
    return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{networks:'broken'}})
   return route.continue()
  })
  await p.route('https://api.github.com/**',route=>route.fulfill({status:429,headers:{'access-control-allow-origin':'*'},body:''}))
  for(const [kind,status] of [['decline',/Declined/],['offline',/Board unavailable/],['manifest',/Board unavailable/],['quota',/rate limit reached/]]){
   mode=kind
   await p.click(kind==='decline'?'[data-relay=gap-board]':'[data-relay=scout]')
   await p.getByRole('button',{name:kind==='decline'?'Decline':'Allow once',exact:true}).click()
   await p.locator('#issue-list').getByText(status).waitFor()
   if(kind==='decline')assert.equal(contacts,0)
   assert.equal(await p.locator('[data-relay^="stage:"]').count(),0)
   assert.equal(await state(p),original)
  }
  assert.deepEqual(errors,[])
  await context.close()
  console.log('FIXTURE',width,'storage rollback, simultaneous approval, stale undo, damaged data and four board failures passed')
 }
}finally{await browser.close()}

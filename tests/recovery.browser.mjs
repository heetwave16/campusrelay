import {launchBrowser} from './local-browser.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const browser=await launchBrowser()
try{
 const page=await browser.newPage({viewport:{width:375,height:844},reducedMotion:'reduce'})
 page.setDefaultTimeout(8000)
 const origin='http://127.0.0.1:8787'
 const path='/api/llm/v1/chat/completions'
 let fail=true
 await page.route(origin+'/agent-manifest.json',async route=>{
  if(fail)return route.abort()
  const manifest=JSON.parse(await readFile(new URL('../dist/agent-manifest.json',import.meta.url),'utf8'))
  Object.assign(manifest.llm_router,{publisher_funded:true,base_url:origin+'/api/llm/v1',workspace_model:'gemini-3.1-flash-lite'})
  await route.fulfill({json:manifest})
 })
 await page.goto(origin+'/#workspace/brief')
 await page.waitForSelector('#quick-text')
 await page.waitForSelector('#assistant-status button',{state:'attached'})
 fail=false
 await page.locator('#assistant-status button').evaluate(el=>el.click())
 await page.waitForSelector('#ai-pill[data-live=true]')
 assert.equal(await page.locator('#ns-msgs').count(),1)
 await page.fill('#quick-text','Report due tomorrow 90 min')
 await page.locator('.proposal-row').nth(1).waitFor()
 const state=()=>page.evaluate(()=>localStorage.getItem('campusrelay-v3'))
 page.on('dialog',dialog=>dialog.accept())
 let count=0
 const held=[]
 await page.route(origin+path,async route=>{
  const req=route.request()
  assert.equal(req.headers().authorization,undefined)
  assert.equal(req.postDataJSON().reasoning_effort,'minimal')
  count++
  if(count===1)return route.fulfill({status:429,json:{}})
  held.push(route)
 })
 const ask=async()=>{
  const start=page.waitForRequest(origin+path)
  await page.click('#notice-ai')
  await start
 }
 await ask()
 await page.locator('#quick-preview').getByText(/Rate limit reached/i).first().waitFor()
 assert.equal(await state(),null)
 // Exercise the actual timeout path with a short browser-only deadline.
 await page.evaluate(()=>{
  const timeout=AbortSignal.timeout.bind(AbortSignal)
  AbortSignal.timeout=ms=>timeout(ms===12000?150:ms)
  window.restoreTimeout=()=>{AbortSignal.timeout=timeout}
 })
 await ask()
 await page.locator('#quick-preview').getByText(/Model timed out/).first().waitFor()
 await page.evaluate(()=>window.restoreTimeout())
 assert.equal(await state(),null)
 await ask()
 await page.click('[data-relay=cancel-ai]')
 await page.waitForSelector('#notice-ai:enabled')
 assert.equal(await page.locator('.proposal-row').count(),2)
 await page.fill('[data-field=effort]','135')
 assert.equal(await page.locator('.proposal-row').count(),3)
 assert.equal(await state(),null)
 await ask()
 assert.equal(await page.locator('[data-relay=accept-notice]').count(),0)
 await page.click('[data-relay=cancel-ai]')
 await page.click('[data-relay=accept-notice]')
 await page.waitForFunction(()=>!!localStorage.getItem('campusrelay-v3'))
 for(const route of held)await route.fulfill({json:{choices:[]}}).catch(()=>{})
 assert.equal(JSON.parse(await state()).plan.length,3)
 await page.reload()
 await page.waitForSelector('.week-row.saved')
 assert.equal(JSON.parse(await state()).plan.length,3)
 assert.equal(count,5)
 console.log('Startup retry, quota fallback, cancellation, edit and private approval after cancellation passed')
 for(const width of [375,1440]){
  const p=await browser.newPage({viewport:{width,height:850},hasTouch:width===375,timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
  p.setDefaultTimeout(8000)
  const requests=[],errors=[]
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,x-goog-api-key,content-type'}
  let scenario
  p.on('pageerror',e=>errors.push(e.name))
  await p.addInitScript(()=>{
   const original=AbortSignal.timeout.bind(AbortSignal)
   AbortSignal.timeout=ms=>original(ms===12000?140:ms)
  })
  await p.route('https://generativelanguage.googleapis.com/**',async route=>{
   const req=route.request()
   if(req.method()==='OPTIONS')return route.fulfill({headers,body:''})
   if(req.method()==='GET')return route.fulfill({headers,json:{data:[{id:'models/flash-dynamic',supports_tool_calling:true}]}})
   requests.push(req.postDataJSON())
   if(scenario==='timeout'||scenario==='cancel'){
    await new Promise(resolve=>setTimeout(resolve,550))
    return route.abort().catch(()=>{})
   }
   if(scenario==='late'){
    const body=requests.at(-1)
    if(body.messages.length>2)return route.fulfill({headers,status:503,body:''})
    const quotes=[JSON.parse(body.messages[1].content).notice]
    const tool={id:'calls',type:'function',function:{name:'identify_work',arguments:JSON.stringify({quotes})}}
    return route.fulfill({headers,json:{choices:[{message:{tool_calls:[tool]}}]}})
   }
   if(scenario==='offline')return route.abort('internetdisconnected')
   if(scenario==='malformed')return route.fulfill({headers,body:'not JSON'})
   if(scenario==='tool')return route.fulfill({headers,json:{choices:[{message:{tool_calls:[{id:'x',function:{name:'send_calendar',arguments:'{}'}}]}}]}})
   return route.fulfill({headers,status:scenario,json:{error:{message:'private provider diagnostic'}}})
  })
  const state=()=>p.evaluate(()=>localStorage.getItem('campusrelay-v3'))
  const paste=text=>p.fill('#quick-text',text)
  await p.goto('http://127.0.0.1:8787/#workspace/brief')
  await p.waitForSelector('#lookup-board:not([hidden])',{state:'attached'})
  await paste('Private lab tomorrow 10:00-10:45')
  await p.click('[data-relay=accept-notice]')
  await p.waitForFunction(()=>!!localStorage.getItem('campusrelay-v3'))
  const original=await state()
  await p.click('#ai-pill')
  await p.fill('#ns-key','AIza'+crypto.randomUUID())
  await p.waitForFunction(()=>document.querySelector('#ns-model').value==='flash-dynamic')
  await p.click('#ns-apply')
  await p.waitForFunction(()=>!!window.__nsweb.engine.byokKey)
  await paste('Dentist at 3 pm; Physics project due Friday')
  await p.locator('.notice-item').first().waitFor()
  assert.equal(await p.isVisible('#notice-ai'),false)
  assert.equal(requests.length,0)
  await paste('Quiz due tomorrow, call mom at 10 am')
  await p.locator('.notice-item').first().waitFor()
  assert.equal(await p.inputValue('[data-field=dueTime]'),'')
  assert.equal(await p.isVisible('#notice-ai'),false)
  assert.equal(requests.length,0)
  await paste('Physics project due in 4 days, 90 min')
  for(const [kind,reason] of [[401,'Key rejected'],[403,'Key rejected'],[429,'Rate limit'],['timeout','timed out'],['offline','Offline'],['malformed','Could not verify'],['tool','Could not verify'],['cancel','Cancelled']]){
   const start=requests.length
   scenario=kind
   p.once('dialog',d=>d.accept())
   await p.click('#notice-ai')
   if(kind==='cancel'){
    assert.match(await p.innerText('.notice-progress'),/Your calendar stays here/)
    await p.click('[data-relay=cancel-ai]')
   }
   await p.locator('#quick-preview').getByText(new RegExp(reason)).first().waitFor()
   const text=await p.innerText('#quick-preview')
   assert.match(text,/Local planner \(non-AI\)/)
   assert.doesNotMatch(text,/private provider diagnostic/)
   assert.equal(await p.locator('.proposal-row').count(),2)
   assert.equal(await state(),original)
   if(kind!=='cancel')assert.equal(requests.length-start,kind==='timeout'?2:1,kind)
   assert.equal(await p.inputValue('#quick-text'),'Physics project due in 4 days, 90 min')
  }
  scenario='late'
  const start=requests.length
  await p.fill('[data-field=effort]','80')
  p.once('dialog',d=>d.accept())
  await p.click('#notice-ai')
  await p.locator('#quick-preview').getByText(/Kept identified tasks/).first().waitFor()
  assert.match(await p.innerText('#quick-preview'),/Local planner \(non-AI\)/)
  assert.equal(await p.inputValue('[data-field=effort]'),'80')
  assert.equal(requests.length-start,3)
  assert.deepEqual(requests.at(-1),requests.at(-2))
  assert.equal(await state(),original)
  assert.doesNotMatch(JSON.stringify(requests),/Private lab|10:45|Dentist|studyStart|campusrelay-v3/)
  await p.context().setOffline(true)
  await p.locator('[data-relay=accept-notice]').evaluate(el=>{el.click();el.click()})
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).revision===2)
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('campusrelay-notice-draft')),null)
  assert.equal(JSON.parse(await state()).plan.length,3)
  await paste('Physics project due in 5 days')
  await p.waitForSelector('select[data-field=match]')
  assert.equal(await p.locator('[data-relay=accept-notice]').count(),0)
  await p.selectOption('[data-field=match]',{index:1})
  await p.click('[data-relay=accept-notice]')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).revision===3)
  assert.equal(JSON.parse(await state()).plan.length,3)
  await p.click('[data-relay=undo-plan]')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).revision===4)
  await paste('Report due Friday or Saturday')
  await p.locator('#notice-result').getByText(/What date/).waitFor()
  assert.equal(await p.locator('[data-relay=accept-notice]').count(),0)
  await p.context().setOffline(false)
  scenario='timeout'
  const input='  English project due tomorrow 45 min  '
  await paste(input)
  const count=requests.length+1
  const sent=p.waitForRequest(req=>req.method()==='POST')
  p.once('dialog',d=>d.accept())
  await p.click('#notice-ai')
  await sent
  await p.reload()
  await p.locator('#quick-preview').getByText(/Draft restored/).waitFor()
  assert.equal(await p.inputValue('#quick-text'),input)
  assert.equal(requests.length,count)
  assert.equal(JSON.parse(await state()).revision,4)
  await p.click('[data-relay=discard-notice]')
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('campusrelay-notice-draft')),null)
  assert.deepEqual(errors,[])
  await p.close()
  console.log('FIXTURE',width,'model failures, later 503, refresh, double approval, offline save, ambiguous update, privacy and undo passed')
 }
}finally{await browser.close()}

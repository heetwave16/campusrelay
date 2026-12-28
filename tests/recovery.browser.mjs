import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 for(const width of [375,1440]){
  const p=await browser.newPage({viewport:{width,height:850},hasTouch:width===375,timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
  p.setDefaultTimeout(8000)
  const requests=[],errors=[]
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,x-goog-api-key,content-type'}
  let scenario
  p.on('pageerror',e=>errors.push(e.name))
  await p.addInitScript(()=>{
   const original=AbortSignal.timeout.bind(AbortSignal)
   AbortSignal.timeout=ms=>original(ms===45000?140:ms)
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
  await paste('Physics project due in 4 days, 90 min')
  for(const [kind,reason] of [[401,'Key rejected'],[403,'Key rejected'],[429,'Rate limit'],['timeout','timed out'],['offline','Offline'],['malformed','Could not verify'],['tool','Could not verify'],['cancel','Cancelled']]){
   scenario=kind
   p.once('dialog',d=>d.accept())
   await p.click('#notice-ai')
   if(kind==='cancel')await p.click('[data-relay=cancel-ai]')
   await p.locator('#quick-preview').getByText(new RegExp(reason)).first().waitFor()
   const text=await p.innerText('#quick-preview')
   assert.match(text,/Local planner \(non-AI\)/)
   assert.doesNotMatch(text,/private provider diagnostic/)
   assert.equal(await p.locator('.proposal-row').count(),2)
   assert.equal(await state(),original)
  }
  assert.doesNotMatch(JSON.stringify(requests),/Private lab|10:45|Dentist|studyStart|campusrelay-v3/)
  await p.context().setOffline(true)
  await p.click('[data-relay=accept-notice]')
  assert.equal(JSON.parse(await state()).plan.length,3)
  await paste('Physics project due in 5 days')
  await p.waitForSelector('select[data-field=match]')
  assert.equal(await p.locator('[data-relay=accept-notice]').count(),0)
  await p.selectOption('[data-field=match]',{index:1})
  await p.click('[data-relay=accept-notice]')
  assert.equal(JSON.parse(await state()).plan.length,3)
  await p.click('[data-relay=undo-plan]')
  await paste('Report due Friday or Saturday')
  await p.locator('#notice-result').getByText(/What date/).waitFor()
  assert.equal(await p.locator('[data-relay=accept-notice]').count(),0)
  assert.deepEqual(errors,[])
  await p.close()
  console.log('FIXTURE',width,'8 model failures, offline save, ambiguous update, privacy and undo passed')
 }
}finally{await browser.close()}

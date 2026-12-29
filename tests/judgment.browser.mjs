import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const p=await browser.newPage({viewport:{width:375,height:844}})
 p.setDefaultTimeout(9000)
 const requests=[],notice='Physics project due tomorrow at 4 pm'
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,x-goog-api-key,content-type'}
 await p.route('https://generativelanguage.googleapis.com/**',route=>{
  const req=route.request()
  if(req.method()==='OPTIONS')return route.fulfill({headers,body:''})
  if(req.method()==='GET')return route.fulfill({headers,json:{data:[{id:'models/flash-dynamic',supports_tool_calling:true}]}})
  requests.push(req.postDataJSON())
  const first=requests.length===1
  const args=first?{quotes:[notice]}:{plans:[{minutes:90,steps:['Read sources','Test analysis'],priority:2,reason:'Allow time for checks'}]}
  const tool={id:'test'+requests.length,type:'function',function:{name:first?'identify_work':'outline_work',arguments:JSON.stringify(args)}}
  return route.fulfill({headers,json:{choices:[{message:{tool_calls:[tool]}}]}})
 })
 await p.goto('http://127.0.0.1:8787/#workspace/brief')
 await p.fill('#quick-text','Private lab tomorrow 10:00–10:45')
 await p.click('[data-relay=accept-notice]')
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3'))?.revision===1)
 await p.click('#ai-pill')
 await p.fill('#ns-key','AIza'+crypto.randomUUID())
 await p.waitForFunction(()=>document.querySelector('#ns-model').value==='flash-dynamic')
 await p.click('#ns-apply')
 await p.waitForFunction(()=>window.__nsweb.engine.byokKey)
 await p.fill('#quick-text',notice)
 assert.equal(requests.length,0)
 p.once('dialog',d=>d.dismiss())
 await p.click('#notice-ai')
 assert.equal(requests.length,0)
 p.once('dialog',d=>d.accept())
 await p.click('#notice-ai')
 await p.getByText(/Allow time for checks/).waitFor()
 assert.equal(requests.length,2)
 assert.doesNotMatch(JSON.stringify(requests),/Private lab|10:45|studyStart|campusrelay-v3/)
 assert.equal(await p.locator('.proposal-row').count(),2)
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).plan.length),1)
 await p.click('[data-relay=accept-notice]')
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3'))?.revision===2)
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).plan.length),3)
 console.log('Fixture model consent, privacy, two tool calls and approval passed')
}finally{await browser.close()}

import assert from 'node:assert/strict'
import {launchBrowser} from './local-browser.mjs'
const browser=await launchBrowser()
try{
 for(const port of [8787,8788]){
  for(const google of [true,false]){
   const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
   page.setDefaultTimeout(8000)
   const base='http://127.0.0.1:'+port+'/'
   const router=google?'https://generativelanguage.googleapis.com/v1beta/openai':'https://api.otari.ai/api/v1'
   const key=(google?'AIza':'otk_')+crypto.randomUUID()
   const requests=[]
   page.on('request',request=>{
    if(request.headers().authorization||request.headers()["x-goog-api-key"])requests.push(request.url())
   })
   let reject=false,hold=false
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,x-goog-api-key,content-type'}
   await page.route(/^https:\/\//,route=>{
    const request=route.request()
    if(hold)return
    if(request.url().endsWith('/chat/completions'))return route.fulfill({status:402,headers,json:{error:{message:'Insufficient balance'}}})
    if(reject)return route.fulfill({status:401,headers,json:{}})
    const data=[{id:'embedding'},{id:request.url().includes('googleapis.com')?'models/flash-dynamic':'qwen-live',supports_tool_calling:true},{id:'attached',byok:true}]
    return route.fulfill({headers,json:request.url().includes('api.github.com')?{items:[]}:{data}})
   })
   await page.goto(base+(port===8787?'#workspace/brief':''))
   await page.evaluate(()=>window.originalDocument=true)
   await page.waitForFunction(()=>window.__nsweb?.engine.top.network)
   await page.click("#ai-pill")
   await page.fill('#ns-key',key)
   assert.equal(await page.inputValue('#ns-router'),router)
   await page.waitForFunction(id=>document.querySelector('#ns-model').value===id,google?'flash-dynamic':'qwen-live')
   if(!google)await page.locator('#ns-router').evaluate(el=>{el.value='https://api.otari.ai/v1/'})
   await page.click('#ns-apply')
   await page.waitForFunction(()=>window.__nsweb?.engine.byokKey)
   assert.equal(await page.evaluate(()=>window.__nsweb.engine.top.llm.baseUrl),router)
   assert.equal(await page.evaluate(()=>window.originalDocument),true)
   assert.deepEqual(requests,[(google?router.slice(0,-7):router)+'/models'])
   assert.ok(await page.evaluate(k=>localStorage.getItem('nsweb-byok-profiles-v1')?.includes(k)&&!location.href.includes(k)&&!document.cookie.includes(k),key))
   if(port===8787)await page.locator('#lookup-board:not([hidden])').waitFor({state:'attached'})
   if(google&&port===8787){
    // The agent list used to cover the input and Send inside the drawer.
    await page.click('#copilot')
    for(const width of [1440,375]){
     await page.setViewportSize({width,height:844})
     await page.locator('#ns-input').click({timeout:3500})
     await page.keyboard.type('Find my shared assignments')
     const sent=page.waitForRequest('**/chat/completions')
     await page.locator('#ns-send').click({timeout:3500})
     await sent
     await page.waitForSelector('.ns-inputbar[data-turn-active="false"]')
     assert.equal(await page.inputValue('#ns-input'),'')
     assert.ok(await page.evaluate(()=>{
      const box=document.querySelector('#ns-send').getBoundingClientRect()
      const list=document.querySelector('[data-ns-slot=agents]').getBoundingClientRect()
      return box.bottom<=list.top&&box.right<=innerWidth
     }))
    }
    await page.click('#close-copilot')
    console.log('FIXTURE drawer input and Send reachable at 1440 and 375')
   }
   if(!google){
    await page.evaluate(()=>window.__nsweb.engine.askFromWorkspace('List the available actions'))
    await page.getByText('Switch to available free/BYOK model',{exact:true}).click()
    await page.waitForFunction(()=>window.__nsweb.engine.modelOverride==='attached')
    assert.ok(requests.includes(router+'/chat/completions'))
    assert.equal(requests.filter(url=>url===router+'/models').length,2)
    assert.ok(requests.every(url=>url.startsWith(router+'/')))
   }
   await page.click('#ai-pill')
   reject=true
   await page.fill('#ns-key','gsk_'+crypto.randomUUID())
   await page.getByText(/401 · access denied/).waitFor()
   await page.click('#ns-apply')
   assert.ok(await page.evaluate(k=>window.__nsweb.engine.byokKey===k,key))
   reject=false
   hold=true
   await page.fill('#ns-key','gsk_'+crypto.randomUUID())
   await page.locator('.relay-discover button').last().click()
   await page.getByText('Discovery stopped.').waitFor()
   hold=false
   await page.fill('#ns-key','gsk_'+crypto.randomUUID())
   await page.waitForFunction(()=>document.querySelector('#ns-model').value==='qwen-live')
   await page.click('#ns-apply')
   await page.waitForFunction(()=>window.__nsweb.engine.top.llm.baseUrl.includes('groq.com'))
   assert.equal(await page.evaluate(()=>window.originalDocument),true)
   assert.equal(await page.evaluate(()=>window.__nsweb.engine.history.length),0)
   const selected=await page.evaluate(()=>localStorage.getItem('nsweb-byok-profiles-v1'))
   await page.click('#ai-pill')
   await page.selectOption('#ns-profile',{index:2})
   await page.keyboard.press('Escape')
   assert.ok(await page.evaluate(saved=>localStorage.getItem('nsweb-byok-profiles-v1')===saved,selected))
   hold=true
   const inflight=page.waitForRequest('**/chat/completions')
   const turn=page.evaluate(()=>window.__nsweb.engine.askFromWorkspace('Check open time'))
   await inflight
   await page.locator('#ns-stop').evaluate(el=>el.click())
   await Promise.race([turn,new Promise((_,reject)=>setTimeout(()=>reject(Error('Turn did not stop')),3000))])
   assert.equal(await page.evaluate(()=>!!window.__nsweb.engine.currentClock),false)
   await page.close()
   console.log(port,google?'Gemini':'Otari','setup, correction, storage without reload passed')
  }
 }
 const page=await browser.newPage({reducedMotion:'reduce'})
 await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}))
 await page.goto('http://127.0.0.1:8787/#workspace/brief')
 await page.waitForFunction(()=>window.__nsweb?.engine.top.network)
 assert.equal(await page.locator('#storage').isVisible(),false)
 await page.click('.notice-tools summary')
 await page.locator('[data-do=loadDemo]').first().click()
 assert.match(await page.innerText('#storage'),/in this tab only/)
 assert.match(await page.innerText('#screen'),/30 min overlap/i)
 console.log('Blocked storage fallback passed')
}finally{await browser.close()}

import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROME})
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
    if(request.headers().authorization)requests.push(request.url())
   })
   await page.route(/^https:\/\//,route=>{
    const request=route.request()
    return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization'},json:request.url().includes('api.github.com')?{items:[]}:{data:[]}})
   })
   await page.goto(base)
   await page.waitForFunction(()=>window.__nsweb?.engine.top.network)
   if(port===8787){await page.click('#openNav');await page.click('#nav [data-id="5"]')}
   await page.fill('#ns-key',key)
   assert.equal(await page.inputValue('#ns-router'),router)
   assert.equal(await page.inputValue('#ns-model'),google?'gemini-helium':'alibaba/qwen-3.5-35b-a3b')
   if(!google)await page.locator('#ns-router').evaluate(el=>{el.value='https://api.otari.ai/v1/'})
   await Promise.all([page.waitForEvent('load'),page.click('#ns-apply')])
   await page.waitForFunction(()=>window.__nsweb?.engine.byokKey)
   assert.equal(await page.evaluate(()=>window.__nsweb.engine.top.llm.baseUrl),router)
   assert.deepEqual(requests,[router+'/models'])
   assert.ok(await page.evaluate(k=>localStorage.getItem('nsweb-byok-profiles-v1')?.includes(k)&&!location.href.includes(k)&&!document.cookie.includes(k),key))
   if(port===8787)await page.locator('#lookup-board:not([hidden])').waitFor({state:'attached'})
   await page.close()
   console.log(port,google?'Gemini':'Otari','setup, correction, storage and reload passed')
  }
 }
 const page=await browser.newPage({reducedMotion:'reduce'})
 await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}))
 await page.goto('http://127.0.0.1:8787/')
 await page.waitForFunction(()=>window.__nsweb?.engine.top.network)
 assert.equal(await page.locator('#storage').isVisible(),false)
 await page.locator('[data-do=loadDemo]').first().click()
 assert.match(await page.innerText('#storage'),/in this tab only/)
 assert.match(await page.innerText('#screen'),/30 min overlap/i)
 console.log('Blocked storage fallback passed')
}finally{await browser.close()}

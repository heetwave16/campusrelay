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
 await page.getByText(/quota reached/i).waitFor()
 assert.equal(await state(),null)
 // Exercise the actual timeout path with a short browser-only deadline.
 await page.evaluate(()=>{
  const timeout=AbortSignal.timeout.bind(AbortSignal)
  AbortSignal.timeout=ms=>timeout(ms===45000?150:ms)
  window.restoreTimeout=()=>{AbortSignal.timeout=timeout}
 })
 await ask()
 await page.getByText(/Analysis timed out/).waitFor()
 await page.evaluate(()=>window.restoreTimeout())
 assert.equal(await state(),null)
 await ask()
 await page.click('[data-relay=cancel-ai]')
 assert.equal(await page.isEnabled('#notice-ai'),true)
 assert.equal(await page.locator('.proposal-row').count(),2)
 await ask()
 await page.fill('[data-field=effort]','135')
 assert.equal(await page.isEnabled('#notice-ai'),true)
 assert.equal(await page.locator('.proposal-row').count(),3)
 assert.equal(await state(),null)
 await ask()
 await page.click('[data-relay=accept-notice]')
 for(const route of held)await route.fulfill({json:{choices:[]}}).catch(()=>{})
 assert.equal(JSON.parse(await state()).plan.length,3)
 await page.reload()
 await page.waitForSelector('.week-row.saved')
 assert.equal(JSON.parse(await state()).plan.length,3)
 assert.equal(count,5)
 console.log('Startup retry, quota fallback, cancellation, edit and private approval during analysis passed')
}finally{await browser.close()}

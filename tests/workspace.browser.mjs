// Opt-in only. Uses a synthetic notice and up to three requests to the configured model account.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {loadEnvFile} from 'node:process'
if(!process.env.CAMPUS_PORT)loadEnvFile()
const groq=process.env.LOCAL_AI_PROVIDER==='groq'
const url='http://127.0.0.1:'+Number(process.env.CAMPUS_PORT||8787)
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 page.setDefaultTimeout(12000)
 const requests=[],errors=[]
 await page.route('**/*',route=>{
  if(new URL(route.request().url()).origin!==url)return route.abort()
  return route.continue()
 })
 page.on('pageerror',e=>errors.push(e.name))
 page.on('response',r=>{if(r.url().includes('/api/llm/'))requests.push(r.status())})
 await page.goto(url+'/#workspace/brief')
 await page.waitForFunction(()=>window.__nsweb?.engine.publisherFundedLLM)
 assert.equal(await page.evaluate(()=>!!window.__nsweb.engine.byokKey),false)
 await page.fill('#quick-text','Physics project due tomorrow at 4 pm, 3 hours')
 await page.locator('.proposal-row').nth(3).waitFor()
 const click=()=>page.click('#notice-ai')
 page.once('dialog',d=>d.dismiss())
 await click()
 assert.equal(requests.length,0)
 let disclosed=false
 page.once('dialog',async d=>{
  disclosed=d.message().includes(groq?'Groq':'Google Gemini')
  if(disclosed)await d.accept()
  else await d.dismiss()
 })
 await click()
 await page.waitForFunction(()=>!document.querySelector('#notice-ai').disabled,undefined,{timeout:50000})
 console.log('Provider HTTP statuses',requests)
 assert.ok(disclosed)
 const preview=await page.innerText('#quick-preview')
 assert.ok(preview.includes(groq?'AI · openai/gpt-oss-120b':'AI · gemini-'),preview.split('\n')[0])
 assert.ok(requests.length>=2&&requests.length<=3&&requests.every(n=>n===200))
 assert.equal(await page.evaluate(()=>localStorage.getItem('campusrelay-v3')),null)
 assert.equal(await page.locator('.proposal-row').count(),4)
 await page.click('[data-relay=accept-notice]')
 await page.reload()
 await page.waitForSelector('.week-row.saved')
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 assert.equal(state.plan.length,4)
 assert.ok(state.entries.every(e=>!e.shared))
 assert.ok(state.entries[0].steps.length)
 assert.deepEqual(errors,[])
 console.log(groq?'Groq':'Gemini','notice analysis, consent, approval and private reload passed')
}finally{await browser.close()}

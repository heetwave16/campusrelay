// The default check reads only provider availability. Explicit provider
// arguments opt in to an account read and review in a disposable profile.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const requested=new Set(process.argv.slice(2))
const origin='http://127.0.0.1:'+Number(process.env.CAMPUS_PORT||8787)
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(47000)
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==origin||req.method()!=='GET')return route.abort()
  if(url.pathname.startsWith('/sync/')&&url.pathname!=='/sync/status'&&!requested.has(url.pathname.slice(6)))return route.abort()
  return route.continue()
 })
 const status=page.waitForResponse(origin+'/sync/status')
 await page.goto(origin+'/#workspace/sources')
 const res=await status
 assert.equal(res.status(),200)
 const {providers}=await res.json()
 assert.equal(providers.length,8)
 for(const id of requested)if(!providers.some(p=>p.id===id))throw Error('Unknown connector')
 for(const {id,configured,oauth} of providers){
  console.log(id,configured?'configured':oauth?'needs authorization':'unconfigured')
  if(!requested.has(id))continue
  if(!configured){process.exitCode=1;continue}
  const button=page.locator('[data-do=sync][data-id="'+id+'"]')
  const pending=page.waitForResponse(origin+'/sync/'+id)
  await button.click()
  const response=await pending
  if(!response.ok()){console.log(id,'HTTP',response.status());process.exitCode=1;continue}
  const result=await response.json()
  await page.waitForSelector('#inside')
  console.log(id,'review',result.out.length,'available',result.skipped,'skipped',!!result.truncated?'limited':'')
  assert.ok(Array.isArray(result.out))
  assert.equal(await page.evaluate(()=>localStorage.getItem('campusrelay-v3')),null)
  await page.keyboard.press('Escape')
 }
}finally{await browser.close()}

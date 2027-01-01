// Opt-in anonymous integration test. Only public repository reads are allowed.
import {launchBrowser} from './local-browser.mjs'
import assert from 'node:assert/strict'
const browser=await launchBrowser()
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(22000)
 const origin='http://127.0.0.1:8787',repo='microsoft/vscode'
 const statuses=[],errors=[]
 page.on('pageerror',e=>errors.push(e.name))
 page.on('response',r=>{if(r.url().startsWith('https://api.github.com/'))statuses.push(r.status())})
 await page.route('**/*',route=>{
  const req=route.request(),u=new URL(req.url())
  if(u.origin===origin)return route.continue()
  if(u.origin==='https://api.github.com'&&['issues','milestones'].some(k=>u.pathname==='/repos/'+repo+'/'+k)&&
    req.method()==='GET'&&!req.headers().authorization&&!req.headers().cookie&&!req.headers().referer)return route.continue()
  errors.push('unexpected outbound request')
  return route.abort()
 })
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 const review=async()=>{
  await page.click('[data-do=native][data-id=GitHub]')
  await page.fill('#nativeTarget',repo)
  await page.click('[data-do=nativeFetch]')
  await page.waitForFunction(()=>document.querySelector('#inside .review')||document.querySelector('#inside [data-do=close]')||/HTTP|blocked|unavailable/i.test(document.querySelector('#nativeStatus')?.textContent||''))
  console.log(statuses, (await page.innerText('#inside p')).slice(0,100))
 }
 await page.goto(origin+'/#workspace/sources')
 await review()
 assert.equal(await state(),null)
 const milestone=page.locator('#inside .review').filter({has:page.locator('a[href*="/milestone/"]')}).first()
 await page.click('[data-do=select][data-id=""]')
 await milestone.locator('input').check()
 await page.click('#inside [data-do=accept]')
 const first=await state()
 assert.equal(first.entries.length,1)
 const [saved]=first.entries
 assert.equal(saved.shared,false)
 assert.equal(saved.connector,'GitHub')
 assert.match(saved.providerId,/^GitHub:Milestone:/)
 await page.goto(origin+'/#workspace/sources')
 await page.reload()
 assert.deepEqual(await state(),first)
 await review()
 assert.equal(await page.locator('#inside .review a').evaluateAll((links,url)=>links.filter(a=>a.href===url).length,saved.url),0)
 await page.keyboard.press('Escape')
 assert.deepEqual(await state(),first)
 assert.deepEqual(errors,[])
 assert.deepEqual(statuses,[200,200,200,200])
 console.log('Anonymous GitHub issues and milestones, selective import, private reload and duplicate suppression passed')
}finally{await browser.close()}

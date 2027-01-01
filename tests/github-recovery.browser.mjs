import assert from 'node:assert/strict'
import {launchBrowser} from './local-browser.mjs'

const browser=await launchBrowser()
try{
 const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}})
 page.setDefaultTimeout(9000)
 const headers={'access-control-allow-origin':'*'}
 const url='https://github.com/example/project'
 let available=false
 await page.route('https://api.github.com/repos/example/project/**',route=>{
  if(route.request().url().includes('/milestones')){
   if(!available)return route.fulfill({status:503,headers,json:{}})
   return route.fulfill({headers,json:[{id:7,title:'Submission',html_url:url+'/milestone/1',due_on:'2031-04-25T00:00:00Z'}]})
  }
  return route.fulfill({headers,json:[{id:7,title:'Draft notes',html_url:url+'/issues/7'}]})
 })
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 const review=async()=>{
  await page.click('[data-do=native][data-id=GitHub]')
  await page.fill('#nativeTarget','example/project')
  await page.click('[data-do=nativeFetch]')
  await page.waitForSelector('#inside .review')
  assert.equal(await page.locator('#inside .review').count(),1)
 }
 await page.goto('http://127.0.0.1:8787/#workspace/sources')
 await review()
 assert.match(await page.innerText('#inside'),/milestones unavailable \(HTTP 503\)/i)
 assert.equal(await state(),null)
 await page.click('[data-do=accept]')
 const first=await state()
 assert.equal(first.entries.length,1)
 available=true
 await page.goto('http://127.0.0.1:8787/#workspace/sources')
 await review()
 assert.match(await page.innerText('#inside'),/1 new · 0 changed · 1 skipped/)
 assert.deepEqual(await state(),first)
 await page.click('[data-do=accept]')
 const second=await state()
 assert.deepEqual(second.entries[0],first.entries[0])
 assert.equal(second.entries[1].date,'2031-04-25')
 assert.ok(second.entries.every(e=>e.shared===false))
 console.log('GitHub 503 fixture, selective recovery, separate IDs and private persistence passed')
}finally{await browser.close()}

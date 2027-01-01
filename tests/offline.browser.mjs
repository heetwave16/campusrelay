import assert from 'node:assert/strict'
import {chromium} from 'playwright'

// Run after python3 package.py. Even a relative file request breaks portability.
const file=new URL('../release/CampusRelay-Local.html',import.meta.url).href
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({offline:true,timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
 page.setDefaultTimeout(8000)
 const errors=[],unexpected=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
 page.on('request',request=>{
  if(request.url().split('#')[0]!==file)unexpected.push(request.url().slice(0,160))
 })
 await page.clock.install({time:new Date('2031-04-23T08:00:00+05:30')})
 await page.goto(file)
 assert.deepEqual(unexpected,[])
 assert.deepEqual(errors,[])
 assert.deepEqual(await page.locator('#intro img').evaluateAll(images=>images.map(i=>i.complete&&i.naturalWidth>0)),[true,true])
 await page.getByRole('link',{name:'Open workspace'}).first().click()
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 await page.fill('#quick-text','Physics project due tomorrow at 4 pm, 3 hours')
 await page.locator('.proposal-row').nth(3).waitFor()
 assert.equal(await state(),null)
 await page.locator('[data-relay="accept-notice"]').click()
 const accepted=await state()
 assert.equal(accepted.plan.length,4)
 assert.ok(accepted.entries.every(item=>!item.shared))
 await page.reload()
 await page.locator('#quick-text').waitFor()
 assert.deepEqual(await state(),accepted)
 await page.locator('#nav [data-id="1"]').click()
 await page.locator('#screen [data-record]').filter({hasText:/Physics project/i}).first().waitFor()
 await page.locator('#nav [data-id="5"]').click()
 await page.getByRole('button',{name:'Next deadlines'}).click()
 assert.match(await page.innerText('#answer'),/Physics project/i)
 await page.locator('#nav [data-id="6"]').click()
 assert.equal(await page.locator('#mcpUrl').isVisible(),false)
 await page.locator('[data-do="native"][data-id="Slack"]').click()
 assert.equal(await page.locator('#nativeToken').isVisible(),false)
 await page.fill('#nativeText',JSON.stringify([{text:'CS 301 study group meeting tomorrow at 10 am'}]))
 await page.locator('[data-do="nativeRead"]').click()
 await page.locator('#inside .review').waitFor()
 assert.deepEqual(await state(),accepted)
 assert.deepEqual(unexpected,[])
 assert.deepEqual(errors,[])
 console.log('Offline HTML passed. Images, notice approval, reload, quick answers and import review without network or sidecar files.')
}finally{await browser.close()}

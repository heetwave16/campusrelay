import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROME})
const url=(process.env.CAMPUS_TEST_URL||'http://127.0.0.1:8787/')+'#workspace/brief'
try{
 const context=await browser.newContext({timezoneId:'Asia/Kolkata',viewport:{width:375,height:840},reducedMotion:'reduce'})
 const errors=[]
 const tab=async()=>{
  const page=await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  // Control the browser clock only. All planner, storage and import code is real.
  await page.clock.install({time:new Date('2031-04-23T08:00:00+05:30')})
  await page.goto(url)
  await page.waitForSelector('#quick-text')
  return page
 }
 const p=await tab()
 const second=await tab()
 const snapshot=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 async function add(page,raw){
  await page.fill('#quick-text',raw)
  await page.click('.notice-tools summary')
  await page.click('#quick-review')
  await page.click('#edit button.solid')
  await page.waitForSelector('#edit',{state:'detached'})
 }
 await add(p,'CS 401 assignment due tomorrow at 4 PM')
 await second.waitForSelector('.week-row.new')
 assert.equal((await snapshot(p)).entries[0].dueTime,'16:00')
 assert.match(await p.innerText('#adaptive-week'),/09:00–09:45/)
 await p.click('[data-relay=decline-week]')
 assert.deepEqual((await snapshot(p)).plan,[])
 await p.click('[data-relay=restore-week]')
 await p.click('[data-relay=approve-week]')
 await second.waitForSelector('.week-row.saved')
 const first=await snapshot(p)
 assert.equal(first.plan.length,1)
 assert.equal(first.entries[1].shared,false)
 await add(second,'Private lab today 09:00–10:00')
 await p.waitForSelector('.week-row.move')
 assert.match(await p.innerText('#adaptive-week'),/10:00–10:45/)
 assert.match(await p.innerText('#adaptive-week'),/Overlaps Private lab/)
 assert.equal((await snapshot(p)).entries[1].start,'09:00')
 await p.click('[data-relay=approve-week]')
 await p.waitForSelector('.week-row.saved')
 assert.equal((await snapshot(p)).entries[1].start,'10:00')
 await second.close()
 await p.reload()
 await p.waitForSelector('.week-row.saved')
 assert.equal((await snapshot(p)).entries[1].start,'10:00')
 await p.clock.fastForward('02:46:00')
 await p.waitForSelector('.week-row.move')
 assert.match(await p.innerText('#adaptive-week'),/Uncompleted session ended/)
 await p.click('[data-relay=approve-week]')
 await p.waitForSelector('.week-row.saved')
 const revised=await snapshot(p)
 assert.deepEqual(revised.plan,[first.plan[0],revised.entries[2].id])
 assert.equal(revised.entries[1].start,'11:00')
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 const download=p.waitForEvent('download')
 await p.click('[data-relay=plan-export]')
 const text=await readFile(await (await download).path(),'utf8')
 assert.match(text,/DTSTART:20310423T110000/)
 assert.equal(text.match(/SUMMARY:Study/g)?.length,1)
 await p.click('.week-row [data-relay^="complete:"]')
 assert.equal(await p.locator('.week-row').count(),0)
 assert.deepEqual(errors,[])
 console.log('Adaptive week passed. Two live tabs, deadline, consent, private conflict, missed time, reload, export, completion.')
}finally{await browser.close()}

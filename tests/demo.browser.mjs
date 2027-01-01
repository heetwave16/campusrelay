import {launchBrowser} from './local-browser.mjs'
import assert from 'node:assert/strict'
const browser=await launchBrowser()
try{
 for(const width of [375,1360]){
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Asia/Kolkata',reducedMotion:'reduce'})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.clock.install({time:new Date('2031-04-23T08:00:00+05:30')})
  await page.goto('http://127.0.0.1:8787/#workspace/brief')
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
  await page.click('.demo-start [data-do=loadDemo]')
  assert.equal((await state()).entries.length,7)
  await page.click('[data-relay=approve-week]')
  await page.waitForSelector('.week-row.saved')
  const before=await state()
  const sessions=before.entries.filter(e=>e.studyFor)
  assert.equal(sessions.length,2)
  await page.click('[data-relay^="lab-example:"]')
  await page.waitForSelector('.proposal-row.revised')
  assert.match(await page.innerText('#notice-result'),/1 session moves · 1 unchanged/)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(await state(),before)
  if(process.env.DEMO_CAPTURE&&width===1360){
   await page.waitForSelector('#toast',{state:'hidden'})
   await page.screenshot({path:process.env.DEMO_CAPTURE})
  }
  await page.click('[data-relay=accept-notice]')
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).entries.some(e=>e.title.startsWith('Demo lab change')))
  const after=await state()
  const lab=after.entries.find(e=>e.title.startsWith('Demo lab change'))
  assert.equal(lab.shared,false)
  assert.ok(after.plan.includes(lab.id))
  const moved=sessions.filter(s=>s.start!==after.entries.find(e=>e.id===s.id)?.start)
  assert.equal(moved.length,1)
  assert.equal(moved[0].start,lab.start)
  await page.reload()
  await page.waitForSelector('.week-row.saved')
  assert.deepEqual(await state(),after)
  assert.equal(await page.locator('[data-relay^="lab-example:"]').count(),0)
  assert.deepEqual(errors,[])
  await page.close()
  console.log(width,'synthetic lab changed one saved session, preserved the other and survived reload')
 }
}finally{await browser.close()}

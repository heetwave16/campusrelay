import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 for(const width of [375,1440]){
  const page=await browser.newPage({viewport:{width,height:850},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',hasTouch:width===375})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.clock.install({time:new Date('2031-04-23T08:00:00+05:30')})
  await page.route('https://api.github.com/**',route=>route.fulfill({
   headers:{'access-control-allow-origin':'*'},
   json:{items:[{id:1,number:12,state:'open',title:'Improve docs',html_url:'https://github.com/test/project/issues/12',labels:[{name:'good first issue'}],updated_at:'2031-04-22T00:00:00Z'}]}
  }))
  const click=id=>page.locator('[data-relay="'+id+'"]').first().click()
  const paste=text=>page.fill('#quick-text',text)
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.goto((process.env.CAMPUS_TEST_URL||'http://127.0.0.1:8787/')+'#workspace/brief')
  await page.locator('#lookup-board:not([hidden])').waitFor({state:'attached'})
  await paste('Physics project due tomorrow at 4 pm, 3 hours')
  await page.locator('.proposal-row').nth(3).waitFor()
  assert.equal(await state(),null)
  await page.fill('[data-field=effort]','135')
  await page.check('[data-field=remember]')
  assert.equal(await page.locator('.proposal-row').count(),3)
  await fits()
  await click('accept-notice')
  assert.equal((await state()).plan.length,3)
  await paste('Private lab today 09:00–09:45')
  await page.locator('#notice-result s').waitFor()
  assert.match(await page.innerText('#notice-result'),/Overlaps Private lab/)
  assert.equal((await state()).plan.length,3)
  await click('accept-notice')
  assert.equal((await state()).plan.length,4)
  await click('undo-plan')
  assert.equal((await state()).plan.length,3)
  await paste('Private lab today 09:00–09:45')
  await click('accept-notice')
  await click('gap-board')
  await page.getByRole('button',{name:'Allow once'}).click()
  await page.locator('[data-relay^="stage:"]').first().click()
  await page.locator('#screen [data-relay=yes]').first().click()
  await page.locator('.week-row a').first().waitFor()
  assert.equal((await state()).plan.length,5)
  await fits()
  await click('undo-plan')
  assert.equal((await state()).plan.length,4)
  assert.deepEqual(errors,[])
  await page.close()
  console.log(width,'notice, repair, board and undo passed (fixture GitHub response)')
 }
}finally{await browser.close()}

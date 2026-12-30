import {chromium} from 'playwright'
import assert from 'node:assert/strict'

// A cold board used to invite a question before either chat or model setup
// existed. Hold its real manifest response until the initial UI is checked.
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const base='http://127.0.0.1:8788/'
 for(const width of [375,1440]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'})
  page.setDefaultTimeout(12000)
  const gate=Promise.withResolvers()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  await page.route(base+'agent-manifest.json',async route=>{
   await gate.promise
   await route.continue()
  })
  await page.route('https://api.github.com/**',r=>r.abort())
  try{
   const pending=page.waitForRequest(base+'agent-manifest.json')
   await page.goto(base,{waitUntil:'domcontentloaded'})
   await pending
   assert.equal(await page.getByRole('link',{name:/Ask the board/i}).count(),0)
   assert.equal(await page.locator('#ai-pill').isEnabled(),false)
   assert.equal(await page.locator('#ns-key').count(),0)
   await page.getByRole('button',{name:'Retry GitHub'}).waitFor()
  }finally{gate.resolve()}
  await page.getByRole('button',{name:/AI setup/i}).click()
  assert.equal(await page.locator('dialog[open] #ns-key').count(),1)
  assert.equal(await page.locator('#ns-key').getAttribute('type'),'password')
  assert.equal(await page.locator('#ns-key').evaluate(e=>document.activeElement===e),true)
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:/Ask the board/i}).click()
  await page.locator('#ns-input').click()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  await page.close()
  console.log('FIXTURE',width,'public search during delayed agent startup, model setup and chat navigation passed')
 }
}finally{await browser.close()}

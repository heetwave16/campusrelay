// Opt-in model-driven mutation on a synthetic deadline in an isolated profile.
import {chromium} from 'playwright'
import {loadEnvFile} from 'node:process'
import assert from 'node:assert/strict'
loadEnvFile()
const origin='http://127.0.0.1:'+Number(process.env.CAMPUS_PORT||8787)
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(36000)
 const errors=[],statuses=[]
 let calls=0
 page.on('pageerror',e=>errors.push(e.name))
 page.on('response',r=>{if(r.url().includes('/api/llm/'))statuses.push(r.status())})
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==origin||req.headers().authorization||req.postData()?.includes('Private sentinel')){
   errors.push('unexpected disclosure')
   return route.abort()
  }
  if(url.pathname.includes('/api/llm/')&&++calls>7)return route.abort()
  return route.continue()
 })
 await page.goto(origin+'/#workspace/agents')
 await page.waitForFunction(()=>window.__nsweb?.engine.publisherFundedLLM)
 const id=await page.evaluate(async()=>{
  const {store,day,persist}=await import('./board.js')
  const {shift}=await import('./core.js')
  const task=store.add({title:'Biology paper',category:'Academic',source:'Sample syllabus',detail:'',date:shift(day,2),dueTime:'16:00',effort:45}).entry
  task.shared=true
  store.add({title:'Private sentinel',category:'Academic',detail:'',source:'Test'})
  persist()
  return task.id
 })
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 const before=await state()
 const turn=page.evaluate(()=>window.__nsweb.engine.askFromWorkspace('Book one 45-minute study session for my Biology paper before its deadline. Choose the first available time.'))
 const confirm=page.getByRole('dialog').getByRole('button',{name:'Confirm actions'})
 if(await Promise.race([confirm.waitFor().then(()=>true),turn.then(()=>false)])){
  assert.match(await page.innerText('dialog[open]'),/lock_study_block|schedule_study_block/)
  await confirm.click()
  const accept=page.locator('#screen [data-relay=yes]').first()
  await accept.waitFor()
  assert.deepEqual(await state(),before)
  assert.match(await page.innerText('#screen .ghost-card'),/Shared with AI/i)
  await accept.click()
 }
 await turn
 const result=await page.evaluate(()=>{
  const events=window.__nsweb.trace.events
  return {verified:events.filter(e=>e.kind==='model_call'&&e.verifiedReal===true&&e.status==='ok').length,
    receipts:events.filter(e=>e.kind==='action_receipt').map(e=>[e.action,e.status]),
    tools:events.filter(e=>e.kind==='tool'&&e.status!=='running').map(e=>[e.tool,e.status])}
 })
 console.log(JSON.stringify({calls,statuses,errors,...result}))
 if(result.receipts.length<2)console.log((await page.innerText('#ns-msgs')).slice(-400))
 assert.deepEqual(errors,[])
 assert.ok(statuses.every(n=>n===200)&&calls>=2&&calls===result.verified)
 assert.ok(result.receipts.some(([name,status])=>/read_plan|get_workspace_state/.test(name)&&status==='succeeded'))
 assert.ok(result.receipts.some(([name,status])=>/lock_study_block|schedule_study_block/.test(name)&&status==='succeeded'))
 await page.goto(origin+'/#workspace/brief')
 await page.reload()
 await page.waitForSelector('.week-row.saved')
 const saved=await state()
 assert.equal(saved.plan.length,1)
 assert.equal(saved.entries.find(e=>e.id===saved.plan[0]).studyFor,id)
 assert.equal(await page.locator('.week-row').count(),1)
 console.log('Model booked one approved study session and the planner retained the deadline link after reload')
}finally{await browser.close()}

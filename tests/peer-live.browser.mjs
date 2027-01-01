// Explicit opt-in. Empty Chrome profile, synthetic private marker, one public
// search. Bound model traffic even if the selected agent loops.
import {chromium} from 'playwright'
import {loadEnvFile} from 'node:process'
import assert from 'node:assert/strict'
loadEnvFile()
const port=Number(process.env.CAMPUS_PORT||8787)
const origin='http://127.0.0.1:'+port,board='http://127.0.0.1:'+(port+1)
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(36000)
 const errors=[],responses=[]
 let approved=false,searches=0,modelCalls=0
 page.on('pageerror',e=>errors.push(e.name))
 page.on('response',r=>{
  if(r.url().includes('/api/llm/')||r.url().startsWith('https://api.github.com/search/issues'))responses.push(r.status())
 })
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if(JSON.stringify([req.url(),req.headers(),req.postData()]).includes('Private sentinel')||req.headers().authorization){
   errors.push('unexpected disclosure')
   return route.abort()
  }
  if(url.origin===origin){
   if(url.pathname.includes('/api/llm/')&&++modelCalls>10)return route.abort()
   return route.continue()
  }
  if(!approved){errors.push('unapproved request');return route.abort()}
  if(url.origin===board&&req.method()==='GET'&&!url.search)return route.continue()
  if(url.origin==='https://api.github.com'&&url.pathname==='/search/issues'&&
     url.searchParams.get('q')==='is:issue is:open is:public archived:false no:assignee label:"good first issue" language:Python'&&++searches===1)return route.continue()
  errors.push('unexpected destination or query')
  return route.abort()
 })
 await page.goto(origin+'/#workspace/brief')
 await page.waitForFunction(()=>window.__nsweb?.engine.publisherFundedLLM)
 await page.evaluate(async()=>{
  const {store,persist}=await import('./board.js')
  store.add({title:'Private sentinel',category:'Academic',detail:'',source:'Test'})
  persist()
  document.addEventListener('relay-issues',event=>{window.verifiedIssues=event.detail})
 })
 const turn=page.evaluate(()=>window.__nsweb.engine.askFromWorkspace('Ask the independent opportunity board for Python good first issues. Cite a verified issue URL if available.'))
 const consent=page.getByRole('button',{name:'Allow once'})
 const asked=await Promise.race([consent.waitFor().then(()=>true),turn.then(()=>false)])
 if(asked){
  assert.match(await page.innerText('dialog[open]'),/Python \| good first issue/)
  approved=true
  await consent.click()
 }
 await turn
 const result=await page.evaluate(()=>{
  const events=window.__nsweb.trace.events,issues=window.verifiedIssues||[]
  return {models:events.filter(e=>e.kind==='model_call'&&e.status!=='running').map(e=>[e.status,e.verifiedReal,e.respModel]),
   receipts:events.filter(e=>e.kind==='action_receipt').map(e=>[e.action,e.status]),
   verified:issues.length,cited:issues.some(r=>document.querySelector('#ns-msgs').innerText.includes(r.url)||Array.from(document.querySelectorAll('#ns-msgs a')).some(a=>a.href===r.url)),
   tools:events.filter(e=>e.kind==='tool'&&e.status!=='running').map(e=>[e.tool,e.status])}
 })
 console.log(JSON.stringify({modelCalls,searches,responses,errors,...result}))
 assert.deepEqual(errors,[])
 assert.ok(asked)
 assert.equal(searches,1)
 assert.ok(responses.every(s=>s===200))
 assert.ok(result.models.length===modelCalls&&modelCalls>=2&&result.models.every(([,real])=>real))
 assert.ok(result.receipts.some(([name,status])=>name==='search_board'&&status==='succeeded'))
 assert.ok(result.verified>0)
 assert.ok(result.cited)
 await page.click('#nav [data-id="3"]')
 await page.locator('[data-relay^="stage:"]').first().click()
 await page.click('#screen [data-relay=yes]')
 await page.reload()
 await page.waitForSelector('.week-row a')
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).entries.filter(e=>e.sprintUntil&&!e.shared).length),1)
 console.log('Approved private issue sprint survived reload')
}finally{await browser.close()}

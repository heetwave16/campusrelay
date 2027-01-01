import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'
import {createHash} from 'node:crypto'
import {notices,now,checkNotice} from '../tests/notices.mjs'
import {analyzeNotice,planNotice,modelRequest,noticeError,noticeTimeout} from '../dist/judgment.js'
import {google,endpoint} from '../dist/runtime/catalog.js'
import {CampusStore,conflicts} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

const gemini='gemini-3.1-flash-lite'
const providers={
 gemini:{model:gemini,base:google,variable:'GEMINI_API_KEY'},
 groq:{model:'llama-3.3-70b-versatile',base:'https://api.groq.com/openai/v1',variable:'GROQ_API_KEY'}
}

// The CLI only reads the two named keys. Never source shell code or pass .env
// values to child processes, the app bundle, checkpoints, or diagnostic output.
export function localProvider(choice,env=process.env,file=new URL('../.env',import.meta.url)){
 const local=existsSync(file)?parseEnv(readFileSync(file,'utf8')):{}
 const read=name=>env[name]?.trim()||local[name]?.trim()||''
 if(choice==='auto')choice=read('GEMINI_API_KEY')||!read('GROQ_API_KEY')?'gemini':'groq'
 if(!Object.hasOwn(providers,choice))throw Error('Unknown provider')
 const {variable,base}=providers[choice]
 const key=read(variable)
 if(key&&endpoint(key)&&endpoint(key)!==base)throw Error('Key does not match provider')
 return {provider:choice,key}
}

function suiteId(){
 const hash=createHash('sha256')
 for(const path of ['model-eval.mjs','../tests/notices.mjs','../dist/judgment.js','../dist/notice.js','../dist/core.js','../dist/adaptive.js'])
  hash.update(readFileSync(new URL(path,import.meta.url)))
 return hash.digest('hex').slice(0,16)
}
const planned=3*notices.length
const usd=value=>Number.isFinite(value)?Number(value.toFixed(7)):null
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const expectedOf=test=>({dates:test[1],effort:test[2]??null,moved:!!test[3]})
const summarizeActual=result=>Array.isArray(result)?result.map(e=>({title:e.title,date:e.date,dueTime:e.dueTime,effort:e.effort,moved:!!e.moved,category:e.category})):result

function parseRetryAfter(value){
 if(!value)return null
 const secs=Number(value)
 if(Number.isFinite(secs)&&secs>=0)return Math.ceil(secs*1000)
 const date=Date.parse(value)
 return Number.isFinite(date)?Math.max(0,date-Date.now()):null
}

function saveState(file,state){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=file+'.tmp'
 writeFileSync(tmp,JSON.stringify(state,null,2))
 renameSync(tmp,file)
}

function verify(result,test,tools,local=false){
 if(!checkNotice(result,test))return false
 const store=new CampusStore()
 if(test[3])store.add({category:'Academic',title:'Physics project',date:'2026-12-29',source:'Test',detail:''})
 const items=prepareNotice(store,result)
 const draft=stageNotice(store,{},items,now)
 if(!result.length)return !!draft.error&&(local||tools.at(-1)==='ignore_noise')
 if(!local&&(!tools.includes('identify_work')||tools.at(-1)!=='outline_work'||result.some(x=>!x.steps?.length||!x.reason)))return false
 if(test[1].some(d=>!d))return !!draft.error&&!acceptNotice(store,{},draft,now)
 if(!acceptNotice(store,{},draft,now))return false
 if(test[3]&&(!items[0]?.update||store.entries.filter(t=>t.category==='Academic').length!==1))return false
 const blocks=store.entries.filter(e=>store.plan.includes(e.id))
 return blocks.length>0&&!conflicts(blocks).length&&blocks.every(b=>{
  const task=store.entries.find(t=>t.id===b.studyFor)
  return task&&!b.shared&&b.date+b.end<=task.date+(task.dueTime||'20:00')
 })
}

const rowKey=r=>r.round+':'+r.case
function validRows(rows,model=gemini){
 return Array.isArray(rows)&&new Set(rows.map(rowKey)).size===rows.length&&rows.every(r=>
  Number.isInteger(r.case)&&r.case>=1&&r.case<=notices.length&&[1,2,3].includes(r.round)&&r.model===model)
}
const successfulTimes=rows=>rows.filter(r=>r.status==='pass'&&!r.retried&&r.responses>0).map(r=>r.ms)
const percentile=(times,p)=>times.slice().sort((a,b)=>a-b)[Math.ceil(times.length*p)-1]??null

// The old runner recorded tool names before checking arguments. A name alone
// doesn't prove that the call was valid. A missing row isn't a timed-out request.
export function auditBaseline(rows){
 if(!validRows(rows))throw Error('Invalid baseline or duplicate round/case')
 const byId=new Map(rows.map(r=>[rowKey(r),r]))
 const unfinished=[]
 for(let round=1;round<=3;round++)for(const [i,test] of notices.entries()){
  const id={round,case:i+1}
  const r=byId.get(rowKey(id))
  if(!r){unfinished.push({...id,cause:'missing row',answer:'unknown'});continue}
  if(r.status==='pass')continue
  let answer='no completed answer recorded'
  if(r.status==='fail'){
   answer=Array.isArray(r.actual)&&!checkNotice(r.actual,test)?'wrong task, date or effort':'failed verification, inspect tool or plan'
  }else if(r.status==='invalid reply')answer='invalid reply or tool validation failed'
  else if(r.status==='transport or malformed reply')answer='transport or malformed reply, unresolved'
  else if(!r.responses)answer='no parsed model reply'
  // A shared report can describe a prior failure without echoing raw errors
  // or arbitrary names from an old provider response.
  const cause=typeof r.status==='string'&&/^(?:HTTP [0-9]{3}|fail|timeout|cancelled|invalid JSON|transport|invalid arguments|invalid reply|transport or malformed reply)$/.test(r.status)?r.status:'unknown'
  const tools=Array.isArray(r.tools)?r.tools.filter(name=>['ignore_noise','identify_work','outline_work'].includes(name)):[]
  unfinished.push({...id,cause,responses:Number.isSafeInteger(r.responses)?r.responses:null,tools,ms:Number.isFinite(r.ms)?r.ms:null,answer})
 }
 const times=successfulTimes(rows)
 return {event:'baseline',planned,recorded:rows.length,passed:rows.filter(r=>r.status==='pass').length,
  zeroParsed:rows.filter(r=>r.responses===0).length,p50ms:percentile(times,.5),p95ms:percentile(times,.95),
  timeoutMs:noticeTimeout(times),unfinished}
}

function readBaseline(file){
 if(!existsSync(file))return null
 const text=readFileSync(file,'utf8')
 let rows
 try{const parsed=JSON.parse(text);rows=Array.isArray(parsed)?parsed:parsed.rows??[parsed]}
 catch{rows=text.trim().split(/\r?\n/).map(line=>JSON.parse(line)).filter(r=>r.round&&r.case&&r.status)}
 if(!validRows(rows)||!rows.length||rows.some(r=>r.label==='FIXTURE'))throw Error('Not a live baseline')
 return rows
}

function loadRecovery(file,model,suite){
 if(!file||!existsSync(file))return null
 const saved=JSON.parse(readFileSync(file,'utf8'))
 if(saved.format!=='recovery-v2'||saved.model!==model||saved.suite!==suite||saved.planned!==planned||
  !validRows(saved.rows,model)||saved.rows.some(r=>r.label!=='LIVE'||!Number.isSafeInteger(r.responses)||
    r.status==='pass'&&(!r.responses||r.fallback||!r.attempts?.length)))
  throw Error('Refusing to overwrite a baseline or incompatible checkpoint')
 return saved
}

export function summarize(rows,label,reason=null,attempted=rows.length,model=gemini){
 const passes=rows.filter(r=>r.status==='pass'&&!r.fallback)
 const firstTry=passes.filter(r=>!r.retried).length
 const fallbacks=rows.filter(r=>r.fallback)
 const answered=rows.filter(r=>r.responses>0)
 const times=passes.map(r=>r.ms)
 const completeCost=label==='LIVE'&&rows.length>0&&rows.every(r=>Number.isFinite(r.estimatedUSD))
 const failures=rows.filter(r=>r.status!=='pass'&&!r.fallback)
 return {label:answered.length?label:'NOT RUN',model,planned,attempted,answered:answered.length,
  firstTry,afterRetry:passes.length-firstTry,passed:passes.length,fallbacks:fallbacks.length,
  fallbackVerified:fallbacks.filter(r=>r.fallbackVerified).length,
  failed:failures.length,notRun:planned-rows.length,
  zeroParsed:rows.length-answered.length,responses:rows.reduce((n,r)=>n+r.responses,0),
  passRate:rows.length?passes.length/rows.length:null,
  allThree:notices.filter((_,i)=>passes.filter(r=>r.case===i+1).length===3).length,
  p50ms:percentile(times,.5),p95ms:percentile(times,.95),
  estimatedUSD:completeCost?usd(rows.reduce((n,r)=>n+r.estimatedUSD,0)):null,reason,
  gate:passes.length===planned?'pass':'blocked',failures}
}

// Only synthetic notices are sent. The frozen input and the new resumable
// output deliberately use different paths, even when EVAL_STATE_FILE is set.
export async function evaluate({request,emit=console.log,stateFile,delayMs,baselineFile,provider='gemini',key}={}){
 const isLive=!request,label=isLive?'LIVE':'FIXTURE'
 const {model,base,variable}=providers[provider]
 if(isLive){
  key??=process.env[variable]?.trim()
  if(key&&endpoint(key)&&endpoint(key)!==base)throw Error('Key does not match provider')
 }
 const send=request||(key&&modelRequest({base,key,model}))
 const suite=suiteId()
 const baseline=baselineFile??process.env.EVAL_BASELINE_FILE??process.env.EVAL_STATE_FILE??'release/model-eval-state.json'
 const file=isLive?(stateFile??process.env.EVAL_RECOVERY_FILE??'release/model-eval-'+provider+'-'+suite+'.json'):null
 if(file&&resolve(file)===resolve(baseline))throw Error('Baseline is read only')
 const previous=isLive&&provider==='gemini'?readBaseline(baseline):null
 const baselineAudit=previous?auditBaseline(previous):null
 if(baselineAudit)emit(baselineAudit)
 const samples=previous?successfulTimes(previous):[]
 if(!send){
  const missing=summarize([],label,variable+' missing',0,model)
  emit(missing)
  return missing
 }
 const delay=isLive?Math.max(5000,Number(delayMs??process.env.EVAL_DELAY_MS)||5500):0
 const maxWaits=Math.min(12,Math.max(1,Number(process.env.EVAL_MAX_429_WAITS)||12))
 const state=loadRecovery(file,model,suite)||{format:'recovery-v2',provider,suite,model,planned,delayMs:delay,startedAt:new Date().toISOString(),rows:[]}
 const done=new Set(state.rows.map(rowKey))
 if(done.size)emit({event:'resume',completed:done.size,planned})
 let lastAt=0,attempted=done.size,reason=null
 rounds:for(let round=1;round<=3;round++)for(const [i,test] of notices.entries()){
  const id={case:i+1,round}
  if(done.has(rowKey(id)))continue
  attempted++
  const tools=[],attempts=[],start=performance.now()
  let count=0,cost=0,paused=0,repairs=0,retries=0,rateWaits=0
  const pause=async ms=>{
   if(ms<=0)return
   const t=performance.now()
   await sleep(ms)
   paused+=performance.now()-t
  }
  const timeoutMs=noticeTimeout(samples.length>=5?samples:successfulTimes(state.rows))
  const options={timeoutMs}
  if(isLive){
   options.beforeAttempt=async()=>{
    await pause(delay-(Date.now()-lastAt))
    lastAt=Date.now()
   }
   options.rateLimit=async(error,n)=>{
    if(n>maxWaits)return false
    const retryAfterMs=parseRetryAfter(error.retryAfter)
    if(retryAfterMs>300000)return false
    const waitMs=Math.max(delay,retryAfterMs??Math.min(300000,65000+25000*(n-1)))
    emit({event:'rate_limit_wait',...id,model,waitMs,attempt:n,maxWaits,retryAfterMs})
    rateWaits++
    await pause(waitMs)
    return true
   }
  }
  const result=await planNotice(test[0],send,now,e=>{
   if(e.attempt)attempts.push(e.attempt)
   if(e.retry)retries++
   if(e.repair)repairs++
   if(e.tool)tools.push(e.tool)
   if('usage' in e){
    count++
    const {prompt_tokens:input,completion_tokens:output}=e.usage||{}
    if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0))cost+=(input*.25+output*1.5)/1e6
    else cost=NaN
   }
  },undefined,options)
  const {records,fallback,identified,error}=result
  const verified=verify(records,test,tools,fallback)
  const status=fallback?noticeError(error):verified?'pass':'fail'
  const ms=Math.max(0,Math.round(performance.now()-start-paused))
  const row={label,...id,model,status,tools,responses:count,ms,attempts,timeoutMs,
   retries,repairs,rateWaits,retried:!!(retries||repairs||rateWaits),fallback,
   estimatedUSD:count&&isLive&&provider==='gemini'&&Number.isFinite(cost)&&attempts.every(a=>a.status==='response')?usd(cost):null}
  if(fallback)Object.assign(row,{keptIdentified:identified,fallbackVerified:verified})
  if(status!=='pass'){
   row.input=test[0]
   row.expected=expectedOf(test)
   if(fallback)row.localResult=summarizeActual(records)
   else row.actual=summarizeActual(records)
  }
  if(['HTTP 401','HTTP 402','HTTP 403','HTTP 429'].includes(status)||!count&&status==='transport'){
   reason=status
   emit({event:'blocked',...id,status,attempts})
   break rounds
  }
  state.rows.push(row)
  state.updatedAt=new Date().toISOString()
  if(file)saveState(file,state)
  emit(row)
 }
 const summary={...summarize(state.rows,label,reason,attempted,model),provider,suite,
  resumed:done.size,attemptedThisRun:attempted-done.size}
 if(file){
  // Keep a shareable report separate from the private checkpoint. No source
  // text, raw replies, prompts, tool arguments or headers are copied to it.
  const {failures,...counts}=summary
  const cases=state.rows.map(({round,case:id,status,responses,ms,retries,repairs,rateWaits,fallback,keptIdentified,fallbackVerified})=>
   ({round,case:id,status,responses,ms,retries,repairs,rateWaits,fallback,keptIdentified,fallbackVerified}))
  const report=resolve(dirname(file),'model-eval-'+provider+'-summary.json')
  if(report===resolve(file)||report===resolve(baseline))throw Error('Output path conflict')
  saveState(report,{...counts,cases,baselineAudit})
 }
 emit(summary)
 return summary
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const emit=row=>console.log(JSON.stringify(row))
 try{
  if(process.argv[2]==='--smoke'){
try{process.loadEnvFile(new URL('../.env',import.meta.url))}catch(error){if(error.code!=='ENOENT')throw error}
const model=process.env.GEMINI_MODEL?.trim()||'gemini-3.1-flash-lite'
const key=process.env.GEMINI_API_KEY
if(!key)throw Error('Set GEMINI_API_KEY in the local environment.')
const request=modelRequest({base:google,key,model})
let passed=0,blocked=0,total=0
// Small, fixed set: explicit effort, missing date, multiple deadlines and instruction noise.
const smoke=process.argv.includes('--smoke')
const cases=smoke?[0,1,3,7]:notices.map((_,i)=>i)
for(const i of cases){
 const test=notices[i]
 const start=performance.now(),tools=[]
 let tokens=0,status='fail',responses=0
 try{
  const result=await analyzeNotice(test[0],request,now,e=>{
   if(e.tool)tools.push(e.tool)
   if('usage' in e){
    responses++
    // Google standard text list price per million tokens, excludes free tier.
    // Report provider token counts. Billing varies by account and model.
    tokens+=e.usage?.total_tokens||0
   }
  })
  const store=new CampusStore()
  if(test[3])store.add({category:'Academic',title:'Physics project',date:'2026-12-29',source:'Test',detail:''})
  const items=prepareNotice(store,result)
  const draft=stageNotice(store,{},items,now)
  const ok=test[1].length&&test[1].every(Boolean)?acceptNotice(store,{},draft,now):!!draft.error
  if(ok&&checkNotice(result,test)&&(!test[3]||items[0]?.update)&&
     (!result.length?tools.includes('ignore_noise'):tools.includes('identify_work')&&tools.includes('outline_work'))){
   passed++;status='pass'
  }
 }catch(e){
  status=e.cause?.code||(/^HTTP \d+$/.test(e.message)?e.message:e.name)
  if(!responses)blocked++
 }
 total+=tokens
 console.log(JSON.stringify({case:i+1,model,status,tools,responses,ms:Math.round(performance.now()-start),reportedTokens:tokens||null}))
 if(['HTTP 401','HTTP 403','HTTP 429','HTTP 402'].includes(status))break
}
console.log(JSON.stringify({passed,blocked,totalCases:cases.length,reportedTokens:total||null}))
if(passed!==cases.length)process.exitCode=1
  }else if(process.argv[2]==='--audit'){
   const rows=readBaseline(process.argv[3]??process.env.EVAL_BASELINE_FILE??process.env.EVAL_STATE_FILE??'release/model-eval-state.json')
   if(!rows)throw Error('Baseline file missing')
   emit(auditBaseline(rows))
  }else{
   const choice=new Map([[undefined,'gemini'],['--gemini','gemini'],['--groq','groq'],['--auto','auto']]).get(process.argv[2])
   if(!choice)throw Error('Unknown provider')
   process.chdir(fileURLToPath(new URL('../',import.meta.url)))
   const config=localProvider(choice)
   const summary=await evaluate({...config,emit})
   if(summary.gate!=='pass')process.exitCode=1
  }
 }catch(error){
  emit({label:'NOT RUN',reason:['Baseline file missing','Key does not match provider','Unknown provider','Output path conflict'].includes(error.message)?error.message:'Invalid, inaccessible or incompatible evaluation state'})
  process.exitCode=1
 }
}

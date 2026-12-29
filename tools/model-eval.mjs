import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {notices,now,checkNotice} from '../tests/notices.mjs'
import {planNotice,modelRequest,noticeError,noticeTimeout} from '../dist/judgment.js'
import {google} from '../dist/runtime/catalog.js'
import {CampusStore,conflicts} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

const model='gemini-3.1-flash-lite'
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
function validRows(rows){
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
  unfinished.push({...id,cause:r.status,responses:r.responses,tools:r.tools,ms:r.ms,answer})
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
 try{rows=JSON.parse(text).rows}
 catch{rows=text.trim().split(/\r?\n/).map(line=>JSON.parse(line)).filter(r=>r.round&&r.case&&r.status)}
 if(!validRows(rows)||!rows.length||rows.some(r=>r.label==='FIXTURE'))throw Error('Not a live baseline')
 return rows
}

function loadRecovery(file){
 if(!file||!existsSync(file))return null
 const saved=JSON.parse(readFileSync(file,'utf8'))
 if(saved.format!=='recovery-v1'||saved.model!==model||saved.planned!==planned||!validRows(saved.rows))
  throw Error('Refusing to overwrite a baseline or incompatible checkpoint')
 return saved
}

export function summarize(rows,label,reason=null,attempted=rows.length){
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
export async function evaluate({request,emit=console.log,stateFile,delayMs,baselineFile}={}){
 const isLive=!request,label=isLive?'LIVE':'FIXTURE'
 const key=process.env.GEMINI_API_KEY
 const send=request||(key&&modelRequest({base:google,key,model}))
 const baseline=baselineFile??process.env.EVAL_BASELINE_FILE??process.env.EVAL_STATE_FILE??'release/model-eval-state.json'
 const file=isLive?(stateFile??process.env.EVAL_RECOVERY_FILE??'release/model-eval-recovery.json'):null
 if(file&&resolve(file)===resolve(baseline))throw Error('Baseline is read only')
 const previous=isLive?readBaseline(baseline):null
 if(previous)emit(auditBaseline(previous))
 const samples=previous?successfulTimes(previous):[]
 const delay=isLive?Math.max(5000,Number(delayMs??process.env.EVAL_DELAY_MS)||5500):0
 const maxWaits=Math.min(12,Math.max(1,Number(process.env.EVAL_MAX_429_WAITS)||12))
 const state=loadRecovery(file)||{format:'recovery-v1',model,planned,delayMs:delay,startedAt:new Date().toISOString(),rows:[]}
 const done=new Set(state.rows.map(rowKey))
 if(done.size)emit({event:'resume',completed:done.size,planned})
 let lastAt=0,attempted=done.size,reason=send?null:'GEMINI_API_KEY missing'
 rounds:for(let round=1;round<=3&&send;round++)for(const [i,test] of notices.entries()){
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
   estimatedUSD:count&&isLive&&Number.isFinite(cost)&&attempts.every(a=>a.status==='response')?usd(cost):null}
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
 const summary=summarize(state.rows,label,reason,attempted)
 emit(summary)
 return summary
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const emit=row=>console.log(JSON.stringify(row))
 try{
  if(process.argv[2]==='--audit'){
   const rows=readBaseline(process.argv[3]??process.env.EVAL_BASELINE_FILE??process.env.EVAL_STATE_FILE??'release/model-eval-state.json')
   if(!rows)throw Error('Baseline file missing')
   emit(auditBaseline(rows))
  }else{
   const summary=await evaluate({emit})
   if(summary.gate!=='pass')process.exitCode=1
  }
 }catch(error){
  emit({label:'NOT RUN',reason:error.message==='Baseline file missing'?error.message:'Invalid, inaccessible or incompatible evaluation state'})
  process.exitCode=1
 }
}

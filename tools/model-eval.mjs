import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {notices,now,checkNotice} from '../tests/notices.mjs'
import {analyzeNotice} from '../dist/judgment.js'
import {google} from '../dist/runtime/catalog.js'
import {CampusStore,conflicts} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

const model='gemini-3.1-flash-lite'
const planned=3*notices.length
const usd=value=>Number.isFinite(value)?Number(value.toFixed(7)):null
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const failure=e=>/^HTTP \d{3}$/.test(e?.message)?e.message:
 e?.name==='TimeoutError'?'timeout':e?.name==='TypeError'?'transport or malformed reply':'invalid reply'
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

function loadState(file){
 if(!file||!existsSync(file))return null
 try{
  const parsed=JSON.parse(readFileSync(file,'utf8'))
  if(parsed?.model===model&&parsed?.planned===planned&&Array.isArray(parsed.rows))return parsed
 }catch{}
 return null
}

function createPacedLiveRequest({base,key,model,delayMs,max429Waits,emit,getContext,onPause}){
 let lastAt=0
 return async(messages,tools)=>{
  let waits=0
  while(true){
   const waitForPace=delayMs-(Date.now()-lastAt)
   if(lastAt&&waitForPace>0){onPause?.(waitForPace);await sleep(waitForPace)}
   lastAt=Date.now()
   const response=await fetch(base.replace(/\/$/,'')+'/chat/completions',{method:'POST',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(45000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({model,messages,tools,tool_choice:'required',max_tokens:1400,stream:false})})
   if(response.status===429){
    waits++
    const retryAfterMs=parseRetryAfter(response.headers.get('retry-after'))
    const waitMs=Math.max(delayMs,retryAfterMs??Math.min(300000,65000+25000*(waits-1)))
    emit({event:'rate_limit_wait',...getContext(),model,waitMs,attempt:waits,maxWaits:max429Waits,retryAfterMs})
    if(waits>max429Waits)throw Error('HTTP 429')
    onPause?.(waitMs)
    await sleep(waitMs)
    continue
   }
   if(!response.ok)throw Error('HTTP '+response.status)
   return response.json()
  }
 }
}

function verify(result,test,tools){
 if(!checkNotice(result,test))return false
 const store=new CampusStore()
 if(test[3])store.add({category:'Academic',title:'Physics project',date:'2026-12-29',source:'Test',detail:''})
 const items=prepareNotice(store,result)
 const draft=stageNotice(store,{},items,now)
 if(!result.length)return !!draft.error&&tools.at(-1)==='ignore_noise'
 if(!tools.includes('identify_work')||tools.at(-1)!=='outline_work'||result.some(x=>!x.steps?.length||!x.reason))return false
 if(test[1].some(d=>!d))return !!draft.error&&!acceptNotice(store,{},draft,now)
 if(!acceptNotice(store,{},draft,now))return false
 if(test[3]&&(!items[0]?.update||store.entries.filter(t=>t.category==='Academic').length!==1))return false
 const blocks=store.entries.filter(e=>store.plan.includes(e.id))
 return blocks.length>0&&!conflicts(blocks).length&&blocks.every(b=>{
  const task=store.entries.find(t=>t.id===b.studyFor)
  return task&&!b.shared&&b.date+b.end<=task.date+(task.dueTime||'20:00')
 })
}

// These are hardcoded synthetic inputs. Never substitute browser storage or user notices.
export async function evaluate({request,emit=console.log,stateFile,delayMs}={}){
 const key=process.env.GEMINI_API_KEY
 const label=request?'FIXTURE':'LIVE'
 const isLive=!request
 const effectiveDelay=isLive?Math.max(5000,Number(delayMs??process.env.EVAL_DELAY_MS)||5500):0
 const max429Waits=Math.max(1,Number(process.env.EVAL_MAX_429_WAITS)||12)
 const file=isLive?(stateFile??process.env.EVAL_STATE_FILE??'release/model-eval-state.json'):null
 let active={case:0,round:0},pausedMs=0
 const send=request||(key&&createPacedLiveRequest({base:google,key,model,delayMs:effectiveDelay,max429Waits,emit,getContext:()=>active,onPause:ms=>{pausedMs+=ms}}))
 const saved=loadState(file)
 const state=saved||{model,planned,delayMs:effectiveDelay,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),rows:[]}
 const doneKey=r=>r.round+':'+r.case
 const completed=new Map(state.rows.map(r=>[doneKey(r),r]))
 let reason=send?null:'GEMINI_API_KEY missing'
 if(isLive&&saved?.rows.length)emit({event:'resume',file,completed:saved.rows.length,planned})
 rounds:for(let round=1;round<=3&&send;round++)for(const [i,test] of notices.entries()){
  const id=round+':'+(i+1)
  if(completed.has(id))continue
  active={case:i+1,round}
  pausedMs=0
  const start=performance.now(),tools=[]
  let cost=0,status='fail',count=0,actual=null
  try{
   const result=await analyzeNotice(test[0],send,now,event=>{
    if(event.tool)tools.push(event.tool)
    if('usage' in event){
     count++
     const {prompt_tokens:input,completion_tokens:output}=event.usage||{}
     // Standard rates per million text tokens. Missing usage is unknown.
     if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0))cost+=(input*.25+output*1.5)/1e6
     else cost=NaN
    }
   },isLive?new AbortController().signal:undefined)
   actual=summarizeActual(result)
   if(verify(result,test,tools))status='pass'
  }catch(error){
   status=failure(error)
   actual={error:status,tools}
  }
  const ms=Math.max(0,Math.round(performance.now()-start-pausedMs))
  const row={label:count?label:'NOT RUN',case:i+1,round,model,status,tools,responses:count,ms,
   estimatedUSD:count&&label==='LIVE'&&Number.isFinite(cost)?usd(cost):null}
  if(status!=='pass'){
   row.input=test[0]
   row.expected=expectedOf(test)
   row.actual=actual
  }
  emit(row)
  if(['HTTP 401','HTTP 402','HTTP 403','HTTP 429'].includes(status)||!count&&status==='transport or malformed reply'){
   reason=status
   break rounds
  }
  state.rows.push(row)
  completed.set(id,row)
  state.updatedAt=new Date().toISOString()
  if(file)saveState(file,state)
 }
 const rows=state.rows
 let passed=0,attempted=rows.length,answered=0,responses=0,total=0,complete=true
 const times=[],scores=notices.map(()=>({runs:0,passed:0})),failures=[]
 for(const row of rows){
  if(row.responses){answered++;times.push(row.ms);responses+=row.responses;scores[row.case-1].runs++}
  if(row.status==='pass'){passed++;scores[row.case-1].passed++}
  else failures.push({round:row.round,case:row.case,status:row.status,tools:row.tools,input:row.input,expected:row.expected,actual:row.actual})
  if(!row.responses||row.status!=='pass'&&row.status!=='fail')complete=false
  if(label==='LIVE'){
   if(typeof row.estimatedUSD==='number'&&Number.isFinite(row.estimatedUSD))total+=row.estimatedUSD
   else complete=false
  }
 }
 if(reason&&!answered)attempted=Math.max(attempted,1)
 times.sort((a,b)=>a-b)
 const percentile=p=>times[Math.ceil(times.length*p)-1]??null
 const summary={label:answered?label:'NOT RUN',model,planned,attempted,answered,passed,failed:failures.length,notRun:planned-answered,responses,
  passRate:answered?passed/answered:null,allThree:scores.filter(s=>s.passed===3).length,
  p50ms:percentile(.5),p95ms:percentile(.95),estimatedUSD:complete&&answered&&label==='LIVE'?usd(total):null,reason,
  gate:passed===planned?'pass':'blocked',failures}
 emit(summary)
 return summary
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const summary=await evaluate({emit:row=>console.log(JSON.stringify(row))})
 if(summary.gate!=='pass')process.exitCode=1
}

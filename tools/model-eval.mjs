import {pathToFileURL} from 'node:url'
import {notices,now,checkNotice} from '../tests/notices.mjs'
import {analyzeNotice,modelRequest} from '../dist/judgment.js'
import {google} from '../dist/runtime/catalog.js'
import {CampusStore,conflicts} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

const model='gemini-3.1-flash-lite'
const planned=3*notices.length
const usd=value=>Number.isFinite(value)?Number(value.toFixed(7)):null
const failure=e=>/^HTTP \d{3}$/.test(e?.message)?e.message:
 e?.name==='TimeoutError'?'timeout':e?.name==='TypeError'?'transport or malformed reply':'invalid reply'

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
export async function evaluate({request,emit=console.log}={}){
 const key=process.env.GEMINI_API_KEY
 const label=request?'FIXTURE':'LIVE'
 const send=request||(key&&modelRequest({base:google,key,model}))
 let passed=0,attempted=0,answered=0,responses=0,total=0,complete=true,reason=send?null:'GEMINI_API_KEY missing'
 const times=[],scores=notices.map(()=>({runs:0,passed:0}))
 rounds:for(let round=1;round<=3&&send;round++)for(const [i,test] of notices.entries()){
  const start=performance.now(),tools=[]
  let cost=0,status='fail',count=0
  attempted++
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
   })
   if(verify(result,test,tools)){passed++;scores[i].passed++;status='pass'}
  }catch(error){status=failure(error)}
  const ms=Math.round(performance.now()-start)
  if(count){answered++;times.push(ms);responses+=count;scores[i].runs++}
  if(!count||!Number.isFinite(cost)||status!=='pass'&&status!=='fail')complete=false
  total+=cost
  emit({label:count?label:'NOT RUN',case:i+1,round,model,status,tools,responses:count,ms,
   estimatedUSD:count&&label==='LIVE'?usd(cost):null})
  if(['HTTP 401','HTTP 402','HTTP 403','HTTP 429'].includes(status)||!count&&status==='transport or malformed reply'){
   reason=status
   break rounds
  }
 }
 times.sort((a,b)=>a-b)
 const percentile=p=>times[Math.ceil(times.length*p)-1]??null
 const summary={label:answered?label:'NOT RUN',model,planned,attempted,answered,passed,notRun:planned-answered,responses,
  passRate:answered?passed/answered:null,allThree:scores.filter(s=>s.passed===3).length,
  p50ms:percentile(.5),p95ms:percentile(.95),estimatedUSD:complete&&answered&&label==='LIVE'?usd(total):null,reason,
  gate:passed===planned?'pass':'blocked'}
 emit(summary)
 return summary
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const summary=await evaluate({emit:row=>console.log(JSON.stringify(row))})
 if(summary.gate!=='pass')process.exitCode=1
}

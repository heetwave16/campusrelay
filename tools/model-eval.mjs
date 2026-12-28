import {notices,now,checkNotice} from '../tests/notices.mjs'
import {analyzeNotice,modelRequest} from '../dist/judgment.js'
import {google} from '../dist/runtime/catalog.js'
import {CampusStore} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

const model='gemini-3.1-flash-lite'
const key=process.env.GEMINI_API_KEY
if(!key)throw Error('Set GEMINI_API_KEY in the local environment.')
const request=modelRequest({base:google,key,model})
let passed=0,blocked=0,total=0,attempted=0
for(const [i,test] of notices.entries()){
 attempted++
 const start=performance.now(),tools=[]
 let cost=0,status='fail',responses=0
 try{
  const result=await analyzeNotice(test[0],request,now,e=>{
   if(e.tool)tools.push(e.tool)
   if('usage' in e){
    responses++
    // Standard text list price per million tokens, excludes free tier.
    cost+=(e.usage?.prompt_tokens*0.25+e.usage?.completion_tokens*1.50)/1e6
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
 total+=cost
 console.log(JSON.stringify({case:i+1,model,status,tools,responses,ms:Math.round(performance.now()-start),estimatedUSD:responses&&Number.isFinite(cost)?+cost.toFixed(7):null}))
 if(['HTTP 401','HTTP 403','HTTP 429','HTTP 402'].includes(status))break
}
console.log(JSON.stringify({passed,blocked,attempted,totalCases:notices.length,estimatedUSD:blocked===attempted?null:total}))
if(passed!==notices.length)process.exitCode=1

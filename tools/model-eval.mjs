import {notices,now,checkNotice} from '../tests/notices.mjs'
import {analyzeNotice,modelRequest} from '../dist/judgment.js'
import {google} from '../dist/runtime/catalog.js'
import {CampusStore} from '../dist/core.js'
import {prepareNotice,stageNotice,acceptNotice} from '../dist/notice.js'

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

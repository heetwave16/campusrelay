// npm run verify:live [-- --sources --notices]. Only synthetic agent input.
// Run account reads after all model calls, without importing or logging records.
import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {localProvider,evaluate} from './model-eval.mjs'
import {google} from '../dist/runtime/catalog.js'
import {connectorRequirements,sync} from '../dist/providers.js'

const args=new Set(process.argv.slice(2))
const check=args.has('--check')
const root=new URL('../',import.meta.url)
const read=path=>readFileSync(new URL(path,root),'utf8')
const report=(label,test,info={})=>{
 console.log(JSON.stringify({label,test,...info}))
 if(info.pass===false||(!check&&label==='NOT RUN'))process.exitCode=1
}
const routes=[
 ['academic_agent','search_campus','Which CS 301 assignment is due? Give its exact title and ISO date.',(s,r)=>r.records.some(x=>/Lab 3/.test(x.title)&&s.includes(x.date)&&/Lab 3/i.test(s))],
 ['schedule_agent','read_plan','Which two shared classes overlap? Give the exact overlap in 24-hour time.',(s,r)=>r.conflicts.length&&/critique/i.test(s)&&/checkoff/i.test(s)&&/11:00/.test(s)&&/11:30/.test(s)],
 ['opportunity_agent','search_campus','Which upcoming Python event is in my shared inbox? Include the club name. No external search.',(s,r)=>r.records.some(x=>x.title.includes('Sprint'))&&/Python Sprint/i.test(s)&&/Computing Club/i.test(s)],
 ['resource_agent','search_campus','Find my shared CS 301 lecture notes and include their exact URL.',(s,r)=>r.records.some(x=>x.url&&s.includes(x.url)&&/pdos\.csail\.mit\.edu/.test(x.url))],
 ['directory_search','search_board','Python | good first issue',(s,r)=>r.records.some(x=>s.includes(x.url))]
]
const transport=globalThis.fetch
async function turn([specialist,action,prompt,match],config){
 const board=specialist==='directory_search',dir=board?'docs':'dist'
 const base='https://'+dir+'.invalid/'
 const manifest=JSON.parse(read(dir+'/agent-manifest.json')),entry=manifest.networks[0]
 const {Engine}=await import('../'+dir+'/runtime/engine.js')
 const {registerActions}=await import('../'+dir+'/site-actions.js')
 const engine=new Engine({originUrl:base,routerOverride:config.endpoint,modelOverride:config.model,byokKey:config.key})
 const started=Date.now(),calls=[],statuses=[]
 let blocked=false,attempts=0,ready=false
 const refuse=()=>{blocked=true;throw Error('Outside read-only check')}
 globalThis.fetch=async(input,init={})=>{
  const url=new URL(input)
  if(url.href===new URL(entry.hocon,base).href)return new Response(read(dir+'/'+entry.hocon))
  if(url.href===base+'links.json')return new Response(read(dir+'/links.json'))
  if(!config.key||!ready)return refuse()
  if(board&&url.origin==='https://api.github.com'&&url.pathname==='/search/issues'&&(init.method||'GET')==='GET'&&!new Headers(init.headers).has('authorization'))
   return transport(url,{...init,redirect:'error'})
  if(url.href!==config.endpoint+'/chat/completions'||init.method!=='POST'||!init.body||
   init.body.includes(config.key)||/Advising Room 12|Academic Standing|graduation audit/i.test(init.body)||attempts>=10)return refuse()
  attempts++
  const res=await transport(url,{...init,redirect:'error'})
  statuses.push(res.status)
  return res
 }
 let answer=''
 try{
  // Use the shipped compiler, prompts, runner and actions. Node imports the
  // action modules from disk instead of importing a browser HTTP module.
  const compiled=await engine._compile(base,manifest,entry,{isTop:true})
  const network=compiled.network,front=network.findFrontMan()
  engine.top={...compiled,manifest,base}
  engine.onConsent=async()=>'decline'
  const scope={base,network:network.name}
  registerActions({register:d=>engine.actions.register(scope,d)})
  const parent=network.getAgentSpec(front),child=network.getAgentSpec(specialist)
  if(!parent.instructions?.trim()||!child.instructions?.trim()||!parent.tools.includes(specialist)||
     !child.tools.includes('website_'+action)||!engine.actions.catalog(scope).some(a=>a.name===action&&a.effect==='read'))
   throw Error('Route unavailable')
  ready=true
  if(!config.key){
   report('FIXTURE',front+' → '+specialist,{compiled:true,action})
   return
  }
  const execute=engine.actions.execute.bind(engine.actions)
  engine.actions.execute=async(plan,...rest)=>{
   if(plan.some(({entry})=>entry.effect!=='read'||!['read_plan','search_campus','search_board'].includes(entry.name)))return refuse()
   const receipts=await execute(plan,...rest)
   receipts?.forEach((r,i)=>{
    if(plan[i].entry.name===action&&r.status==='succeeded'&&r.result?.ok===true)calls.push(r.result)
   })
   return receipts
  }
  answer=(await engine.runTurn(prompt)).text||''
 }catch{
  // Provider exceptions and prompts may contain sensitive text. Only emit codes.
 }finally{globalThis.fetch=transport}
 if(!ready){report('FIXTURE',specialist,{compiled:false,pass:false});return}
 const events=engine.trace.events.filter(e=>e.phase==='end'&&e.status==='ok')
 const verified=name=>events.some(e=>e.kind==='agent'&&e.agent===name&&events.some(m=>m.kind==='model_call'&&m.parent===e.id&&m.verifiedReal===true))
 const tool=events.some(e=>e.kind==='agent'&&e.agent===specialist&&events.some(t=>t.kind==='tool'&&t.parent===e.id&&t.tool==='website_'+action))
 const coordinator=verified(entry.front_man),inference=verified(specialist)
 const grounded=calls.some(r=>match(answer,r))
 report(attempts?'LIVE':'NOT RUN',specialist,{model:config.model,pass:coordinator&&inference&&tool&&grounded&&!blocked,coordinator,inference,tool,grounded,blocked,attempts,statuses,ms:Date.now()-started})
}

async function sources(){
 const local=existsSync(new URL('.env',root))?parseEnv(read('.env')):{}
 for(const [kind,keys] of Object.entries(connectorRequirements)){
  const env=Object.fromEntries([...keys,'USER_TIMEZONE'].map(k=>[k,process.env[k]?.trim()||local[k]?.trim()]))
  const missing=keys.filter(k=>!env[k])
  if(missing.length){report('NOT RUN',kind,{missing});continue}
  const started=Date.now(),statuses=[]
  let attempted=false
  try{
   const result=await sync(kind,env,async(url,init)=>{
    attempted=true
    const res=await transport(url,init)
    statuses.push(res.status)
    return res
   })
   report(attempted?'LIVE':'NOT RUN',kind,{pass:attempted&&Array.isArray(result.out),accepted:result.out.length,skipped:result.skipped,ms:Date.now()-started})
  }catch{report(attempted?'LIVE':'NOT RUN',kind,{pass:false,status:statuses.at(-1),ms:Date.now()-started})}
 }
}

try{
 const memory=new Map()
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}})
 const {loadDemoScenario}=await import('../dist/board.js')
 if(loadDemoScenario()!==7)throw Error('Synthetic workspace unavailable')
 const config=check?{}:localProvider('auto')
 const gemini=config.provider==='gemini'
 config.endpoint=gemini?google:'https://api.groq.com/openai/v1'
 config.model=gemini?'gemini-3.1-flash-lite':'llama-3.3-70b-versatile'
 if(!config.key)report('NOT RUN','Agent inference',{reason:check?'Offline check':'Missing GEMINI_API_KEY or GROQ_API_KEY'})
 for(const route of routes)await turn(route,config)
 if(!check&&args.has('--notices')){
  if(!config.key)report('NOT RUN','54 notices')
  else{
   let completed=0
   const run=await evaluate({...config,stateFile:'release/fresh-'+config.provider+'-'+Date.now()+'.json',emit:row=>{
    if(row.event==='rate_limit_wait')report('LIVE','Quota wait',{ms:row.waitMs})
    else if(row.case&&row.round&&!row.event&&++completed%6===0)report('LIVE','Notice progress',{completed})
   }})
   const {failures,reason,...counts}=run
   report(run.label,'54 notices',{...counts,pass:run.gate==='pass'})
  }
 }
 if(!check&&args.has('--sources'))await sources()
}catch{report('NOT RUN','Verification interrupted',{pass:false,reason:'Check Node 22+, provider selection, build and local file access.'})}

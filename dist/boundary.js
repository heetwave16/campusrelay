import {languages,publicTags,store,visible,day} from './board.js'
import {findStudySlots,shift,scrub} from './core.js'

export function validTopic(text){
 return languages.some(lang=>['good first issue','help wanted'].some(label=>text===lang+' | '+label))
}

export function checkRequest(request,key,router,peer){
 const url=new URL(request.url)
 const isPeer=url.origin===peer
 if(isPeer && (request.method!=='GET'||url.search||request.headers.has('authorization')))
   throw Error('Only anonymous metadata reads may contact the board')
 if(!key||key==='demo')return 'no-key'
 if(router==='https://generativelanguage.googleapis.com/v1beta/openai'&&!isPeer&&request.method==='GET'&&
   url.href==='https://generativelanguage.googleapis.com/v1beta/models'&&request.headers.get('x-goog-api-key')===key)return 'router'
 if(router && request.method==='GET' && url.href===router.replace(/\/$/,'')+'/models' && !isPeer &&
   (request.headers.get('authorization')==='Bearer '+key||request.headers.get('x-api-key')===key))return 'router'
 const headers=[...request.headers].filter(([name])=>name!=='authorization')
 if([request.url,JSON.stringify(headers),request.bodyText||''].some(s=>s.includes(key)||s.includes(encodeURIComponent(key))))
   throw Error('Credential outside router authorization')
 const auth=request.headers.get('authorization')||''
 if(auth.includes(key)){
   if(isPeer||!router||url.href!==router.replace(/\/$/,'')+'/chat/completions'||auth!=='Bearer '+key)
     throw Error('Unexpected credential destination')
   return 'router'
 }
 return isPeer?'peer':'other'
}

function ask(origin,text,tags){
 const dialog=document.createElement('dialog')
 const summary=document.createElement('p')
 summary.textContent='Contact '+origin+'? Request: '+text+'. Context: '+JSON.stringify(tags)+'. The board can search public GitHub issues.'
 dialog.append(summary)
 for(const [label,value] of [['Decline','decline'],['Allow once','allow']]){
   const button=document.createElement('button')
   button.textContent=label
   button.onclick=()=>dialog.close(value)
   dialog.append(button)
 }
 document.body.append(dialog)
 return new Promise(resolve=>{
   dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='allow'?'allow':'decline')}
   dialog.showModal()
 })
}

function matchLocally(text){
 const links=[...new Set(String(text).match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*/g)||[])]
 const now=new Date()
 const gaps=findStudySlots(visible(),store.plan,day,45,shift(day,7),7,Math.ceil((now.getHours()*60+now.getMinutes())/15)*15)
 const panel=document.getElementById('local-matches')
 panel.replaceChildren()
 for(const [i,url] of links.slice(0,3).entries()){
   const row=document.createElement('p'),slot=gaps[i]
   row.textContent='Private planning suggestion · '+url.slice(19)+' · '+(slot?slot.date+' '+slot.start+'–'+slot.end:'No free 45-minute gap found')
   panel.append(row)
 }
}

const resolving=new WeakSet()
export function protect(engine,ref,prompt=ask,showMatches=matchLocally){
 const peer=ref?new URL(ref):null
 const receipts=[]
 if(engine.runTurn){
  const run=engine.runTurn.bind(engine)
  engine.runTurn=(text,...args)=>{
   const key=engine.byokKey
   if(key&&key!=='demo'&&String(text).includes(key))throw Error('Remove credentials from chat.')
   return run(text,...args)
  }
 }
 const original=engine.requestConsent.bind(engine)
 engine.requestConsent=(info,composition)=>{
   if(info.kind!=='network')return original(info,composition)
   return engine.askVisitor(async()=>{
     if(!peer||info.peerOrigin!==peer.host||!validTopic(info.requestText))return 'decline'
     const tags=info.direct?{}:Object.fromEntries(['interest_tags','skill_tags'].map(k=>[k,publicTags(engine.slyData[k]||[])]))
     const decision=await prompt(peer.origin,info.requestText,tags)
     if(decision!=='allow')return 'decline'
     receipts.push({text:info.requestText,tags})
     return 'allow'
   },composition)
 }
 const resolve=engine.resolveRemote.bind(engine)
 engine.resolveRemote=async(url,...rest)=>{
   if(!peer||url!==ref||!receipts.length)throw Error('Peer consent required')
   const ticket=receipts.shift()
   if(resolving.has(engine))throw Error('Board already loading')
   resolving.add(engine)
   let session
   try{session=await resolve(url,...rest)}finally{resolving.delete(engine)}
   let used=false
   return {invoke:async(request,options)=>{
     if(used||request.user_message.text!==ticket.text)throw Error('Consent does not cover this request')
     used=true
     const response=await session.invoke({user_message:{type:request.user_message.type,text:ticket.text},sly_data:ticket.tags,chat_filter:{chat_filter_type:'MINIMAL'}},options)
     if(typeof response?.result?.text!=='string'||response.result.text.length>16000)throw Error('Invalid board reply')
     response.result.text=scrub(response.result.text)
     showMatches(response.result.text)
     return response
   }}
 }
 const execute=engine.actions.execute.bind(engine.actions)
 engine.actions.execute=(plan,...rest)=>{
   if(engine.byokKey&&engine.byokKey!=='demo'&&plan.some(p=>JSON.stringify(p.args).includes(engine.byokKey)))throw Error('Credential in action arguments')
   const action=plan[0]?.entry?.name
   for(const step of plan)globalThis.__campusUi?.spotlight?.(step.entry?.name,step.args?.id||step.args?.deadlineId)
   const span=action&&engine.trace?.start('workspace_action',{action})
   const result=execute(plan,...rest)
   if(!span)return result
   return result.then(rows=>{
     engine.trace.end(span,{status:!rows?'declined':rows.some(r=>r.result?.ok===false)?'failed':'ok'})
     return rows
   },error=>{engine.trace.end(span,{status:'failed'});throw error})
 }
}

export function monitor(engine,ref){
 const origin=ref?new URL(ref).origin:''
 const metadata=ref?['agent-manifest.json','opportunity_board.network.json','links.json'].map(path=>new URL(path,ref).pathname):[]
 const native=globalThis.fetch.bind(globalThis)
 const output=document.createElement('p')
 document.querySelector('#ns-boundary-kv')?.after(output)
 let router=0,peer=0,blocked=0
 const refresh=()=>{output.textContent='Observed fetches · '+router+' router authorizations · '+peer+' peer reads with key present · '+blocked+' blocked'+(peer?' · 0 key bytes in permitted peer reads':' · peer key check pending')}
 refresh()
 globalThis.fetch=async(input,init)=>{
   const req=new Request(input,init)
   try{
     const destination=new URL(req.url)
     if(destination.origin===origin && (!resolving.has(engine)||!metadata.includes(destination.pathname)))throw Error('Peer metadata requires active consent')
     if(engine.byokKey&&req.body)req.bodyText=await req.clone().text()
     const result=checkRequest(req,engine.byokKey,engine.top?.llm?.baseUrl,origin)
     if(result==='router')router++
     if(result==='peer')peer++
   }catch(error){blocked++;refresh();throw error}
   refresh()
   return native(req,req.headers.has('authorization')||new URL(req.url).origin===origin?{redirect:'error'}:{})
 }
}

// Run the peer's read-only tool directly. No inference or agent execution is claimed.
// Only pass validated fields to the planner, never the peer's entire object.
export function validatedBoardRecords(result,language,label){
 const validDate=value=>typeof value==='string'&&value.length<=32&&Number.isFinite(Date.parse(value))
 if(result?.ok!==true||!validTopic(language+' | '+label)||result.language!==language||result.label!==label||
    !validDate(result.checkedAt)||typeof result.partial!=='boolean'||!Array.isArray(result.records)||result.records.length>12)
  throw Error('Invalid board reply')
 const seen=new Set()
 return result.records.map(record=>{
  const {title,repository,number,url,updatedAt}=record||{}
  if(typeof title!=='string'||!scrub(title).trim()||title.length>240||typeof repository!=='string'||
     !/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(repository)||repository.split('/').some(x=>x==='.'||x==='..')||
     !Number.isSafeInteger(number)||number<1||url!=='https://github.com/'+repository+'/issues/'+number||
     record.label!==label||!validDate(updatedAt)||seen.has(url))throw Error('Invalid board record')
  seen.add(url)
  return {title:scrub(title).trim(),repository,number,url,updatedAt,label}
 })
}

export function mountBoard(engine,ref){
 if(!ref)return
 const peer=new URL(ref)
 const button=document.getElementById('lookup-board')
 const select=document.getElementById('board-language')
 const output=document.getElementById('board-output')
 for(const lang of languages)select.add(new Option(lang,lang))
 button.hidden=false
 button.onclick=async()=>{
   const language=select.value,label='good first issue',requestText=language+' | '+label
   button.disabled=true
   output.textContent=''
   document.dispatchEvent(new CustomEvent('relay-issues',{detail:[]}))
   matchLocally('')
   try{
     const decision=await engine.requestConsent({kind:'network',peerOrigin:peer.host,requestText,direct:true})
     engine.trace.note('consent',{peerOrigin:peer.host,purpose:requestText,decision:decision==='allow'?'allowed':'declined'})
     if(decision!=='allow'){output.textContent='Declined. No board request sent.';return}
     output.textContent='Resolving opportunity board…'
     await engine.resolveRemote(ref,[],null,engine.top.manifest)
     const action=ref+'#search_board'
     const entry=engine.actions.entries.get(action)
     if(entry?.effect!=='read'||entry.availability!=='bridge'||entry.slyData.reads.length)throw Error('Unexpected board policy')
     const plan=engine.actions.prepare({kind:'action',action,arguments:{language,label}})
     const [receipt]=await engine.actions.execute(plan,async()=>true,crypto.randomUUID())
     engine.trace.note('sly_data_filter',{peerOrigin:peer.host,allowedKeys:[],withheldKeys:Object.keys(engine.slyData)})
     if(receipt.result?.ok===false&&typeof receipt.result.error==='string'&&receipt.result.error.startsWith('GitHub limited')){
      engine.trace.note('action_receipt',{origin:peer.host,action:'search_board',effect:'read',status:'failed'})
      output.textContent='Public search rate limit reached. Wait a minute and try again. Your plan is unchanged.'
      return
     }
     const records=validatedBoardRecords(receipt.result,language,label).slice(0,3)
     engine.trace.note('action_receipt',{origin:peer.host,action:'search_board',effect:'read',status:'succeeded'})
     output.textContent=records.length?'Public issues · verify availability on GitHub':'No open issues returned.'
     for(const record of records){
       const a=document.createElement('a')
       a.href=record.url;a.textContent=record.title;a.target='_blank';a.rel='noopener noreferrer'
       output.append(document.createElement('br'),a)
     }
     document.dispatchEvent(new CustomEvent('relay-issues',{detail:records}))
     matchLocally(records.map(r=>r.url).join(' '))
   }catch{
     engine.trace.note('action_receipt',{origin:peer.host,action:'search_board',effect:'read',status:'failed'})
     output.textContent='Board unavailable. Your plan is unchanged. Check the peer address, browser permissions and GitHub rate limit.'}
   finally{button.disabled=false}
 }
}

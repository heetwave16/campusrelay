// Invoke only the public find_calls read on Deadline Desk's own origin.
// No model, imported peer code, chat history, calendar, or workspace profile.
import {ActionBridgeClient} from './runtime/action-transport.js'
import {iso,shift,scrub} from './core.js'
import {devpostLink} from './adaptive.js'

const origin='https://deadline-desk-agent.pages.dev'
const filters=Object.freeze({category:'hackathon',language:'English'})
const validDay=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const invalid=()=>{throw Error('Invalid public board data')}

export function contestMatches(data,now=new Date()){
 if(data?.ok!==true||data.filters?.category!==filters.category||data.filters?.language!==filters.language||
   !Array.isArray(data.calls)||data.calls.length>100||data.count!==data.calls.length)invalid()
 const matches=[],seen=new Set(),today=iso(now)
 for(const c of data.calls){
  if(c?.category!==filters.category||c.language!==filters.language||typeof c.open!=='boolean'||typeof c.fee!=='string'||
   typeof c.title!=='string'||!c.title.trim()||c.title.length>180||scrub(c.title)!==c.title||/[<>\u0000-\u001f]/.test(c.title)||
   typeof c.url!=='string'||c.url.length>512||!validDay(c.checked)||c.checked>shift(today,1)||
   c.stale!==undefined&&typeof c.stale!=='boolean'||typeof c.deadline!=='string'||
   !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(c.deadline)||
   !validDay(c.deadline.slice(0,10))||!Number.isFinite(Date.parse(c.deadline)))invalid()
  const deadline=new Date(c.deadline)
  if(!c.open||c.fee!=='free'||!devpostLink(c.url)||seen.has(c.url)||deadline<=now)continue
  // Never promise availability on the closing day. Limit even repaired
  // sessions to the earlier of the prior local day and this week's horizon.
  const until=[shift(iso(deadline),-1),shift(today,6)].sort()[0]
  if(until<today)continue
  seen.add(c.url)
  matches.push({title:c.title.trim(),url:c.url,until,deadline:deadline.toISOString(),checked:c.checked,
   stale:!!c.stale||c.checked<shift(today,-7)})
 }
 return matches.sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,3)
}

export async function findContests(manifest,allow,trace){
 if(manifest?.peer_policy?.mode!=='closed'||!Array.isArray(manifest.allowed_peers)||!manifest.allowed_peers.includes(origin)||
   manifest.peer_policy.deny_origins?.includes(origin))invalid()
 const peerOrigin=new URL(origin).host
 const accepted=await allow('Ask Deadline Desk ('+peerOrigin+') for English-language hackathons? It receives only those two filters and normal connection information. Your schedule and interests stay here. Nothing will be saved.')
 trace.note('consent',{peerOrigin,purpose:'English-language hackathons',decision:accepted===true?'allowed':'declined'})
 if(accepted!==true)return null
 const signal=AbortSignal.timeout(18000)
 let client,success=false
 try{
  const response=await fetch(origin+'/agent-manifest.json',{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'})
  if(response.status===429)throw Error('HTTP 429')
  if(!response.ok||Number(response.headers.get('content-length'))>64000)invalid()
  const text=await response.text()
  if(text.length>64000)invalid()
  const peer=JSON.parse(text)
  if(!Array.isArray(peer.networks)||!peer.networks.some(n=>n?.name==='deadline_desk'&&n.front_man==='deadline_desk_assistant'&&n.hocon==='./deadline_desk.network.json')||
    peer.actions?.version!==1||peer.actions.bridge!=='./bridge/action-bridge.html'||
    !Array.isArray(peer.actions.agentTools)||!peer.actions.agentTools.includes('find_calls'))invalid()
  // The published .html route redirects to this canonical, same-origin URL.
  client=new ActionBridgeClient(origin+'/bridge/action-bridge','Deadline Desk')
  signal.throwIfAborted()
  signal.addEventListener('abort',()=>client.dispose(),{once:true})
  await client.connect(false,signal)
  const catalog=await client.request('catalog')
  if(!Array.isArray(catalog)||catalog.length>50)invalid()
  const reads=catalog.filter(d=>d?.name==='find_calls'),entry=reads[0]
  if(reads.length!==1||entry.effect!=='read'||entry.availability!=='bridge'||entry.inputSchema?.type!=='object')invalid()
  if(entry.slyData!==undefined&&['reads','writes'].some(k=>!Array.isArray(entry.slyData?.[k])||entry.slyData[k].length))invalid()
  for(const [key,value] of Object.entries(filters)){
   const options=entry.inputSchema.properties?.[key]?.enum
   if(!Array.isArray(options)||!options.includes(value))invalid()
  }
  const result=await client.request('execute',{name:'find_calls',args:filters,requestId:crypto.randomUUID(),slyData:{}})
  signal.throwIfAborted()
  const matches=contestMatches(result)
  success=true
  return matches
 }finally{
  client?.dispose()
  trace.note('action_receipt',{origin:peerOrigin,action:'find_calls',effect:'read',status:success?'succeeded':'failed'})
 }
}

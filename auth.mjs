import {randomBytes,createHash} from 'node:crypto'
import {sync,connectorRequirements} from './connectors.mjs'
const google='https://www.googleapis.com/auth/'
const ms='https://login.microsoftonline.com/common/oauth2/v2.0/'
const endpoints={
 GOOGLE:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token'],
 MICROSOFT:[ms+'authorize',ms+'token'],
 SLACK:['https://slack.com/oauth/v2/authorize','https://slack.com/api/oauth.v2.access'],
 GITHUB:['https://github.com/login/oauth/authorize','https://github.com/login/oauth/access_token']
}
export const providers={
 Gmail:['Gmail','GOOGLE',google+'gmail.readonly'],
 Calendar:['Google Calendar','GOOGLE',google+'calendar.events.readonly'],
 Classroom:['Google Classroom','GOOGLE',google+'classroom.courses.readonly '+google+'classroom.coursework.me.readonly'],
 Drive:['Google Drive','GOOGLE',google+'drive.metadata.readonly'],
 Slack:['Slack','SLACK','channels:history'],
 Outlook:['Outlook Mail','MICROSOFT','https://graph.microsoft.com/Mail.Read'],
 OutlookCalendar:['Outlook Calendar','MICROSOFT','https://graph.microsoft.com/Calendars.Read'],
 GitHub:['GitHub','GITHUB','repo']
}
const random=()=>randomBytes(32).toString('base64url')
const json=(value,status=200)=>Response.json(value,{status})
const fail=(message='Access denied.',code=403)=>json({error:message},code)
const redirect=(url,cookie)=>new Response(null,{status:303,headers:{location:url,...(cookie?{'set-cookie':cookie}:{})}})
export function createAPI(env={},request=fetch,now=Date.now,hosted=null){
 const local=hosted?.origin||'http://127.0.0.1:'+Number(env.CAMPUS_PORT||8787)
 const sessions=hosted?.sessions||new Map()
 function revoke(session,id){
  const grant=session?.tokens.get(id)
  session?.tokens.delete(id)
  grant?.controller.abort()
 }
 return async req=>{
 const url=new URL(req.url)
 if(url.origin!==local)return fail()
 const {pathname:path,searchParams:params}=url
 const headers=req.headers,method=req.method
 const same=headers.get('sec-fetch-site')==='same-origin'
 const review=same&&headers.get('x-campusrelay')==='review'
 if(path.startsWith('/sync/')&&!review)return fail()
 const sid=headers.get('cookie')?.match(/(?:^|;\s*)crsid=([a-zA-Z0-9_-]{43})(?:;|$)/)?.[1]
 for(const [k,v] of sessions){
  for(const [kind,grant] of v.tokens)if(grant.expiry<=now())revoke(v,kind)
  if(v.exp<=now())sessions.delete(k)
 }
 const session=sessions.get(sid)
 const id=path.split('/').at(-1)
 function config(kind){
  const [label,provider,scope]=providers[kind]
  const client=provider&&env[provider+'_CLIENT_ID'],secret=provider&&env[provider+'_CLIENT_SECRET']
  const key=connectorRequirements[kind][0]
  const manual=hosted?null:env[key]?.trim()
  const entry=session?.tokens.get(kind)
  const token=hosted&&!(client&&secret)?null:entry?.expiry>now()?entry.token:manual
  return {label,provider,scope,client,secret,key,token,oauth:!!(client&&secret&&!manual)}
 }
 if(path==='/sync/status'&&method==='GET'&&review){
  return json({providers:Object.keys(providers).map(id=>{const {label,token,oauth}=config(id);return {id,label,configured:!!token,oauth,...(hosted&&token?{grant:session.tokens.get(id).version}:{})}})})
 }
 if(!Object.hasOwn(providers,id))return fail('Unknown connector.',404)
 const {label,provider,scope,client,secret,key,token,oauth}=config(id)
 if(path==='/sync/disconnect/'+id&&method==='POST'&&review&&headers.get('origin')===local){
  if(!hosted&&!oauth)return fail('Remove this token from the local environment and restart.',409)
  session?.pending.delete(id)
  revoke(session,id)
  return json({ok:true})
 }
 if(path==='/sync/'+id&&method==='GET'&&review){
  if(!token)return fail('Connect '+label+' first.',401)
  const settings={[key]:token,SLACK_CHANNEL:headers.get('x-campusrelay-channel')||(hosted?undefined:env.SLACK_CHANNEL),USER_TIMEZONE:headers.get('x-campusrelay-timezone')||Intl.DateTimeFormat().resolvedOptions().timeZone}
  // Bind every page and the final preview to the same authorization.
  const grant=session?.tokens.get(id)
  const current=()=>!grant||session.tokens.get(id)===grant&&grant.expiry>now()
  const reconnect=()=>{
   if(grant&&session.tokens.get(id)===grant)revoke(session,id)
   return fail('Authorization changed or expired. Check '+label+' and connect again.',401)
  }
  const read=grant?async(url,options)=>{
   if(!current())throw Error('Authorization changed')
   const signal=AbortSignal.any([options.signal,grant.controller.signal])
   return request(url,{...options,signal})
  }:request
  try{
   const preview=await sync(id,settings,read,new Date(now()))
   return current()?json(preview):reconnect()
  }catch(e){
   if(!current()||grant&&e.status===401)return reconnect()
   return fail(/^(Provider |Set |Configure )/.test(e.message)?e.message:'Fetch failed. Check permissions and network access.',502)
  }
 }
 if(!oauth||method!=='GET')return fail()
 const [authorize,exchange]=endpoints[provider]
 const redirect_uri=local+(hosted?'/api/source':'/auth/callback/'+id)
 if(path==='/auth/'+id&&same){
  if(!session&&sessions.size>=64)return fail('Too many active sessions.',429)
  const sessionId=session?sid:random()
  const current=session||{tokens:new Map(),pending:new Map(),exp:now()+3600000}
  const state=random(),verifier=random()
  current.pending.set(id,{state,verifier,exp:now()+300000})
  sessions.set(sessionId,current)
  const query=new URLSearchParams({client_id:client,redirect_uri,state,response_type:'code',code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'})
  if(provider==='SLACK'){query.delete('code_challenge');query.delete('code_challenge_method')}
  if(scope)query.set(provider==='SLACK'?'user_scope':'scope',scope)
  if(provider==='GOOGLE')query.set('prompt','select_account')
  return redirect(authorize+'?'+query,'crsid='+sessionId+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600')
 }
 if(path==='/auth/callback/'+id){
  const p=session?.pending.get(id)
  if(!p?.state||p.exp<=now()||p.state!==params.get('state'))return fail('Sign-in request expired or invalid.',400)
  delete p.state
  const code=params.get('code')
  const denied=()=>redirect('/?authError='+id)
  try{
   if(!code||params.has('error'))return denied()
   const res=await request(exchange,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'},body:new URLSearchParams({client_id:client,client_secret:secret,redirect_uri,grant_type:'authorization_code',code,...(provider==='SLACK'?{}:{code_verifier:p.verifier})})})
   if(!res.ok)return denied()
   const result=await res.json()
   const data=provider==='SLACK'?(result.ok&&result.authed_user):result
   if(!data)return denied()
   const received=now(),ttl=Number(data.expires_in??3600)
   if(session.pending.get(id)!==p||session.exp<=received||p.exp<=received)return denied()
   if(typeof data.access_token!=='string'||!data.access_token.trim()||!Number.isFinite(ttl)||ttl<=0)return denied()
   revoke(session,id)
   session.tokens.set(id,{version:random(),token:data.access_token,controller:new AbortController(),expiry:Math.min(session.exp,received+ttl*1000)})
   return redirect('/?connected='+id)
  }catch{return denied()}
  finally{if(session.pending.get(id)===p)session.pending.delete(id)}
 }
 return fail()
 }
}

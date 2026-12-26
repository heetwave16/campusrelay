import {randomBytes,createHash} from 'node:crypto'
import {sync,connectorRequirements} from './connectors.mjs'
const local='http://127.0.0.1:8787'
const google='https://www.googleapis.com/auth/'
const ms='https://login.microsoftonline.com/common/oauth2/v2.0/'
const endpoints={
 GOOGLE:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token'],
 MICROSOFT:[ms+'authorize',ms+'token'],
 GITHUB:['https://github.com/login/oauth/authorize','https://github.com/login/oauth/access_token']
}
const providers={
 Gmail:['Gmail','GOOGLE',google+'gmail.readonly'],
 Calendar:['Google Calendar','GOOGLE',google+'calendar.events.readonly'],
 Classroom:['Google Classroom','GOOGLE',google+'classroom.courses.readonly '+google+'classroom.coursework.me.readonly'],
 Drive:['Google Drive','GOOGLE',google+'drive.metadata.readonly'],
 Slack:['Slack'],
 Outlook:['Outlook Mail','MICROSOFT','https://graph.microsoft.com/Mail.Read'],
 OutlookCalendar:['Outlook Calendar','MICROSOFT','https://graph.microsoft.com/Calendars.Read'],
 GitHub:['GitHub','GITHUB','']
}
const random=()=>randomBytes(32).toString('base64url')
const json=(value,status=200)=>Response.json(value,{status})
const fail=(message='Access denied.',code=403)=>json({error:message},code)
const redirect=(url,cookie)=>new Response(null,{status:303,headers:{location:url,...(cookie?{'set-cookie':cookie}:{})}})
export function createAPI(env={},request=fetch,now=Date.now){
 const sessions=new Map()
 return async req=>{
 const url=new URL(req.url)
 if(url.origin!==local)return fail()
 const {pathname:path,searchParams:params}=url
 const headers=req.headers,method=req.method
 const same=headers.get('sec-fetch-site')==='same-origin'
 const review=same&&headers.get('x-campusrelay')==='review'
 if(path.startsWith('/sync/')&&!review)return fail()
 const sid=headers.get('cookie')?.match(/(?:^|;\s*)crsid=([a-zA-Z0-9_-]{43})(?:;|$)/)?.[1]
 for(const [k,v] of sessions)if(v.exp<=now())sessions.delete(k)
 const session=sessions.get(sid)
 const id=path.split('/').at(-1)
 function config(kind){
  const [label,provider,scope]=providers[kind]
  const client=provider&&env[provider+'_CLIENT_ID'],secret=provider&&env[provider+'_CLIENT_SECRET']
  const key=connectorRequirements[kind][0]
  const manual=env[key]?.trim()
  const entry=session?.tokens.get(kind)
  const token=entry?.expiry>now()?entry.token:manual
  return {label,provider,scope,client,secret,key,token,oauth:!!(client&&secret&&!manual)}
 }
 if(path==='/sync/status'&&method==='GET'&&review){
  return json({providers:Object.keys(providers).map(id=>{const {label,token,oauth}=config(id);return {id,label,configured:!!token,oauth}})})
 }
 if(!Object.hasOwn(providers,id))return fail('Unknown connector.',404)
 const {label,provider,scope,client,secret,key,token,oauth}=config(id)
 if(path==='/sync/disconnect/'+id&&method==='POST'&&review&&headers.get('origin')===local){
  if(!oauth)return fail('Remove this token from the local environment and restart.',409)
  session?.tokens.delete(id)
  return json({ok:true})
 }
 if(path==='/sync/'+id&&method==='GET'&&review){
  if(!token)return fail('Connect '+label+' first.',401)
  const settings={[key]:token,SLACK_CHANNEL:headers.get('x-campusrelay-channel')||env.SLACK_CHANNEL,USER_TIMEZONE:headers.get('x-campusrelay-timezone')||Intl.DateTimeFormat().resolvedOptions().timeZone}
  try{return json(await sync(id,settings,request,new Date(now())))}
  catch(e){return fail(/^(Provider |Set |Configure )/.test(e.message)?e.message:'Fetch failed. Check permissions and network access.',502)}
 }
 if(!oauth||method!=='GET')return fail()
 const [authorize,exchange]=endpoints[provider]
 const redirect_uri=local+'/auth/callback/'+id
 if(path==='/auth/'+id&&same){
  if(!session&&sessions.size>=64)return fail('Too many active sessions.',429)
  const sessionId=session?sid:random()
  const current=session||{tokens:new Map(),exp:now()+3600000}
  const state=random(),verifier=random()
  current.pending={state,verifier,id,exp:now()+300000}
  sessions.set(sessionId,current)
  const query=new URLSearchParams({client_id:client,redirect_uri,state,response_type:'code',code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'})
  if(scope)query.set('scope',scope)
  return redirect(authorize+'?'+query,'crsid='+sessionId+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600')
 }
 if(path==='/auth/callback/'+id){
  const p=session?.pending
  if(!p||p.id!==id||p.exp<=now()||p.state!==params.get('state'))return fail('Sign-in request expired or invalid.',400)
  delete session.pending
  const code=params.get('code')
  const denied=()=>redirect('/?authError='+id)
  if(!code||params.has('error'))return denied()
  try{
   const res=await request(exchange,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'},body:new URLSearchParams({client_id:client,client_secret:secret,redirect_uri,grant_type:'authorization_code',code,code_verifier:p.verifier})})
   if(!res.ok)return denied()
   const data=await res.json()
   if(typeof data.access_token!=='string'||!data.access_token)return denied()
   session.tokens.set(id,{token:data.access_token,expiry:now()+Math.min(3600,Number(data.expires_in)||3600)*1000})
   return redirect('/?connected='+id)
  }catch{return denied()}
 }
 return fail()
 }
}

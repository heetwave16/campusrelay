import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {createAPI,providers} from '../auth.mjs'

// Each source has an independent, short-lived grant. No shared serverless memory.
function seal(key,name,value){
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(name))
 return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
function open(key,name,value){
 try{
  const bytes=Buffer.from(value,'base64url')
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
  cipher.setAAD(Buffer.from(name))
  cipher.setAuthTag(bytes.subarray(-16))
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString())
 }catch{return null}
}
export async function handle(req,env,request=fetch){
 const origin=env.SOURCE_ORIGIN
 const url=new URL(req.url)
 let route=url.searchParams.get('route')||''
 if(!origin||url.origin!==origin||url.protocol!=='https:'||!/^[a-f0-9]{64}$/i.test(env.SOURCE_COOKIE_KEY||''))return new Response(null,{status:503})

 const key=Buffer.from(env.SOURCE_COOKIE_KEY,'hex')
 const cookies=new Map((req.headers.get('cookie')||'').split(/; */).map(c=>c.split('=')))
 const name=kind=>'__Host-campus-'+kind
 const now=Date.now()
 const session={tokens:new Map(),pending:new Map(),exp:now+3600000}
 for(const kind of Object.keys(providers)){
  const value=open(key,origin+name(kind),cookies.get(name(kind)))
  if(value?.pending?.exp>now)session.pending.set(kind,value.pending)
  if(value?.expiry>now&&value.version&&cookies.get(name(kind)+'-expired')!==value.version)session.tokens.set(kind,{token:value.token,version:value.version,expiry:value.expiry,controller:new AbortController()})
 }
 // One registered callback for all providers. Never trust an incoming provider ID.
 const callback=!route&&url.searchParams.get('state')
 if(callback){
  const match=[...session.pending].find(([,pending])=>pending.state===callback)
  if(!match)return new Response(null,{status:400})
  route='auth/callback/'+match[0]
 }
 const id=route.split('/').at(-1)
 if(!callback&&route!=='sync/status'&&(!Object.hasOwn(providers,id)||!['auth/','sync/','sync/disconnect/'].some(prefix=>route===prefix+id)))return new Response(null,{status:404})
 // A tab must not fetch from or disconnect a newer account selected in another tab.
 const version=session.tokens.get(id)?.version
 if(route.startsWith('sync/')&&route!=='sync/status'&&version&&req.headers.get('x-campusrelay-grant')!==version){
  return Response.json({error:'Account changed. Refresh Sources and try again.'},{status:409})
 }
 const sid=randomBytes(32).toString('base64url')
 const headers=new Headers(req.headers)
 headers.set('cookie','crsid='+sid)
 const api=createAPI(env,request,Date.now,{origin,sessions:new Map([[sid,session]])})
 const response=await api(new Request(origin+'/'+route+url.search,{headers,method:req.method}))
 response.headers.delete('set-cookie')
 if(route==='sync/status'||![200,303,401].includes(response.status))return response
 const grant=session.tokens.get(id)
 const pending=session.pending.get(id)
 if(route==='sync/'+id){
  // A delayed 401 may refer to a previous grant. Never clear a newer cookie.
  if(response.status===401&&version)response.headers.set('set-cookie',name(id)+'-expired='+version+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600')
  return response
 }
 const ttl=Math.ceil((Math.max(grant?.expiry||0,pending?.exp||0)-now)/1000)
 const value=ttl>0?seal(key,origin+name(id),{pending,token:grant?.token,version:grant?.version,expiry:grant?.expiry}):''
 if(value.length>3900)return new Response(null,{status:502})
 response.headers.set('set-cookie',name(id)+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+Math.max(0,ttl))
 return response
}

export function createSourceHandler(env,request){
 return async function source(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 try{
  if(!req.url.startsWith('/api/source?'))return res.writeHead(404).end()
  const response=await handle(new Request('https://'+req.headers.host+req.url,{headers:req.headers,method:req.method}),env,request)
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
 }catch{res.writeHead(500).end()}
}
}
export default createSourceHandler(process.env,fetch)

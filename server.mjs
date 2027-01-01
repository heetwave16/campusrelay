import {cloudConfig} from './tools/cloud-config.mjs'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {loadEnvFile} from 'node:process'
import {google,safeBase} from './dist/runtime/catalog.js'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createAPI} from './auth.mjs'
const types={'.css':'text/css','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.zip':'application/zip','.webp':'image/webp'}

function inferenceConfig(env){
 if(env.LOCAL_AI_PROVIDER==='groq'){
  const key=env.GROQ_API_KEY?.trim()
  if(!key)return null
  return {base:'https://api.groq.com/openai/v1',key,model:'openai/gpt-oss-120b'}
 }
 const key=env.GEMINI_API_KEY?.trim()
 // Never pair a Gemini credential with a configurable destination.
 if(key){
  const model=env.GEMINI_MODEL?.trim()||'gemini-3.1-flash-lite'
  if(!/^gemini-[a-z0-9.-]{1,100}$/i.test(model))throw Error('Invalid GEMINI_MODEL')
  return {base:google,key,model}
 }
 if(!env.PUBLISHER_INFERENCE_URL?.trim()||!env.PUBLISHER_INFERENCE_KEY?.trim())return null
 return {base:safeBase(env.PUBLISHER_INFERENCE_URL.trim()),key:env.PUBLISHER_INFERENCE_KEY.trim()}
}

async function proxyPublisherInference(req,url,config,request,signal){
 if(!config)return Response.json({error:'Local inference is not configured.'},{status:501})
 const sub=url.pathname.replace(/^\/api\/llm(?:\/v1)?/,'')
 if(!['/chat/completions','/models'].includes(sub)){
  return Response.json({error:'Unsupported inference route.'},{status:404})
 }
 if(req.method!==(sub==='/models'?'GET':'POST'))return new Response(null,{status:405})
 const chunks=[]
 let bytes=0
 for await (const chunk of req){
  bytes+=chunk.length
  if(bytes>1024*1024)return new Response(null,{status:413})
  chunks.push(chunk)
 }
 let body=req.method==='POST'?Buffer.concat(chunks):undefined
 if(body){
  let data
  try{data=JSON.parse(body)}catch{return new Response(null,{status:400})}
  if(!data||typeof data!=='object'||Array.isArray(data))return new Response(null,{status:400})
  if(config.model){
   if(!Array.isArray(data.messages))return new Response(null,{status:400})
   if(config.model==='gemini-3.1-flash-lite')data.reasoning_effort='minimal'
   body=JSON.stringify({...data,model:config.model})
  }
 }
 const upstream=await request(config.base+sub,{
  method:req.method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.key},
  body,redirect:'error',signal
 })
 const type=upstream.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
 if(!upstream.ok||!(type==='application/json'||type==='text/event-stream'&&body)){
  await upstream.body?.cancel()
  const status=upstream.status>=400?upstream.status:502
  return Response.json({error:'Provider request failed (HTTP '+status+'). Check credentials and quota.'},{status})
 }
 return upstream
}

async function sendInference(res,response,signal){
 const stream=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='text/event-stream'
 const chunks=[]
 let bytes=0
 if(response.body)for await(const chunk of response.body){
  bytes+=chunk.byteLength
  if(bytes>8*1024*1024)throw Error('Provider response too large')
  if(stream){
   if(!res.headersSent)res.writeHead(response.status,{'Content-Type':'text/event-stream'})
   if(!res.write(chunk))await once(res,'drain',{signal})
  }else chunks.push(chunk)
 }
 if(!res.headersSent)res.writeHead(response.status,{'Content-Type':'application/json'})
 res.end(stream?undefined:Buffer.concat(chunks))
}

export function createHandler(port,env=process.env,request=fetch){
 const main=Number(env.CAMPUS_PORT||8787),board=main+1
 if(!Number.isInteger(main)||main<1024||main>65534)throw Error('Invalid CAMPUS_PORT')
 const config=port===main?inferenceConfig(env):null
 const root=fileURLToPath(new URL(port===main?'./dist/':'./docs/',import.meta.url))
 const host='127.0.0.1:'+port,api=createAPI(env,request)
 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  try{
   if(req.headers.host!==host||!/^\/(?![\\/])/.test(req.url))return res.writeHead(403).end()
   const url=new URL(req.url,'http://'+host),path=url.pathname
   if(url.host!==host)return res.writeHead(403).end()
   if(path==='/runtime/sandbox-worker.js')res.setHeader('Content-Security-Policy',"default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'")
   if(!path.startsWith('/bridge/'))res.setHeader('X-Frame-Options','SAMEORIGIN')
   if(port===main&&path==='/cloud-config.json'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(cloudConfig(env)))
   }
   if(path.startsWith('/api/llm/')){
    const {origin,'sec-fetch-site':site}=req.headers
    if(port!==main||(origin!==undefined&&origin!==url.origin)||(site!==undefined&&site!=='same-origin'))
     return res.writeHead(403).end()
    const controller=new AbortController()
    res.once?.('close',()=>controller.abort())
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])
    try{
     const response=await proxyPublisherInference(req,url,config,request,signal)
     await sendInference(res,response,signal)
    }catch{
     controller.abort()
     if(res.headersSent)return res.destroy()
     res.writeHead(502,{'Content-Type':'application/json'})
     res.end(JSON.stringify({error:'Provider unavailable. Retry later.'}))
    }
    return
   }
   if(/^\/(auth|sync)\//.test(path)){
    if(port!==main||!['POST','GET'].includes(req.method))return res.writeHead(403).end()
    const response=await api(new Request(url,{headers:req.headers,method:req.method}))
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()))
   }
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
   const file=resolve(root,'.'+(path==='/'?'/index.html':path))
   if(!file.startsWith(root)||/\/\.(?!well-known\/)/.test(path))return res.writeHead(403).end()
   let data
   try{data=await readFile(file)}catch{return res.writeHead(404).end()}
   // Publish only the model identifier and loopback route, never the key.
   if(config?.model&&path==='/agent-manifest.json'){
    const manifest=JSON.parse(data)
    Object.assign(manifest.llm_router,{base_url:url.origin+'/api/llm/v1',publisher_funded:true,workspace_model:config.model})
    data=Buffer.from(JSON.stringify(manifest))
   }
   // Loopback-only preview. Production files always contain the HTTPS allowlists.
   if(port===main && ['/links.json','/peer-config.js','/agent-manifest.json','/campus_relay.network.json','/campus_relay.hocon','/bridge/bridge-actions.js'].includes(path))
    data=Buffer.from(data.toString().replaceAll('campusrelay_opportunity_board','opportunity_board').replaceAll('https://heetwave16.github.io/campusrelay/','http://127.0.0.1:'+board+'/').replaceAll('https://heetwave16.github.io','http://127.0.0.1:'+board))
   if(port===board && path==='/bridge/bridge-actions.js')
    data=Buffer.from(data.toString().replaceAll('https://campusrelay-alpha.vercel.app','http://127.0.0.1:'+main))
   res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream')
   if(/\.(json|hocon|js|mjs)$/.test(path)||path.startsWith('/bridge/'))res.setHeader('Access-Control-Allow-Origin','*')
   res.end(req.method==='HEAD'?undefined:data)
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const name of ['.env.local','.env']){
  try{loadEnvFile(fileURLToPath(new URL(name,import.meta.url)))}
  catch(error){if(error.code!=='ENOENT')throw error}
 }
 const main=Number(process.env.CAMPUS_PORT||8787)
 let ready=0
 const servers=[main,main+1].map(port=>http.createServer(createHandler(port)))
 servers.forEach((s,i)=>{
  const port=main+i
  s.once('error',e=>{console.error('Could not listen on 127.0.0.1:'+port+' ('+e.code+').');process.exitCode=1;servers.forEach(x=>x.close())})
  s.listen(port,'127.0.0.1',async()=>{
   console.log((i?'Opportunity Board':'CampusRelay')+' at http://127.0.0.1:'+port)
   if(++ready!==2||!process.argv.includes('--open'))return
   try{
    for(const [n,expected] of [[main,'campus_relay'],[main+1,'opportunity_board']]){
     const response=await fetch('http://127.0.0.1:'+n+'/agent-manifest.json',{signal:AbortSignal.timeout(4000)})
     if(!response.ok||(await response.json()).networks[0].name!==expected)throw Error()
    }
    console.log('Ready. Keep this window open. Control-C stops both services.')
    if(process.platform==='darwin')execFile('/usr/bin/open',['http://127.0.0.1:'+main+'/'],err=>{if(err)console.log('Open http://127.0.0.1:'+main+'/ in Chrome.')})
   }catch{console.error('Local health check failed.');process.exitCode=1;servers.forEach(x=>x.close())}
  })
 })
}

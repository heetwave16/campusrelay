import {execFile} from 'node:child_process'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createAPI} from './auth.mjs'
const types={'.css':'text/css','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.zip':'application/zip','.webp':'image/webp'}

async function proxyPublisherInference(req,url,env,request){
 const upstreamBase=(env.PUBLISHER_INFERENCE_URL||'').trim().replace(/\/$/,'')
 const upstreamKey=(env.PUBLISHER_INFERENCE_KEY||'').trim()
 if(!upstreamBase||!upstreamKey){
  return Response.json({error:'Publisher-configured default inference is not enabled on this host. Configure an AI provider key in AI model settings.'},{status:501})
 }
 const sub=url.pathname.replace(/^\/api\/llm(?:\/v1)?/,'')
 if(!['/chat/completions','/models'].includes(sub)||!['GET','POST'].includes(req.method)){
  return Response.json({error:'Unsupported inference route.'},{status:404})
 }
 const chunks=[]
 for await (const chunk of req)chunks.push(chunk)
 const body=req.method==='POST'?Buffer.concat(chunks):undefined
 const upstreamResp=await request(upstreamBase+sub,{
  method:req.method,
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+upstreamKey},
  body,
  redirect:'error',
  signal:AbortSignal.timeout(45000)
 })
 const headers=new Headers({'Cache-Control':'no-store'})
 const ct=upstreamResp.headers.get('content-type')
 if(ct)headers.set('Content-Type',ct)
 return new Response(upstreamResp.body,{status:upstreamResp.status,headers})
}

export function createHandler(port,env=process.env,request=fetch){
 const root=fileURLToPath(new URL(port===8787?'./dist/':'./docs/',import.meta.url))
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
   if(!path.startsWith('/bridge/'))res.setHeader('X-Frame-Options','SAMEORIGIN')
   if(path.startsWith('/api/llm/')){
    if(port!==8787)return res.writeHead(403).end()
    const response=await proxyPublisherInference(req,url,env,request)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    if(response.status>=400||!(response.headers.get('content-type')||'').includes('text/event-stream')){
     return res.end(Buffer.from(await response.arrayBuffer()))
    }
    for await (const chunk of response.body)res.write(chunk)
    return res.end()
   }
   if(/^\/(auth|sync)\//.test(path)){
    if(port!==8787||!['POST','GET'].includes(req.method))return res.writeHead(403).end()
    const response=await api(new Request(url,{headers:req.headers,method:req.method}))
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()))
   }
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
   const file=resolve(root,'.'+(path==='/'?'/index.html':path))
   if(!file.startsWith(root)||/\/\.(?!well-known\/)/.test(path))return res.writeHead(403).end()
   let data
   try{data=await readFile(file)}catch{return res.writeHead(404).end()}
   // Loopback-only preview. Production files always contain the HTTPS allowlists.
   if(port===8787 && ['/links.json','/peer-config.js','/agent-manifest.json','/campus_relay.network.json','/campus_relay.hocon','/bridge/bridge-actions.js'].includes(path))
    data=Buffer.from(data.toString().replaceAll('https://heetwave16.github.io/campusrelay/','http://127.0.0.1:8788/').replaceAll('https://heetwave16.github.io','http://127.0.0.1:8788'))
   if(port===8788 && path==='/bridge/bridge-actions.js')
    data=Buffer.from(data.toString().replaceAll('https://campusrelay-alpha.vercel.app','http://127.0.0.1:8787'))
   res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream')
   if(/\.(json|hocon|js|mjs)$/.test(path)||path.startsWith('/bridge/'))res.setHeader('Access-Control-Allow-Origin','*')
   res.end(req.method==='HEAD'?undefined:data)
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let ready=0
 const servers=[8787,8788].map(port=>http.createServer(createHandler(port)))
 servers.forEach((s,i)=>{
  const port=8787+i
  s.once('error',e=>{console.error('Could not listen on 127.0.0.1:'+port+' ('+e.code+').');process.exitCode=1;servers.forEach(x=>x.close())})
  s.listen(port,'127.0.0.1',async()=>{
   console.log((i?'Opportunity Board':'CampusRelay')+' at http://127.0.0.1:'+port)
   if(++ready!==2||!process.argv.includes('--open'))return
   try{
    for(const [n,expected] of [[8787,'campus_relay'],[8788,'opportunity_board']]){
     const response=await fetch('http://127.0.0.1:'+n+'/agent-manifest.json',{signal:AbortSignal.timeout(4000)})
     if(!response.ok||(await response.json()).networks[0].name!==expected)throw Error()
    }
    console.log('Ready. Keep this window open. Control-C stops both services.')
    if(process.platform==='darwin')execFile('/usr/bin/open',['http://127.0.0.1:8787/'],err=>{if(err)console.log('Open http://127.0.0.1:8787/ in Chrome.')})
   }catch{console.error('Local health check failed.');process.exitCode=1;servers.forEach(x=>x.close())}
  })
 })
}

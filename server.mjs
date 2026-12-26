import {preview} from './preview.mjs'
import {execFile} from 'node:child_process'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createAPI} from './auth.mjs'
const types={'.css':'text/css','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.zip':'application/zip'}
export function createHandler(port,env=process.env,request=fetch){
 const root=fileURLToPath(new URL(port===8787?'./dist/':'../campusrelay-peer/dist/',import.meta.url))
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
   if(path==='/sync/preview'){
    if(port!==8787||req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['sec-fetch-site']!=='same-origin'||req.headers['x-campusrelay']!=='review')return res.writeHead(403).end()
    res.setHeader('Content-Type','application/json')
    try{
     let body=''
     req.setEncoding('utf8')
     for await(const part of req){body+=part;if(body.length>64000)return res.writeHead(413).end()}
     return res.end(JSON.stringify(await preview(JSON.parse(body),env,request)))
    }catch{return res.writeHead(400).end(JSON.stringify({error:'Check the source, permissions and server configuration. Use a direct HTTPS calendar link, not a sign-in page.'}))}
   }
   if(/^\/(auth|sync)\//.test(path)){
    if(port!==8787||!['POST','GET'].includes(req.method))return res.writeHead(403).end()
    const response=await api(new Request(url,{headers:req.headers,method:req.method}))
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()))
   }
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
   const file=resolve(root,'.'+(path==='/'||port===8788&&path==='/opportunity_board'?'/index.html':path))
   if(!file.startsWith(root)||/\/\.(?!well-known\/)/.test(path))return res.writeHead(403).end()
   let data
   try{data=await readFile(file)}catch{return res.writeHead(404).end()}
   res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream')
   if(/\.(json|hocon|js|mjs)$/.test(path)||path.startsWith('/bridge/'))res.setHeader('Access-Control-Allow-Origin','*')
   res.end(req.method==='HEAD'?undefined:data)
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const servers=[8787,8788].map(port=>http.createServer(createHandler(port)))
 servers.forEach((s,i)=>{
  const port=8787+i
  s.once('error',e=>{if(i){console.warn('Board unavailable. Use public GitHub search in Opportunities.');return}console.error('Could not listen on 127.0.0.1:'+port+' ('+e.code+').');process.exitCode=1;servers.forEach(x=>x.close())})
  s.listen(port,'127.0.0.1',async()=>{
   console.log((i?'Opportunity Board':'CampusRelay')+' at http://127.0.0.1:'+port)
   if(i||!process.argv.includes('--open'))return
   try{
    for(const [n,expected] of [[8787,'campus_relay']]){
     const response=await fetch('http://127.0.0.1:'+n+'/agent-manifest.json',{signal:AbortSignal.timeout(4000)})
     if(!response.ok||(await response.json()).networks[0].name!==expected)throw Error()
    }
    console.log('Ready. Keep this window open. Control-C stops both services.')
    if(process.platform==='darwin')execFile('/usr/bin/open',['http://127.0.0.1:8787/'],err=>{if(err)console.log('Open http://127.0.0.1:8787/ in Chrome.')})
   }catch{console.error('Local health check failed.');process.exitCode=1;servers.forEach(x=>x.close())}
  })
 })
}

// Run against an external, pinned copy of the Cognizant conformance checker.
// Isolate account and inference credentials from both sites and child processes.
import {spawn} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {createHandler} from '../server.mjs'

if(!process.argv[2])throw Error('Pass the path to conformance/check_site.mjs')
const checker=resolve(process.argv[2])
const servers=[]
const main=Number(process.env.TEST_PORT||18987)
const env=Object.fromEntries(['CHROME','HOME','TMPDIR','PATH','SystemRoot','WINDIR','LOCALAPPDATA'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))
try{
 for(const port of [main,main+1]){
  const server=createServer(createHandler(port,{CAMPUS_PORT:main}))
  servers.push(server)
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
 }
 for(const port of [main,main+1]){
  const check=spawn(process.execPath,[checker,'http://127.0.0.1:'+port+'/','--local-site','--scripted-only'],{env,stdio:'inherit',timeout:200000})
  const [status]=await once(check,'exit')
  if(status!==0)process.exitCode=1
 }
}finally{servers.forEach(s=>s.close())}

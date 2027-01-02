// Run the hosted OAuth handler over loopback HTTPS, without a deployment.
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {createServer} from 'node:https'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {loadEnvFile} from 'node:process'
import {fileURLToPath} from 'node:url'
import {createSourceHandler} from '../api/source.js'
import {createHandler} from '../server.mjs'

const port=8843
const host='127.0.0.1:'+port
for(const name of ['.env.local','.env']){
 try{loadEnvFile(fileURLToPath(new URL('../'+name,import.meta.url)))}
 catch(error){if(error.code!=='ENOENT')throw error}
}
const env={
 ...process.env,
 CAMPUS_PORT:String(port),
 SOURCE_ORIGIN:'https://'+host,
 SOURCE_COOKIE_KEY:randomBytes(32).toString('hex')
}
const folder=mkdtempSync(join(tmpdir(),'campusrelay-tls-'))
const key=join(folder,'key.pem')
const cert=join(folder,'cert.pem')
let tls
try{
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
  '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'})
 tls={key:readFileSync(key),cert:readFileSync(cert)}
}finally{rmSync(folder,{recursive:true})}

const source=createSourceHandler(env,fetch)
const staticHandler=createHandler(port,env)
createServer(tls,(req,res)=>{
 if(req.headers.host!==host)return res.writeHead(403).end()
 if(req.url.startsWith('/api/source?'))return source(req,res)
 // Keep this server focused on hosted OAuth. Inference and the local bridge
 // continue to run on the regular loopback server.
 if(/^\/(api|auth|sync)\//.test(req.url))return res.writeHead(404).end()
 return staticHandler(req,res)
}).listen(port,'127.0.0.1',()=>console.log(env.SOURCE_ORIGIN+'/#workspace/sources'))

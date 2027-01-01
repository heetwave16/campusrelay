// Read-only comparison of essential public assets. A difference requires
// investigation. Matching files alone do not establish conformance.
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const sites=[
 ['dist','https://campusrelay-alpha.vercel.app/', ['app.js','adaptive.js','space.js','notice.js','judgment.js','core.js','board.js','site-actions.js','campus_relay.network.json']],
 ['docs','https://heetwave16.github.io/campusrelay/', ['peer-data.js','opportunity_board.network.json']]
]
const hash=data=>createHash('sha256').update(data).digest('hex')
let drift=0,errors=0
for(const [root,base,assets] of sites){
 for(const path of ['index.html','agent-manifest.json','runtime/runner.js',...assets]){
  const expected=await readFile(new URL('../'+root+'/'+path,import.meta.url))
  const url=new URL(path==='index.html'?'':path,base)
  try{
   const res=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)})
   if(!res.ok){await res.body?.cancel();throw Error('HTTP '+res.status)}
   const chunks=[]
   let bytes=0
   for await(const part of res.body){
    bytes+=part.byteLength
    if(bytes>8*1024*1024)throw Error('Asset too large')
    chunks.push(part)
   }
   const actual=Buffer.concat(chunks)
   const match=actual.equals(expected)
   if(!match)drift++
   console.log(match?'MATCH':'DIFF',url.href,hash(actual).slice(0,16),hash(expected).slice(0,16))
  }catch(error){
   errors++
   console.error('UNVERIFIED',url.href,error.message)
  }
 }
}
console.log({drift,errors})
process.exitCode=errors?2:drift?1:0

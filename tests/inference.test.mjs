import test from 'node:test'
import assert from 'node:assert/strict'
import {createHandler} from '../server.mjs'
import {google} from '../dist/runtime/catalog.js'

const env={GEMINI_API_KEY:crypto.randomUUID(),CAMPUS_PORT:'8797',PUBLISHER_INFERENCE_URL:'https://other.invalid/v1'}
const invoke=async(handler,url,method='GET',port=8797,payload={messages:[]})=>{
 const res={headers:{},chunks:[],setHeader(k,v){this.headers[k]=v},
  writeHead(status,h){this.status=status;this.headersSent=true;Object.assign(this.headers,h);return this},
  write(chunk){this.chunks.push(Buffer.from(chunk));return true},
  end(chunk){if(chunk)this.write(chunk);this.text=Buffer.concat(this.chunks).toString()}}
 await handler({method,url,headers:{host:'127.0.0.1:'+port,'sec-fetch-site':'same-origin'},
  async *[Symbol.asyncIterator](){if(method==='POST')yield Buffer.from(JSON.stringify(payload))}},res)
 assert.ok(!res.text.includes(env.GEMINI_API_KEY))
 return res
}
const path='/api/llm/v1/chat/completions'
test('Gemini stays on the workspace server, routes chat and streams to the configured model',async()=>{
 let requests=0
 const handler=createHandler(8797,env,async(url,options)=>{
  requests++
  assert.equal(url,google+'/chat/completions')
  assert.ok(options.headers.Authorization==='Bearer '+env.GEMINI_API_KEY)
  assert.equal(options.redirect,'error')
  assert.equal(JSON.parse(options.body).model,'gemini-3.1-flash-lite')
  assert.equal(JSON.parse(options.body).reasoning_effort,'minimal')
  return new Response('data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream; charset=utf-8'}})
 })
 const m=JSON.parse((await invoke(handler,'/agent-manifest.json')).text)
 assert.equal(m.llm_router.base_url,'http://127.0.0.1:8797/api/llm/v1')
 assert.deepEqual(m.allowed_peers,['http://127.0.0.1:8798','https://deadline-desk-agent.pages.dev'])
 assert.equal((await invoke(handler,'/.env')).status,403)
 assert.equal((await invoke(handler,path,'POST',8797,{model:'other'})).status,400)
 const peer=createHandler(8798,env)
 assert.equal((await invoke(peer,path,'POST',8798)).status,403)
 assert.equal(JSON.parse((await invoke(peer,'/agent-manifest.json','GET',8798)).text).llm_router.workspace_model,undefined)
 const r=await invoke(handler,path,'POST',8797,{model:'other',messages:[]})
 assert.equal(r.status,200)
 assert.equal(r.text,'data: [DONE]\n\n')
 assert.equal(requests,1)
})
test('invalid upstream, unsafe content, network errors and excessive replies fail closed',async()=>{
 for(const url of ['http://remote.invalid','https://user@other.invalid','https://other.invalid/?query']){
  assert.throws(()=>createHandler(8787,{PUBLISHER_INFERENCE_URL:url,PUBLISHER_INFERENCE_KEY:'dummy'}))
 }
 for(const [reply,status] of [
  [()=>new Response('bad',{headers:{'Content-Type':'text/html'}}),502],
  [()=>Response.json({error:env.GEMINI_API_KEY},{status:429}),429],
  [()=>new Response(new Uint8Array(8388609),{headers:{'Content-Type':'application/json'}}),502],
  [()=>{throw Error('unavailable')},502],
  [()=>Response.json({ok:true}),200]
 ]){
  const result=await invoke(createHandler(8797,env,reply),path,'POST')
  assert.equal(result.status,status)
  assert.equal(result.headers['Content-Type'],'application/json')
 }
})

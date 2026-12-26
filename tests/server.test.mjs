import test from 'node:test'
import assert from 'node:assert/strict'
import {createAPI} from '../auth.mjs'
import {createHandler} from '../server.mjs'
const root='http://127.0.0.1:8787'
const headers={'sec-fetch-site':'same-origin','x-campusrelay':'review'}
const req=(path,extra={},method='GET')=>new Request(root+path,{method,headers:{...headers,...extra}})
const oauth={GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'test-only-secret'}
test('status lists eight adapters and never returns secret values',async()=>{
 const api=createAPI({...oauth,SLACK_TOKEN:'private-value'})
 const result=await (await api(req('/sync/status'))).json()
 assert.equal(result.providers.length,8)
 assert.ok(result.providers.find(x=>x.id==='Slack').configured)
 assert.ok(result.providers.find(x=>x.id==='Gmail').oauth)
 assert.doesNotMatch(JSON.stringify(result),/private-value|test-only-secret/)
})
test('credentials unavailable across origins, unconfigured sources and unknown paths',async()=>{
 const api=createAPI({},()=>assert.fail('no provider call'))
 for(const [request,code] of [[req('/sync/Gmail'),401],[req('/sync/status',{'sec-fetch-site':'cross-site'}),403],[req('/sync/status',{'x-campusrelay':''}),403],[req('/sync/constructor'),404],[req('/sync/Gmail',{},'POST'),403],[new Request('http://example.org/sync/status',{headers}),403]])assert.equal((await api(request)).status,code)
})
test('PKCE login, state and session binding, single use, least scope and disconnect',async()=>{
 let calls=0
 const api=createAPI(oauth,async(url,options)=>{
  calls++
  assert.equal(url,'https://oauth2.googleapis.com/token')
  assert.ok(options.body.get('code_verifier'))
  return Response.json({access_token:'session-private',expires_in:3600})
 })
 const r=await api(req('/auth/Gmail')),cookie=r.headers.get('set-cookie').split(';')[0],u=new URL(r.headers.get('location'))
 assert.equal(u.searchParams.get('code_challenge_method'),'S256')
 assert.equal(u.searchParams.get('scope'),'https://www.googleapis.com/auth/gmail.readonly')
 assert.match(r.headers.get('set-cookie'),/HttpOnly/)
 const path='/auth/callback/Gmail?code=one&state='+u.searchParams.get('state')
 assert.equal((await api(req(path))).status,400)
 assert.equal((await api(req(path+'x',{cookie}))).status,400)
 assert.equal((await api(req(path,{cookie}))).headers.get('location'),'/?connected=Gmail')
 assert.equal((await api(req(path,{cookie}))).status,400)
 assert.equal(calls,1)
 const connected=async c=>(await (await api(req('/sync/status',{cookie:c}))).json()).providers.filter(x=>x.configured).map(x=>x.id)
 assert.deepEqual(await connected(cookie),['Gmail']);assert.deepEqual(await connected(''),[])
 assert.equal((await api(req('/sync/disconnect/Gmail',{cookie},'POST'))).status,403)
 assert.equal((await api(req('/sync/disconnect/Gmail',{cookie,origin:root},'POST'))).status,200)
 assert.deepEqual(await connected(cookie),[])
})
test('expired login cannot exchange a code',async()=>{
 let time=100
 const api=createAPI(oauth,()=>assert.fail(),()=>time)
 const r=await api(req('/auth/Drive')),cookie=r.headers.get('set-cookie').split(';')[0],u=new URL(r.headers.get('location'))
 time+=310000
 assert.equal((await api(req('/auth/callback/Drive?code=x&state='+u.searchParams.get('state'),{cookie}))).status,400)
})
async function serve(port,url,options={}){
 const res={status:200,headers:{},writeHead(n,h){this.status=n;Object.assign(this.headers,h);return this},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(b){this.body=b?.toString()||''}}
 await createHandler(port,{} )({method:'GET',url,headers:{...headers,host:'127.0.0.1:'+port,...options}},res)
 return res
}
test('both origins serve their own UI, network files, runtime and bridge',async()=>{
 for(const port of [8787,8788]){
 const index=await serve(port,'/')
 assert.equal(index.status,200);assert.match(index.body,/CampusRelay/)
 for(const path of ['/runtime/index.js','/agent-manifest.json','/bridge/action-bridge.html','/.well-known/nsdeploy.json',port===8787?'/campus_relay.network.json':'/opportunity_board.network.json']){
 const r=await serve(port,path);assert.equal(r.status,200);assert.equal(r.headers['access-control-allow-origin'],'*')
 if(path.startsWith('/bridge/'))assert.equal(r.headers['x-frame-options'],undefined)
 }
 }
})
test('sensitive routes are private and credentials cannot be loaded as files',async()=>{
 const r=await serve(8787,'/sync/status')
 assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store')
 assert.equal(r.headers['access-control-allow-origin'],undefined)
 assert.equal((await serve(8788,'/sync/status')).status,403)
 assert.equal((await serve(8787,'/',{host:'localhost:8787'})).status,200)
 assert.equal((await serve(8787,'/',{host:'remote.test'})).status,403)
 for(const path of ['/.env','/../auth.mjs','/server.mjs','//example.com/','/../../.codex/config.toml','/%2e%2e/connectors.mjs'])assert.ok([403,404].includes((await serve(8787,path)).status))
})

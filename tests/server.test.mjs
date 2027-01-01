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
async function beginLogin(api,id,cookie=''){
 const start=await api(req('/auth/'+id,{cookie}))
 const state=new URL(start.headers.get('location')).searchParams.get('state')
 const session=start.headers.get('set-cookie').split(';')[0]
 return {
  cookie:session,
  finish:(query='code=one')=>api(req('/auth/callback/'+id+'?state='+state+'&'+query,{cookie:session})),
  disconnect:()=>api(req('/sync/disconnect/'+id,{cookie:session,origin:root},'POST')),
  async configured(){
   const result=await (await api(req('/sync/status',{cookie:session}))).json()
   return result.providers.find(x=>x.id===id).configured
  }
 }
}
test('provider denial consumes only its own pending login',async()=>{
 let calls=0
 const api=createAPI(oauth,async()=>{calls++;return Response.json({access_token:'fixture'})})
 const gmail=await beginLogin(api,'Gmail')
 const drive=await beginLogin(api,'Drive',gmail.cookie)
 assert.equal((await gmail.finish('error=access_denied')).headers.get('location'),'/?authError=Gmail')
 assert.equal((await gmail.finish()).status,400)
 assert.equal(calls,0)
 assert.equal((await drive.finish()).headers.get('location'),'/?connected=Drive')
 assert.equal(await drive.configured(),true)
 assert.equal(await gmail.configured(),false)
 assert.equal(calls,1)
})
test('disconnect cancels both pending callbacks and exchanges in flight',async()=>{
 const exchange=Promise.withResolvers()
 let calls=0
 const api=createAPI(oauth,(_url,opts)=>{
  calls++
  return opts.body.get('code')==='one'?exchange.promise:Response.json({access_token:'unexpected'})
 })
 const pending=await beginLogin(api,'Gmail')
 assert.equal((await pending.disconnect()).status,200)
 assert.equal((await pending.finish('code=cancelled')).status,400)
 assert.equal(calls,0)
 const login=await beginLogin(api,'Gmail',pending.cookie)
 const completion=login.finish()
 assert.equal(calls,1)
 assert.equal((await login.finish('code=replay')).status,400)
 assert.equal((await login.disconnect()).status,200)
 exchange.resolve(Response.json({access_token:'stale'}))
 assert.equal((await completion).headers.get('location'),'/?authError=Gmail')
 assert.equal(await login.configured(),false)
 assert.equal(calls,1)
})
test('a superseded exchange cannot replace a newer account',async()=>{
 const exchange=Promise.withResolvers()
 let authorization
 const api=createAPI(oauth,async(url,opts)=>{
  if(opts.method==='GET'){authorization=opts.headers.Authorization;return Response.json({files:[]})}
  return opts.body.get('code')==='one'?exchange.promise:Response.json({access_token:'current'})
 })
 const first=await beginLogin(api,'Drive')
 const completion=first.finish()
 const second=await beginLogin(api,'Drive',first.cookie)
 assert.equal((await second.finish('code=two')).headers.get('location'),'/?connected=Drive')
 exchange.resolve(Response.json({access_token:'stale'}))
 assert.equal((await completion).headers.get('location'),'/?authError=Drive')
 assert.equal((await api(req('/sync/Drive',{cookie:first.cookie}))).status,200)
 assert.equal(authorization,'Bearer current')
})
test('login and session expiry are rechecked after the provider responds',async()=>{
 for(const start of [0,3599000]){
  let time=0
  const api=createAPI(oauth,async()=>{time+=1000;return Response.json({access_token:'late'})},()=>time)
  const initial=await beginLogin(api,'Gmail')
  time=start
  const login=await beginLogin(api,'Drive',initial.cookie)
  if(!start)time=299000
  assert.equal((await login.finish()).headers.get('location'),'/?authError=Drive')
  assert.equal(await login.configured(),false)
 }
})
test('zero lifetime tokens are rejected and short-lived tokens expire exactly on time',async()=>{
 let time=0,expires_in=0
 const api=createAPI(oauth,async()=>Response.json({access_token:'fixture',expires_in}),()=>time)
 const expired=await beginLogin(api,'Gmail')
 assert.equal((await expired.finish()).headers.get('location'),'/?authError=Gmail')
 assert.equal(await expired.configured(),false)
 expires_in=1
 const valid=await beginLogin(api,'Gmail',expired.cookie)
 assert.equal((await valid.finish()).headers.get('location'),'/?connected=Gmail')
 time=999
 assert.equal(await valid.configured(),true)
 time=1000
 assert.equal(await valid.configured(),false)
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
 assert.equal((await serve(8787,'/',{host:'remote.test'})).status,403)
 for(const path of ['/.env','/../auth.mjs','/server.mjs','//example.com/','/../../.codex/config.toml','/%2e%2e/connectors.mjs'])assert.ok([403,404].includes((await serve(8787,path)).status))
})

test('publisher inference rejects foreign browser requests and oversized streams before forwarding',async()=>{
 let calls=0
 const handle=createHandler(8787,{PUBLISHER_INFERENCE_URL:'https://router.example/v1',PUBLISHER_INFERENCE_KEY:crypto.randomUUID()},async()=>{
  calls++
  return Response.json({})
 })
 const invoke=async(extra,body=['{}'],method='POST',path='chat/completions')=>{
  const res={setHeader(){},writeHead(status){this.status=status;return this},end(){}}
  await handle({method,url:'/api/llm/v1/'+path,headers:{host:'127.0.0.1:8787',...extra},
   async *[Symbol.asyncIterator](){for(const chunk of body)yield Buffer.from(chunk)}},res)
  return res.status
 }
 for(const h of [{origin:'null'},{origin:'http://127.0.0.1:8788'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'}])
  assert.equal(await invoke(h),403)
 assert.equal(await invoke({},['x'.repeat(1024*1024),'x']),413)
 assert.equal(await invoke({},[],'GET'),405)
 assert.equal(await invoke({},[],'POST','models'),405)
 assert.equal(calls,0)
 assert.equal(await invoke({origin:root,'sec-fetch-site':'same-origin'}),200)
 assert.equal(await invoke({},[],'GET','models'),200)
 assert.equal(calls,2)
})

test('disconnect or expiry during a calendar read discards results and stops pagination',async()=>{
 for(const action of ['disconnect','expire','replace']){
  let time=0,reads=0,signal
  const pending=Promise.withResolvers()
  const api=createAPI(oauth,async(url,opts)=>{
   if(opts.method==='POST')return Response.json({access_token:'test-calendar',expires_in:60})
   reads++;signal=opts.signal
   return pending.promise
  },()=>time)
  const login=await beginLogin(api,'Calendar')
  await login.finish()
  const reading=api(req('/sync/Calendar',{cookie:login.cookie}))
  assert.equal(reads,1)
  if(action==='expire')time=61000
  if(action==='disconnect')await login.disconnect()
  if(action==='replace')await (await beginLogin(api,'Calendar',login.cookie)).finish()
  pending.resolve(Response.json({items:[],nextPageToken:'page2'}))
  const result=await reading
  assert.equal(result.status,401,action)
  assert.equal(reads,1)
  assert.ok(signal.aborted)
  assert.equal(await login.configured(),action==='replace')
 }
})
test('provider revocation forgets only the rejected OAuth grant and permits reconnect',async()=>{
 const api=createAPI(oauth,async(url,opts)=>opts.method==='POST'?Response.json({access_token:'fixture'}):new Response('private failure',{status:401}))
 const login=await beginLogin(api,'Calendar')
 await login.finish()
 const drive=await beginLogin(api,'Drive',login.cookie)
 await drive.finish()
 const result=await api(req('/sync/Calendar',{cookie:login.cookie}))
 assert.equal(result.status,401)
 assert.doesNotMatch(await result.text(),/private failure|fixture/)
 assert.equal(await login.configured(),false)
 assert.equal(await drive.configured(),true)
 await (await beginLogin(api,'Calendar',login.cookie)).finish()
 assert.equal(await login.configured(),true)
})

test('a late calendar reply cannot expose data or invalidate a replacement grant',async()=>{
 for(const status of [200,401]){
  const pending=Promise.withResolvers()
  const api=createAPI(oauth,async(url,opts)=>opts.method==='POST'?Response.json({access_token:'fixture'}):pending.promise)
  const login=await beginLogin(api,'Calendar')
  await login.finish()
  const reading=api(req('/sync/Calendar',{cookie:login.cookie}))
  const next=await beginLogin(api,'Calendar',login.cookie)
  await next.finish()
  pending.resolve(Response.json({items:[{id:'old',summary:'old account data',start:{date:'2031-01-01'},end:{date:'2031-01-02'}}]},{status}))
  const response=await reading
  assert.equal(response.status,401)
  assert.doesNotMatch(await response.text(),/old account data/)
  assert.equal(await next.configured(),true)
 }
})

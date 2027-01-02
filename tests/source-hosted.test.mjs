import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../api/source.js'
const origin='https://example.test'
const env={SOURCE_ORIGIN:origin,SOURCE_COOKIE_KEY:'ab'.repeat(32),GOOGLE_ACCESS_TOKEN:'never-use'}
for(const name of ['GOOGLE','MICROSOFT','SLACK','GITHUB']){
 env[name+'_CLIENT_ID']='client'
 env[name+'_CLIENT_SECRET']='secret'
}
let reads=0
const call=(path,cookie='',method='GET',grant='')=>handle(new Request(origin+'/api/source?route='+path,{method,headers:{cookie,origin,'x-campusrelay-grant':grant,'x-campusrelay-channel':'C123456','sec-fetch-site':'same-origin','x-campusrelay':'review'}}),env,async(url,options)=>{
 if(url instanceof URL){
  reads++
  assert.equal(options.headers.Authorization,'Bearer private-fixture')
  if(url.hostname==='api.github.com')assert.equal(options.headers['User-Agent'],'CampusRelay')
  return Response.json(url.hostname==='api.github.com'?[]:{ok:true,items:[],value:[],files:[],messages:[],courses:[]})
 }
 assert.equal(options.body.get('code'),'one')
 assert.equal(options.body.has('code_verifier'),!String(url).includes('slack.com'))
 const data={access_token:'private-fixture',expires_in:300}
 return Response.json(String(url).includes('slack.com')?{ok:true,authed_user:data}:data)
})
const cookie=r=>r.headers.get('set-cookie').split(';')[0]
const status=async c=>(await (await call('sync/status',c)).json()).providers.filter(p=>p.configured).map(p=>p.id)
test('hosted grants survive cold starts and stay scoped to the browser and source',async()=>{
 assert.deepEqual(await status(),[])
 for(const id of ['Gmail','Calendar','Classroom','Drive','Slack','Outlook','OutlookCalendar','GitHub']){
  const start=await call('auth/'+id)
  const params=new URL(start.headers.get('location')).searchParams
  assert.equal(params.get('redirect_uri'),origin+'/api/source')
  if(id==='GitHub')assert.equal(params.get('scope'),'repo')
  const path='&state='+params.get('state')+'&code=one'
  assert.equal((await call(path)).status,400)
  const result=await call(path,cookie(start))
  assert.equal(result.headers.get('location'),'/?connected='+id)
  assert.match(result.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/)
  assert.ok(!cookie(result).includes('private-fixture'))
  assert.deepEqual(await status(cookie(result)),[id])
  assert.deepEqual(await status(cookie(result)+'xx'),[])
  assert.deepEqual(await status(),[])
  const grant=(await (await call('sync/status',cookie(result))).json()).providers.find(p=>p.id===id).grant
  const count=reads
  for(const [path,method] of [['sync/'+id,'GET'],['sync/disconnect/'+id,'POST']]){
   const stale=await call(path,cookie(result),method,'previous-grant')
   assert.equal(stale.status,409)
   assert.equal(stale.headers.has('set-cookie'),false)
  }
  const preview=await call('sync/'+id,cookie(result),'GET',grant)
  assert.equal(preview.status,200,id)
  assert.deepEqual((await preview.json()).out,[])
  assert.equal(reads,count+1)
  const removed=await call('sync/disconnect/'+id,cookie(result),'POST',grant)
  assert.match(removed.headers.get('set-cookie'),/Max-Age=0/)
 }
})

test('hosted connector fails closed without origin, key or browser intent',async()=>{
 const request=new Request(origin+'/api/source?route=auth/Calendar')
 for(const config of [{...env,SOURCE_ORIGIN:'https://other.test'},{...env,SOURCE_COOKIE_KEY:''}]){
  assert.equal((await handle(request,config)).status,503)
 }
 assert.equal((await handle(request,env)).status,403)
 const start=await call('auth/Calendar')
 const state=new URL(start.headers.get('location')).searchParams.get('state')
 const canceled=await call('&state='+state+'&error=access_denied',cookie(start))
 assert.equal(canceled.headers.get('location'),'/?authError=Calendar')
 assert.deepEqual(await status(cookie(canceled)),[])
 assert.equal((await call('&state='+state+'&code=one',cookie(canceled))).status,400)
})

test('an old provider denial invalidates only its own grant after another tab reconnects',async()=>{
 async function connect(){
  const start=await call('auth/Calendar')
  const state=new URL(start.headers.get('location')).searchParams.get('state')
  return cookie(await call('&state='+state+'&code=one',cookie(start)))
 }
 const first=await connect()
 const grant=(await (await call('sync/status',first)).json()).providers.find(p=>p.id==='Calendar').grant
 const second=await connect()
 const denied=await handle(new Request(origin+'/api/source?route=sync/Calendar',{headers:{
  cookie:first,'sec-fetch-site':'same-origin','x-campusrelay':'review','x-campusrelay-grant':grant
 }}),env,async()=>new Response(null,{status:401}))
 assert.equal(denied.status,401)
 assert.deepEqual(await status(first+'; '+cookie(denied)),[])
 assert.deepEqual(await status(second+'; '+cookie(denied)),['Calendar'])
})

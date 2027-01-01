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
const call=(path,cookie='',method='GET')=>handle(new Request(origin+'/api/source?route='+path,{method,headers:{cookie,origin,'x-campusrelay-channel':'C123456','sec-fetch-site':'same-origin','x-campusrelay':'review'}}),env,async(url,options)=>{
 if(url instanceof URL){
  reads++
  assert.equal(options.headers.Authorization,'Bearer private-fixture')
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
  const path='&state='+params.get('state')+'&code=one'
  assert.equal((await call(path)).status,400)
  const result=await call(path,cookie(start))
  assert.equal(result.headers.get('location'),'/?connected='+id)
  assert.match(result.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/)
  assert.ok(!cookie(result).includes('private-fixture'))
  assert.deepEqual(await status(cookie(result)),[id])
  assert.deepEqual(await status(cookie(result)+'xx'),[])
  assert.deepEqual(await status(),[])
  const count=reads
  const preview=await call('sync/'+id,cookie(result))
  assert.equal(preview.status,200,id)
  assert.deepEqual((await preview.json()).out,[])
  assert.equal(reads,count+1)
  const removed=await call('sync/disconnect/'+id,cookie(result),'POST')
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

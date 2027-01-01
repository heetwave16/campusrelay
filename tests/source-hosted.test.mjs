import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../api/source.js'
const origin='https://example.test'
const env={SOURCE_ORIGIN:origin,SOURCE_COOKIE_KEY:'ab'.repeat(32),GOOGLE_ACCESS_TOKEN:'never-use'}
for(const name of ['GOOGLE','MICROSOFT','SLACK','GITHUB']){
 env[name+'_CLIENT_ID']='client'
 env[name+'_CLIENT_SECRET']='secret'
}
const call=(path,cookie='',method='GET')=>handle(new Request(origin+'/api/source?route='+path,{method,headers:{cookie,origin,'sec-fetch-site':'same-origin','x-campusrelay':'review'}}),env,async(url,options)=>{
 assert.equal(options.body.get('code'),'one')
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
  const removed=await call('sync/disconnect/'+id,cookie(result),'POST')
  assert.match(removed.headers.get('set-cookie'),/Max-Age=0/)
 }
})

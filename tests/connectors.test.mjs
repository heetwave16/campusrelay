import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sync,connectorRequirements} from '../connectors.mjs'
import {iso,clock,validateEntry} from '../dist/core.js'
const env={GOOGLE_ACCESS_TOKEN:'google',SLACK_TOKEN:'slack',SLACK_CHANNEL:'C123',GITHUB_TOKEN:'github',MICROSOFT_ACCESS_TOKEN:'ms'}
const now=new Date('2026-12-26T09:00:00Z')
const response=(body,headers={})=>({ok:true,status:200,json:async()=>body,headers:new Headers(headers)})
const run=(kind,read)=>sync(kind,env,async(url,opts)=>response(read(url,opts)),now)
test('all connectors refuse missing credentials before making a request',async()=>{
  for(const [kind,keys] of Object.entries(connectorRequirements)){
    for(const key of keys)await assert.rejects(sync(kind,{...env,[key]:''},()=>assert.fail()),new RegExp(key))
  }
  for(const key of ['__proto__','constructor','NoSuchSource'])await assert.rejects(sync(key,env,()=>assert.fail()),/Unknown/)
})
test('sensitive low-level errors are not returned',async()=>{
  await assert.rejects(sync('Drive',env,async()=>{throw Error('Provider echoed a secret')}),/^Error: Provider unavailable/)
  await assert.rejects(sync('Slack',env,async()=>({status:429,headers:new Headers({'retry-after':'62'})})),/62 seconds/)
})
test('Drive uses metadata only, paginates and deduplicates by provider id',async()=>{
  const calls=[]
  const file={id:'file1',name:'Notes',webViewLink:'https://drive.google.com/file/d/1'}
  const result=await run('Drive',(u,options)=>{
    calls.push([u,options])
    return u.searchParams.has('pageToken')?{files:[file]}:{nextPageToken:'p2',files:[file]}
  })
  assert.equal(calls.length,2)
  const [url,opts]=calls[1]
  assert.equal(opts.method,'GET')
  assert.equal(opts.redirect,'error')
  assert.equal(opts.headers.Authorization,'Bearer google')
  assert.equal(url.searchParams.get('pageToken'),'p2')
  assert.equal(url.hostname,'www.googleapis.com')
  assert.equal(result.out[0].providerId,'Drive:file1')
  assert.equal(result.skipped,1)
  assert.equal(result.truncated,false)
})
test('Classroom keeps distinct IDs per course and converts UTC deadlines without booking a time slot',async()=>{
  const result=await run('Classroom',u=>u.pathname.endsWith('/courses')?
    {courses:[{id:'one',name:'Systems'},{id:'two',name:'Math'}]}:
    {courseWork:[{id:'A',title:'Lab',dueDate:{year:2026,month:12,day:27},dueTime:{hours:23,minutes:5}}]})
  assert.deepEqual(result.out.map(x=>x.providerId),['Classroom:one:A','Classroom:two:A'])
  const due=new Date('2026-12-27T23:05:00Z')
  assert.equal(result.out[0].date,iso(due))
  assert.ok(result.out[0].detail.includes(clock(due.getHours()*60+due.getMinutes())))
  assert.equal(result.out[0].start,'')
  assert.equal(validateEntry(result.out[0]),null)
})
test('Outlook follows an opaque same-route cursor, excludes unrelated mail',async()=>{
  const calls=[]
  const msg={subject:'Assignment',receivedDateTime:now.toISOString(),bodyPreview:'tomorrow at 4 PM',id:'abc'}
  const {out}=await run('Outlook',(url,opts)=>{
    calls.push([url,opts])
    return calls.length===1?{value:[{...msg,subject:'News'}],'@odata.nextLink':url.origin+url.pathname+'?$skip=2'}:{value:[msg]}
  })
  assert.equal(calls[1][0].searchParams.get('$skip'),'2')
  assert.equal(calls[1][1].headers.Authorization,'Bearer ms')
  assert.equal(out.length,1)
  assert.equal(out[0].providerId,'Outlook:abc')
  assert.equal(validateEntry(out[0]),null)
  assert.match(out[0].detail,/16:00/)
})
test('a cross-origin or different-resource Graph cursor never receives the token',async()=>{
  for(const target of ['https://example.org/','https://graph.microsoft.com/v1.0/me/drive','invalid']){
    let calls=0
    await assert.rejects(run('Outlook',()=>{calls++;return {value:[],'@odata.nextLink':target}}),/unexpected response/)
    assert.equal(calls,1)
  }
})
test('Outlook Calendar handles UTC wall times, cancelled events and unsupported multiday events',async()=>{
  const stamp=dateTime=>({dateTime,timeZone:'UTC'})
  const event={subject:'Class',id:'a',start:stamp('2026-12-29T09:00:00.0000000'),end:stamp('2026-12-29T09:15:00.0000000')}
  const {out,skipped}=await run('OutlookCalendar',()=>({value:[event,{...event,isCancelled:true},{...event,end:stamp('2026-12-31T09:00:00.0000000')}]}))
  assert.equal(skipped,2)
  assert.equal(out[0].providerId,'OutlookCalendar:a')
  const start=new Date('2026-12-29T09:00:00Z')
  assert.equal(out[0].start,clock(start.getHours()*60+start.getMinutes()))
})
test('GitHub accepts assigned pull requests and reports a bounded result',async()=>{
  const result=await sync('GitHub',env,async()=>response([{id:10,title:'Review',html_url:'https://github.com/org/repo/pull/2',pull_request:{}}],{link:'<https://api.github.com/issues?page=2>; rel="next"'}),now)
  assert.equal(result.truncated,true)
  assert.deepEqual(result.out[0].tags,['Pull request'])
  assert.equal(result.out[0].providerId,'GitHub:10')
})
test('Slack flags a partial page without auto-polling and keeps a point time in the preview',async()=>{
  let calls=0
  const {out,truncated}=await run('Slack',()=>{calls++;return {ok:true,messages:[{ts:'1798251234.000001',text:'Exam tomorrow at 3 PM'}],has_more:true}})
  assert.equal(calls,1)
  assert.equal(truncated,true)
  assert.equal(out[0].providerId,'Slack:C123:1798251234.000001')
  assert.match(out[0].detail,/15:00/)
})
test('Gmail uses only message metadata and handles empty searches',async()=>{
  assert.deepEqual((await run('Gmail',()=>({resultSizeEstimate:0}))).out,[])
  const calls=[]
  const {out}=await run('Gmail',u=>{
    calls.push(u)
    return calls.length===1?{messages:[{id:'A'}]}:{id:'A',payload:{headers:[{name:'Subject',value:'Workshop'}]}}
  })
  assert.equal(calls[1].searchParams.get('format'),'metadata')
  assert.equal(out[0].providerId,'Gmail:A')
})
test('USER_TIMEZONE handles serverless calendars, Classroom deadlines and received-date relative text',async()=>{
  const instant='2026-12-31T20:00:00Z'
  const runAt=(kind,data,zone='Asia/Kolkata')=>sync(kind,{...env,USER_TIMEZONE:zone},
    async u=>response(typeof data==='function'?data(u):data),new Date(instant))
  const events={items:[{id:'e',summary:'Lab',start:{dateTime:instant},end:{dateTime:'2026-12-31T21:00:00Z'}}]}
  const [india,utc]=await Promise.all([runAt('Calendar',events),runAt('Calendar',events,'UTC')])
  assert.deepEqual([india.out[0].date,india.out[0].start,india.out[0].end],['2027-01-01','01:30','02:30'])
  assert.deepEqual([utc.out[0].date,utc.out[0].start],['2026-12-31','20:00'])
  const ms=await runAt('OutlookCalendar',{value:[{id:'e',subject:'Review',start:{dateTime:instant},end:{dateTime:'2026-12-31T21:00:00Z'}}]})
  assert.equal(ms.out[0].start,'01:30')
  const homework=await runAt('Classroom',u=>u.pathname.endsWith('/courses')?
    {courses:[{id:'c',name:'Class'}]}:{courseWork:[{id:'w',title:'Report',dueDate:{year:2026,month:12,day:31},dueTime:{hours:20}}]})
  assert.match(homework.out[0].detail,/2027-01-01 at 01:30/)
  const slack=await runAt('Slack',{messages:[{ts:(Date.parse(instant)/1000)+'.000001',text:'Workshop tomorrow'}]})
  const gmail=await runAt('Gmail',u=>u.pathname.endsWith('/messages')?{messages:[{id:'id'}]}:
    {id:'id',internalDate:String(Date.parse(instant)),snippet:'Lab tomorrow'})
  const outlook=await runAt('Outlook',{value:[{id:'id',subject:'Assignment tomorrow',receivedDateTime:instant}]})
  for(const result of [slack,gmail,outlook])assert.equal(result.out[0].date,'2027-01-02')
})
test('invalid USER_TIMEZONE stops before sending credentials',async()=>{
  for(const zone of ['Invalid/Identifier','+04:00'])await assert.rejects(sync('Drive',{...env,USER_TIMEZONE:zone},()=>assert.fail()),/USER_TIMEZONE/)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sync,connectorRequirements} from '../connectors.mjs'
import {iso,clock,validateEntry,courseList} from '../dist/core.js'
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
  const result=await sync('GitHub',env,async(url,opts)=>{
    assert.equal(url.origin+url.pathname,'https://api.github.com/issues')
    assert.equal(opts.headers['User-Agent'],'CampusRelay')
    return response([{id:10,title:'Review',html_url:'https://github.com/org/repo/pull/2',pull_request:{}}],{link:'<https://api.github.com/issues?page=2>; rel="next"'})
  },now)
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
test('Classroom keeps date-only assignments distinct from midnight and rejects rolled-over deadlines',async()=>{
  const dueDate={year:2026,month:12,day:31}
  const {out,skipped}=await sync('Classroom',{...env,USER_TIMEZONE:'Asia/Kolkata'},async url=>response(
    url.pathname.endsWith('/courses')?{courses:[{id:'c',name:'Systems'}]}:{courseWork:[
      {id:'d',title:'Date only',dueDate},
      {id:'m',title:'Midnight',dueDate,dueTime:{}},
      {id:'t',title:'Bad minutes',dueDate,dueTime:{minutes:61}},
      {id:'h',title:'Bad hour',dueDate,dueTime:{hours:1.5}},
      {id:'b',title:'Bad date',dueDate:{year:2026,month:2,day:30}},
      {id:'o',title:'No date',dueTime:{hours:20}}
    ]}),now)
  assert.deepEqual(out.map(x=>[x.title,x.date,x.dueTime]),[
    ['Date only','2026-12-31',''],['Midnight','2026-12-31','05:30']
  ])
  assert.equal(skipped,4)
})
test('Outlook all-day events retain the provider date west of UTC while timed events shift',async()=>{
  const day=date=>({dateTime:date+'T00:00:00.0000000',timeZone:'UTC'})
  const allDay={id:'a',subject:'Holiday',isAllDay:true,start:day('2026-12-29'),end:day('2026-12-30')}
  const {out,skipped}=await sync('OutlookCalendar',{...env,USER_TIMEZONE:'America/Los_Angeles'},async()=>response({value:[
    allDay,{...allDay,id:'b',isAllDay:false,end:{dateTime:'2026-12-29T01:00:00Z'}},
    {...allDay,id:'c',start:day('2027-02-29'),end:day('2027-03-02')}
  ]}),now)
  assert.deepEqual(out.map(x=>[x.date,x.start,x.end]),[['2026-12-29','',''],['2026-12-28','16:00','17:00']])
  assert.equal(skipped,1)
})
test('Gmail keeps surviving messages when a listed message vanishes and still surfaces permission failures',async()=>{
  const request=status=>async url=>{
    if(url.pathname.endsWith('/messages'))return response({messages:[{id:'gone'},{id:'kept'}]})
    if(url.pathname.endsWith('/gone'))return {ok:false,status}
    return response({id:'kept',snippet:'Workshop tomorrow',internalDate:String(+now)})
  }
  const {out,skipped,truncated}=await sync('Gmail',env,request(404),now)
  assert.deepEqual(out.map(x=>x.providerId),['Gmail:kept'])
  assert.equal(skipped,1)
  assert.equal(truncated,true)
  for(const status of [401,403,429,500])await assert.rejects(sync('Gmail',env,request(status),now),/HTTP|rate limit/)
  await assert.rejects(sync('Gmail',env,async()=>({ok:false,status:404}),now),/HTTP 404/)
})
test('Classroom can recover from a removed course without misattributing remaining assignments',async()=>{
  const {out,skipped,truncated}=await sync('Classroom',env,async url=>{
    if(url.pathname.endsWith('/courses'))return response({courses:[
      {id:'gone',name:'Dropped'},{id:'../invalid',name:'Bad'},{id:'two',name:'Math'}
    ]})
    if(url.pathname.endsWith('/gone/courseWork'))return {ok:false,status:410}
    assert.ok(url.pathname.endsWith('/two/courseWork'))
    return response({courseWork:[{id:'work',title:'Quiz'}]})
  },now)
  assert.deepEqual(out.map(x=>[x.providerId,x.source]),[['Classroom:two:work','Google Classroom · Math']])
  assert.equal(skipped,2)
  assert.equal(truncated,true)
})
test('Classroom work and calendar events join the same course across code formats',async()=>{
  const work=await run('Classroom',url=>url.pathname.endsWith('/courses')?
    {courses:[{id:'course',name:'CS-201 Algorithms'}]}:{courseWork:[{id:'work',title:'Exercise'}]})
  const calendar=await run('Calendar',()=>({items:[
    {id:'event',summary:'CS201 Lecture',start:{date:'2026-12-26'},end:{date:'2026-12-27'}}
  ]}))
  assert.equal(work.out[0].courseCode,'CS 201')
  assert.equal(calendar.out[0].courseCode,'CS 201')
  const course=courseList([...work.out,...calendar.out]).find(x=>x.name==='CS 201')
  assert.deepEqual(course.items.map(x=>x.title),['CS201 Lecture','Exercise'])
})
test('provider response sizes are bounded with or without a content length',async()=>{
  const ok=await sync('Drive',env,async()=>Response.json({files:[]}),now)
  assert.deepEqual(ok.out,[])
  const huge=' '.repeat(4*1024*1024)
  for(const response of [new Response('{}',{headers:{'content-length':huge.length+1}}),new Response(huge+'{}')]){
    await assert.rejects(sync('Drive',env,async()=>response,now),/too large/)
  }
})
test('signed-in and public GitHub imports agree on issue identity and milestone day across time zones',async()=>{
 const {githubFeed,providerIdentity}=await import('../dist/intake.js')
 const issue={id:10,title:'Report',html_url:'https://github.com/org/repo/issues/2',milestone:{due_on:'2027-01-03T00:00:00Z'}}
 const assigned=await run('GitHub',()=>[issue])
 const repo=await githubFeed('org/repo','',async url=>Response.json(url.includes('milestones')?[]:[issue]))
 assert.equal(assigned.out[0].date,'2027-01-03')
 assert.equal(repo.out[0].date,assigned.out[0].date)
 assert.equal(providerIdentity(repo.out[0].providerId),assigned.out[0].providerId)
 assert.equal(providerIdentity('GitHub:Pull request:10'),assigned.out[0].providerId)
 assert.notEqual(providerIdentity('GitHub:Milestone:10'),assigned.out[0].providerId)
})

test('Slack identifies common authorization failures without echoing provider details',async()=>{
  await assert.rejects(run('Slack',()=>({ok:false,error:'missing_scope',needed:'ignored'})),/channels:history/)
  await assert.rejects(run('Slack',()=>({ok:false,error:'not_in_channel'})),/connected user belongs/)
  await assert.rejects(run('Slack',()=>({ok:false,error:'token_revoked'})),{status:401})
  await assert.rejects(run('Slack',()=>({ok:false,error:'private upstream detail'})),/^Error: Provider declined the request/)
})

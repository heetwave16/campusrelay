import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readExport,githubFeed} from '../dist/intake.js'
import {Journal} from '../dist/receipts.js'
import {registerActions} from '../dist/site-actions.js'
import {store} from '../dist/board.js'
import {scrub} from '../dist/core.js'

test('weekly occurrences have stable IDs and correct weekday expansion',async()=>{
 const file='BEGIN:VEVENT\nUID:123\nSUMMARY:CS 222 Tutorial\nDTSTART:20270104T090000\nDTEND:20270104T100000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3\nLOCATION:Hall 1\nEND:VEVENT'
 const a=await readExport('Calendar',file)
 assert.deepEqual(a.out.map(e=>e.date),['2027-01-04','2027-01-06','2027-01-11'])
 assert.deepEqual(a,await readExport('OutlookCalendar',file))
 assert.equal(new Set(a.out.map(e=>e.providerId)).size,3)
})
test('Slack webhook, CSV, mbox and syllabus intake and scrub',async()=>{
 const slack=await readExport('Slack','{"event":{"text":"CS 301 Lab tomorrow","ts":"1800000000.2"}}')
 assert.equal(slack.out[0].courseCode,'CS 301')
 assert.equal((await readExport('Classroom','assignment,due date\n"Quiz, recap",2027-01-03','work.csv')).out[0].date,'2027-01-03')
 assert.equal((await readExport('Gmail','From a@example.test today\nSubject: First exam\n\nMonday\nFrom b@example.test today\nSubject: Second exam\n\nTuesday')).out.length,2)
 assert.equal((await readExport('Drive','CS 400 project due tomorrow')).out[0].courseCode,'CS 400')
 assert.equal(scrub('a\u202eb\u{e0041}'),'ab')
})
test('GitHub issue, PR milestone and issue deadline normalization',async()=>{
 const request=async url=>Response.json(url.includes('milestones')?[{id:3,title:'Target',due_on:'2027-01-03'}]:[{id:1,title:'CS 101 project',milestone:{due_on:'2027-01-03'}},{id:2,title:'Review',pull_request:{}}])
 const feed=await githubFeed('foo/bar','',request)
 assert.equal(feed.out.length,3)
 assert.equal(feed.out[0].courseCode,'CS 101')
 assert.equal(feed.out[0].date,feed.out[2].date)
 assert.equal(feed.out[1].tags[0],'Pull request')
})
test('receipt chain rejects one extra byte and stale writes are inert',async()=>{
 const journal=new Journal()
 for(let seq=1;seq<=4;seq++)journal.append({seq,kind:'action_receipt'})
 assert.equal(await journal.verify(),true)
 assert.equal(await journal.verify(true),false)
 assert.equal(await journal.verify(),true)
 const actions={}
 registerActions({register:d=>actions[d.name]=d})
 for(const name of ['resolve_schedule_conflict','lock_study_block','clear_or_reset_workspace']){
  assert.ok(actions[name].inputSchema.required.includes('expectedVersion'))
  assert.equal((await actions[name].execute({expectedVersion:store.version+1})).ok,false)
 }
})

test('calendar response limit counts streamed bytes even without a length',async()=>{
 const {readCalendarResponse}=await import('../dist/intake.js')
 const feed='BEGIN:VCALENDAR\nSUMMARY:Étude\nEND:VCALENDAR'
 assert.equal(await readCalendarResponse(new Response(feed)),feed)
 await assert.rejects(readCalendarResponse(new Response(feed,{headers:{'content-length':'2000001'}})),/2 MB/)
 let cancelled=false
 const stream=new ReadableStream({pull(c){c.enqueue(new Uint8Array(700000))},cancel(){cancelled=true}})
 await assert.rejects(readCalendarResponse(new Response(stream)),/2 MB/)
 assert.equal(cancelled,true)
})
test('GitHub recovers available records when one resource fails and reports the missing source',async()=>{
 const ok=Response.json([{title:'Course',id:4,due_on:'2027-01-03T00:00:00Z'}])
 const feed=await githubFeed('foo/bar','',async url=>url.includes('milestones')?ok:new Response('',{status:403}))
 assert.equal(feed.out.length,1)
 assert.equal(feed.out[0].date,'2027-01-03')
 assert.match(feed.warning,/issues.*403/i)
 await assert.rejects(githubFeed('foo/bar','',async()=>new Response('',{status:429})),/429/)
})
test('GitHub rejects malformed and oversized responses and preserves valid rows in a mixed page',async()=>{
 const feed=await githubFeed('foo','',async()=>Response.json({items:[null,{id:5,title:'Valid'},{title:'Missing ID'}],incomplete_results:true}))
 assert.equal(feed.out.length,1)
 assert.equal(feed.skipped,2)
 assert.equal(feed.truncated,true)
 await assert.rejects(githubFeed('foo','',async()=>Response.json({items:[]},{headers:{'Content-Length':'4900000'}})),/large/i)
 await assert.rejects(githubFeed('foo','',async()=>Response.json({items:{}})),/response/i)
})

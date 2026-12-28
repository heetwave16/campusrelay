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

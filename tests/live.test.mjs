import test from 'node:test'
import assert from 'node:assert/strict'
import {CampusStore,courseList,personalBrief,slots,calendarText,parseCalendar} from '../dist/core.js'
import {createActivity} from '../dist/live.js'
import {TraceBus} from '../dist/runtime/trace.js'

test('overlapping agent spans route independently without copying private text',()=>{
 const bus=new TraceBus(),feed=createActivity()
 bus.addEventListener('event',e=>feed.trace(e.detail))
 const spans=['campus_coordinator','academic_agent','opportunity_agent','resource_agent','schedule_agent','opportunity_guide','directory_search'].map((agent,i)=>bus.start('agent',{agent,network:i<5?'campus_relay':'opportunity_board',input:'private text'}))
 assert.equal(feed.active.size,7)
 assert.equal(feed.history.filter(e=>e.lane==='opportunity').length,2)
 bus.fail(spans.pop(),Error('private text'))
 assert.equal(feed.active.size,6)
 spans.forEach(id=>bus.end(id))
 assert.equal(feed.active.size,0)
 assert.doesNotMatch(JSON.stringify(feed.history),/private text/)
 for(let i=0;i<50;i++)feed.report('Checking')
 assert.equal(feed.history.length,24)
})

import {extractNotice} from '../dist/core.js'
import {parseUpload} from '../dist/ingest.js'
import {store,restore,undoAgent,day} from '../dist/board.js'
import {registerActions} from '../dist/site-actions.js'
import {calendarFeed,preview} from '../preview.mjs'

test('real input formats, relative dates and course linking',()=>{
 const parsed=extractNotice('Subject: MATH-202 seminar\nthis Friday 4pm to 5pm in Room 109',new Date(2030,0,1))
 assert.deepEqual([parsed.date,parsed.start,parsed.end,parsed.location],['2030-01-04','16:00','17:00','Room 109'])
 assert.equal(courseList([parsed])[0].name,'MATH 202')
 const text='CS 101\nLab due 2030-02-01\nEssay due 2030-03-01'
 for(const file of ['a.md','a.txt'])assert.equal(parseUpload(file,text).out.length,2)
 const mail=parseUpload('a.eml','Subject: CS 101 test\r\nDate: 1 Jan 2030 12:00:00 GMT\r\nContent-Transfer-Encoding: base64\r\n\r\n'+btoa('tomorrow at 4pm to 5pm')).out[0]
 assert.equal(mail.start,'16:00');assert.equal(mail.source,'Email')
 assert.equal(parseUpload('a.json','[{"text":"Seminar tomorrow"}]').out[0].source,'Slack export')
 assert.equal(restore({entries:[{...parsed,id:'local-1',providerId:'local-relay:old'}]}).entries.length,0)
})
test('feed identity survives time changes; no link retained and loopback blocked',async()=>{
 const data={kind:'Calendar',url:'https://calendar.example/secret'}
 const read=time=>preview(data,{},fetch,async()=>`BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:stable\nSUMMARY:Review\nDTSTART:20300101T${time}0000\nDTEND:20300101T130000\nEND:VEVENT\nEND:VCALENDAR`)
 const a=await read('10'),b=await read('11')
 assert.equal(a.out[0].providerId,b.out[0].providerId);assert.doesNotMatch(JSON.stringify(a),/secret/)
 await assert.rejects(calendarFeed('https://127.0.0.1/'))
})
test('GitHub searches assignments and reviews, preserves actual milestone dates',async()=>{
 const calls=[]
 const result=await preview({kind:'GitHub',username:'student'}, {},async url=>{
  calls.push(url);return Response.json({items:[{id:1,title:'Task',milestone:{due_on:'2030-01-01T00:00:00Z'}}]})
 })
 assert.equal(calls.length,2);assert.equal(result.out.length,1);assert.equal(result.out[0].date,'2030-01-01')
})
test('agent create, privacy, move, undo and stale version protection',()=>{
 const actions={};registerActions({register:a=>actions[a.name]=a.execute})
 const args={title:'Study',date:day,start:'15:00',end:'15:45',course:'CS 101',category:'Schedule',expectedVersion:store.version}
 assert.ok(actions.create_commitment(args).ok);assert.equal(actions.create_commitment(args).ok,false)
 const item=store.entries[0],move={id:item.id,date:day,start:'17:00',end:'17:45',expectedVersion:store.version}
 assert.equal(actions.move_commitment(move).ok,false);item.shared=true
 assert.ok(actions.move_commitment(move).ok);assert.equal(item.start,'17:00');assert.ok(undoAgent());assert.equal(store.entries[0].start,'15:00')
})

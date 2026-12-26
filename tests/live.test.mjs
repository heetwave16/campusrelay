import test from 'node:test'
import assert from 'node:assert/strict'
import {CampusStore,courseList,personalBrief,slots,calendarText,parseCalendar} from '../dist/core.js'
import {relayMessages,ingestRelay,createActivity} from '../dist/live.js'
import {TraceBus} from '../dist/runtime/trace.js'

const today='2030-12-31'
test('relay runs calendar, extraction, validation, course, conflict, ranking and slot engines',()=>{
 const store=new CampusStore([])
 const brief=()=>personalBrief(store.entries,store.plan,today,['Python'])
 const slot=()=>slots(brief().timeline,today)[0]
 const messages=relayMessages(today,slot())
 const ingest=i=>ingestRelay(store,messages[i],today)
 assert.equal(slot().start,'09:00')
 assert.equal(ingest(0).category,'Schedule')
 assert.equal(slot().start,'10:00')
 const seminar=ingest(1)
 assert.equal(slot().start,'10:30')
 assert.equal(brief().clashes.length,1)
 assert.equal(brief().clashes[0].overlapStart,'09:30')
 assert.equal(brief().clashes[0].overlapEnd,'10:00')
 assert.equal(ingest(2).category,'Academic')
 assert.equal(courseList(store.entries)[0].items.length,3)
 const match=ingest(3)
 assert.equal(match.category,'Opportunity')
 assert.equal(match.date,'2031-01-02')
 assert.ok(brief().ranked.includes(match))
 assert.equal(parseCalendar(calendarText(brief().timeline)).out.length,4)
 assert.ok(store.entries.every(e=>e.shared===false))
 assert.equal(ingest(1),null)
 store.remove(seminar.id)
 assert.equal(brief().clashes.length,0)
 assert.equal(slot().start,'10:00')
})
test('late arrival uses tomorrow and malformed input does not mutate the store',()=>{
 const store=new CampusStore([])
 const events=relayMessages(today,undefined)
 assert.throws(()=>ingestRelay(store,{channel:'Calendar',raw:''},today))
 assert.equal(store.entries.length,0)
 assert.equal(ingestRelay(store,events[0],today).date,'2031-01-01')
})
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

test('dashboard subscription reflects each arrival and removes only relay items',async t=>{
 const nodes={},events={},updates=[]
 globalThis.window={scrollTo(){}}
 globalThis.document={
  getElementById(id){return nodes[id]??={innerHTML:'',textContent:'',showModal(){this.open=true},close(){this.open=false}}},
  addEventListener(name,fn){events[name]=fn},querySelector(selector){return this.getElementById(selector.slice(1))},
  dispatchEvent(event){events[event.type]?.();updates.push(nodes.screen.innerHTML)}
 }
 t.mock.method(globalThis,'setTimeout',fn=>{queueMicrotask(fn);return 0})
 const {store}=await import('../dist/board.js')
 const personal=store.add({title:'Personal',source:'Notebook',detail:'',category:'Resource'}).entry
 await import('../dist/app.js')
 const click=action=>events.click({target:{closest:()=>({dataset:{do:action}})}})
 await click('relayInfo')
 assert.equal(store.entries.length,1)
 await click('relayRun')
 assert.equal(updates.length,4)
 assert.match(updates[0],/Portfolio review/)
 assert.match(updates[1],/30 min overlap/)
 assert.match(updates[2],/field journal/)
 assert.match(updates[3],/Accessible maps/)
 await click('relayRemove');await click('relayConfirm')
 assert.deepEqual(store.entries,[personal]);assert.deepEqual(store.plan,[])
})

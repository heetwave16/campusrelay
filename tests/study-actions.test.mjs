import test from 'node:test'
import assert from 'node:assert/strict'
import {store,prefs,day,restore,readPlan} from '../dist/board.js'
import {planWeek,approveWeek} from '../dist/adaptive.js'
import {registerActions} from '../dist/site-actions.js'
import {shift} from '../dist/core.js'

const actions={}
registerActions({register:d=>actions[d.name]=d.execute})
const book=actions.schedule_study_block,tomorrow=shift(day,1)
const data=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
test.beforeEach(()=>{
 store.entries=[]
 store.plan=[]
 store.version++
 Object.assign(prefs,{studyStart:'07:00',studyEnd:'08:00'})
})
test.afterEach(()=>{delete globalThis.window;delete globalThis.__campusUi})
function add(fields,shared=true,save=false){
 const entry=store.add({title:'CS 301 assessment',date:tomorrow,category:'Academic',source:'Classroom',detail:'',...fields}).entry
 entry.shared=shared
 if(save)store.save(entry.id,store.version)
 return entry
}
function busy(date,start,end){
 return add({title:'Private appointment',category:'Schedule',date,start,end},false,true)
}

test('automatic booking respects real availability, early hours, deadline order and reload',async()=>{
 busy(day,'07:00','08:00')
 const hidden=busy(tomorrow,'07:00','07:15')
 add({dueTime:'08:00'})
 const target=add({dueTime:'08:00',title:'Shorter quiz',detail:'',start:'07:55',end:'08:30'})
 const result=await book({durationMinutes:40})
 assert.equal(result.ok,true)
 assert.equal(result.durable,true)
 assert.deepEqual(result.slot,{date:tomorrow,start:'07:15',end:'07:55'})
 assert.equal(result.deadlineTitle,target.title)
 assert.ok(!JSON.stringify(result).includes(hidden.id))
 const copy=restore(JSON.parse(data.get('campusrelay-v3')))
 assert.equal(copy.entries.find(e=>e.id===result.entry.id).studyFor,target.id)
 const [row]=planWeek(copy,prefs).filter(r=>r.taskId===target.id)
 assert.equal(row.blockId,result.entry.id)
 assert.equal(row.state,'saved')
 assert.equal(actions.read_plan().studyDraft.find(r=>r.deadlineId===target.id).state,'saved')
})

test('explicit bookings reject invalid, incomplete, late or occupied slots before proposal',async()=>{
 const target=add({dueTime:'07:45'})
 const wrong=busy(tomorrow,'07:00','07:15')
 wrong.shared=true
 const before=structuredClone(store.entries)
 globalThis.window={}
 globalThis.__campusUi={propose:()=>assert.fail('invalid proposal')}
 const valid={date:tomorrow,start:'07:15',durationMinutes:30,deadlineId:target.id}
 for(const overrides of [
  {date:''},{start:''},{start:'06:59'},{date:shift(day,-1)},{date:'2000-04-31'},
  {durationMinutes:0},{durationMinutes:30.5},{durationMinutes:31},{deadlineId:wrong.id},
  {start:'07:14'},{date:shift(day,2)},{expectedVersion:store.version-1}
 ])assert.equal((await book({...valid,...overrides})).ok,false,JSON.stringify(overrides))
 assert.deepEqual(store.entries,before)
})

test('a changed window, hidden deadline or aborted approval cannot commit the original proposal',async()=>{
 const target=add({dueTime:'07:45'})
 const request={deadlineId:target.id,date:tomorrow,start:'07:00'}
 globalThis.window={}
 const controller=new AbortController()
 for(const mutate of [
  ()=>{prefs.studyStart='10:00';prefs.studyEnd='13:00'},
  ()=>{target.shared=false},
  ()=>controller.abort()
 ]){
  target.shared=true
  Object.assign(prefs,{studyStart:'07:00',studyEnd:'08:00'})
  let asked=false
  globalThis.__campusUi={propose:(item,name)=>{asked=true;assert.equal(name,'schedule_study_block');assert.equal(item.start,request.start);mutate();return true}}
  assert.equal((await book(request,{signal:controller.signal})).ok,false)
  assert.ok(asked)
  assert.equal(store.plan.length,0)
  assert.equal(store.entries.length,1)
 }
})

test('shared draft reports blocked deadlines beyond eight rows without private timing effects',()=>{
 const target=add({effort:450,dueTime:'09:00'})
 add({category:'Schedule',title:'Shared class',date:day,start:'09:00',end:'15:00'},true,true)
 const now=new Date(day+'T08:30:00')
 const rows=planWeek({entries:store.entries,plan:store.plan},{},now)
 assert.equal(rows.filter(r=>r.state==='blocked').length,4)
 const before=actions.read_plan()
 const blocked=planWeek(store).filter(r=>r.state==='blocked')
 assert.equal(before.blockedCount,blocked.length)
 assert.equal(before.blockedRisks[0].deadlineId,target.id)
 assert.equal(before.studyDraft.length,8)
 assert.ok(before.studyDraft.every(r=>r.state))
 assert.equal(before.truncated,true)
 const hidden=busy(day,'15:00','20:00')
 Object.assign(prefs,{studyStart:'17:05',studyEnd:'22:00'})
 const after=actions.read_plan()
 assert.deepEqual(after.studyDraft,before.studyDraft)
 assert.deepEqual(after.blockedRisks,before.blockedRisks)
 for(const text of [hidden.id,hidden.title,'17:05'])assert.ok(!JSON.stringify(after).includes(text))
})

test('shared blocks stay fixed when conflicted, never receive private steps or reveal hidden links',async()=>{
 const target=add({effort:90,steps:['Private first task','Private second task']})
 const result=await book({date:tomorrow,start:'07:00',deadlineId:target.id})
 assert.equal(result.ok,true)
 const block=store.entries.find(e=>e.id===result.entry.id)
 const original=structuredClone(block)
 const now=new Date(day+'T06:00:00')
 assert.ok(approveWeek(store,prefs,planWeek(store,prefs,now),now))
 assert.deepEqual(store.entries.find(e=>e.id===block.id),original)
 busy(tomorrow,'07:00','07:15')
 const row=planWeek(store,prefs,now).find(r=>r.blockId===block.id)
 assert.equal(row.state,'blocked')
 store.entries.find(e=>e.id===target.id).shared=false
 assert.ok(!JSON.stringify(readPlan()).includes(target.id))
 const restored=restore(store)
 assert.equal(restored.entries.find(e=>e.id===block.id).studyFor,undefined)
})

test('automatic selection skips past cutoffs and a new conflict invalidates pending approval',async()=>{
 const expired=add({date:day,dueTime:'00:00'})
 const target=add({dueTime:'07:45'})
 busy(day,'07:00','08:00')
 assert.equal((await book({deadlineId:expired.id})).ok,false)
 let asked=false
 globalThis.window={}
 globalThis.__campusUi={propose:item=>{
  asked=true
  assert.equal(item.date,tomorrow)
  assert.ok(item.title.includes(target.title))
  busy(tomorrow,'07:00','08:00')
  return true
 }}
 assert.equal((await book()).ok,false)
 assert.equal(asked,true)
 assert.equal(store.entries.some(e=>e.studyFor),false)
})

test('agent import routes recurring changes to manual review without duplicating private records',async()=>{
 const master='BEGIN:VEVENT\nUID:lab\nSUMMARY:Lab\nDTSTART:20310423T090000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;COUNT=2\nEND:VEVENT\n'
 const importIcs=content=>actions.import_external_feed({feedType:'ics_text',content})
 assert.ok((await importIcs(master)).ok)
 const before=structuredClone(store.entries)
 for(const change of ['STATUS:CANCELLED','DTSTART:20310424T130000\nDURATION:PT1H']){
  const result=await importIcs(master+'BEGIN:VEVENT\nUID:lab\nRECURRENCE-ID:20310423T090000\n'+change+'\nEND:VEVENT')
  assert.equal(result.ok,false)
  assert.match(result.reason,/Sources/)
  assert.deepEqual(store.entries,before)
 }
})

test('a fresh agent calendar import respects exclusions without requiring an existing calendar',async()=>{
 const content='BEGIN:VEVENT\nUID:newlab\nSUMMARY:Lab\nDTSTART:20310423T090000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;COUNT=2\nEXDATE:20310430T090000\nEND:VEVENT'
 const result=await actions.import_external_feed({feedType:'ics_text',content})
 assert.equal(result.importedCount,1)
 assert.deepEqual(store.entries.map(e=>e.date),['2031-04-23'])
})

test('agent distinguishes completed, proposed, reserved and overdue work without reading private progress',()=>{
 const task=add({effort:90,dueTime:'12:00'})
 const old=add({title:'Past essay',date:shift(day,-1)})
 add({title:'Hidden extension',date:shift(day,-1)},false)
 const session=(start,end,done,shared)=>Object.assign(
  add({category:'Schedule',source:'Personal planner',title:'Focus',tags:['Study block'],start,end},shared,true),
  {studyFor:task.id,done})
 session('09:00','09:30',true,true)
 session('09:30','10:00',false,true)
 const hidden=session('10:00','10:30',false,false)
 const result=actions.read_plan()
 assert.equal(result.pastDueUnconfirmed[0].deadlineId,old.id)
 assert.equal(result.pastDueUnconfirmed.length,1)
 assert.equal(result.studyProgress.length,1)
 const progress=result.studyProgress[0]
 assert.equal(progress.completedMinutes,30)
 assert.equal(progress.reservedMinutes,30)
 assert.equal(progress.proposedMinutes,30)
 assert.equal(progress.blockedMinutes,0)
 assert.equal(result.nextStudy.durationMinutes,30)
 assert.ok(!JSON.stringify(result).includes(hidden.id))
 assert.doesNotMatch(JSON.stringify(result),/Hidden extension/)
})

test('finished study is not a submission and the default evening cutoff is not an official deadline',()=>{
 const essay=add({title:'Lab report',date:day,dueTime:'00:00',effort:30})
 add({title:'No exact deadline',date:day})
 const prep=add({title:'Preparation',category:'Schedule',date:shift(day,-1),start:'17:00',end:'17:30'},true,true)
 Object.assign(prep,{studyFor:essay.id,done:true})
 const {pastDueUnconfirmed}=actions.read_plan()
 assert.deepEqual(pastDueUnconfirmed.map(r=>[r.deadlineId,r.completedMinutes]),[[essay.id,30]])
})

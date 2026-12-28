import test from 'node:test'
import assert from 'node:assert/strict'
import {CampusStore,conflicts} from '../dist/core.js'
import {planWeek,approveWeek,studyWindow} from '../dist/adaptive.js'
const today='2031-04-23', tomorrow='2031-04-24'
const at=t=>new Date(today+'T'+t+':00')
const task=(title,date=tomorrow)=>({title,date,source:'Student',detail:'',category:'Academic'})
function fixture(){
 const s=new CampusStore()
 s.add(task('Second exam'))
 s.add({...task('First exam',today),dueTime:'12:00'})
 return s
}
function commit(s,when='08:30'){
 const rows=planWeek(s,{},at(when))
 assert.ok(approveWeek(s,{},rows,at(when)))
 return rows
}
test('one approval reserves private study time by deadline while protecting fixed private meetings',()=>{
 const s=fixture()
 const meeting=s.add({...task('Private appointment',today),category:'Schedule',start:'08:00',end:'09:20'}).entry
 s.save(meeting.id,s.version)
 const before=structuredClone(s.entries)
 const rows=planWeek(s,{},at('08:30'))
 assert.deepEqual(s.entries,before)
 assert.deepEqual(rows.map(r=>[r.title,r.date,r.start]),[['First exam',today,'09:30'],['Second exam',tomorrow,'09:00']])
 commit(s)
 assert.ok(s.entries.filter(e=>e.studyFor).every(e=>!e.shared))
 assert.equal(planWeek(s,{},at('08:30')).filter(r=>r.state==='saved').length,2)
 assert.equal(conflicts(s.entries).length,0)
 assert.equal(approveWeek(s,{},rows,at('08:30')),false)
})
test('missed and newly conflicting blocks reflow, completed blocks stay completed',()=>{
 const s=fixture()
 commit(s)
 const first=s.entries.find(e=>e.studyFor)
 const missed=planWeek(s,{},at('09:45'))[0]
 assert.equal(missed.start,'10:00')
 assert.match(missed.reason,/ended/)
 assert.equal(first.start,'09:00')
 const m=s.add({...task('Late lab',today),category:'Schedule',start:'09:00',end:'10:01'}).entry
 s.save(m.id,s.version)
 assert.equal(approveWeek(s,{},[missed],at('09:45')),false)
 const moved=commit(s)[0]
 assert.match(moved.reason,/Late lab/)
 assert.equal(moved.start,'10:15')
 assert.equal(s.entries.filter(e=>e.studyFor).length,2)
 s.entries.find(e=>e.id===first.id).done=true
 assert.equal(planWeek(s,{},at('11:30')).length,1)
})
test('no space, past deadline, updated deadline and stale clicks fail safely',()=>{
 const s=fixture()
 const rows=planWeek(s,{},at('08:30'))
 assert.equal(approveWeek(s,{},rows,at('09:01')),false)
 assert.equal(s.plan.length,0)
 assert.equal(planWeek(s,{},at('11:30'))[0].state,'blocked')
 assert.match(planWeek(s,{},at('12:00'))[0].reason,/passed/)
 commit(s)
 Object.assign(s.entries[0],{date:today,dueTime:'11:30'})
 assert.ok(planWeek(s,{},at('08:30')).some(r=>r.reason.includes('earlier')))
 assert.deepEqual(studyWindow({studyStart:'23:00',studyEnd:'06:00'}),['09:00','20:00'])
})
test('later request keeps other saved blocks stable and respects study hours',()=>{
 const s=fixture()
 commit(s)
 const id=s.entries.find(e=>e.studyFor).id
 const rows=planWeek(s,{},at('08:30'),id)
 assert.equal(rows[0].start,'09:45')
 assert.equal(rows[1].state,'saved')
 assert.equal(planWeek(s,{studyStart:'10:00',studyEnd:'12:00'},at('08:30'))[0].start,'10:00')
})

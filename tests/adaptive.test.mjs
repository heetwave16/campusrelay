import test from 'node:test'
import assert from 'node:assert/strict'
import {CampusStore,conflicts,shift} from '../dist/core.js'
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
test('full days roll over without skipping a later deadline on a partially used day',()=>{
 const s=new CampusStore()
 s.add({...task('Long assignment'),effort:135,dueTime:'09:52'})
 s.add({...task('Last worksheet'),effort:45,dueTime:'10:37'})
 const prefs={studyStart:'09:07',studyEnd:'10:37'}
 const rows=planWeek(s,prefs,at('08:30'))
 assert.deepEqual(rows.map(r=>[r.date,r.start]),[[today,'09:07'],[today,'09:52'],[tomorrow,'09:07'],[tomorrow,'09:52']])
 assert.ok(approveWeek(s,prefs,rows,at('08:30')))
 assert.deepEqual(conflicts(s.entries),[])
})
test('a moved session can overlap its own old time after an earlier task searched the day',()=>{
 const s=new CampusStore()
 const old=s.add(task('Later assignment')).entry
 const session=s.add({...task('Study',today),category:'Schedule',start:'08:45',end:'09:30'}).entry
 session.studyFor=old.id
 s.save(session.id,s.version)
 s.add({...task('Earlier assignment',today),dueTime:'09:45'})
 const rows=planWeek(s,{},at('08:30'))
 assert.deepEqual(rows.map(r=>[r.state,r.start]),[['blocked',undefined],['move','09:00']])
})
test('issue sprints beyond the 60-day horizon stay fixed and cannot extend planning',()=>{
 const s=new CampusStore()
 const sprint=s.add({...task('Sprint',today),category:'Schedule',source:'Personal planner',tags:['Study block'],
  url:'https://github.com/example/repo/issues/1',start:'09:00',end:'09:45'}).entry
 s.save(sprint.id,s.version)
 sprint.sprintUntil=shift(today,61)
 s.add(task('Worksheet',today))
 const rows=planWeek(s,{},at('08:30'))
 assert.deepEqual(rows.map(r=>[r.title,r.start]),[['Worksheet','09:45']])
 sprint.sprintUntil=shift(today,60)
 assert.equal(planWeek(s,{},at('08:30'),sprint.id).find(r=>r.issue).start,'10:30')
})
test('agent week projection excludes private names, IDs and timing effects',async()=>{
 const {registerActions}=await import('../dist/site-actions.js')
 const {store,day}=await import('../dist/board.js')
 const actions={}
 registerActions({register:d=>actions[d.name]=d.execute})
 const date=shift(day,1)
 const entry=store.add(task('Visible assignment',date)).entry
 entry.shared=true
 const before=actions.read_plan().studyDraft
 assert.equal(before[0].title,entry.title)
 const hidden=store.add({...task('Private review',date),category:'Schedule',start:'09:00',end:'20:00'}).entry
 store.save(hidden.id,store.version)
 store.add(task('Private deadline',date))
 const result=actions.get_workspace_state()
 assert.deepEqual(result.studyDraft,before)
 assert.ok(!JSON.stringify(result).includes(hidden.id))
 assert.doesNotMatch(JSON.stringify(result),/Private review|Private deadline/)
})

test('a long or short agent booking counts by minutes towards explicit estimates',()=>{
 for(const [duration,expected] of [[15,2],[45,1],[90,0],[120,0]]){
  const s=new CampusStore()
  const deadline=s.add({...task('Essay'),effort:90}).entry
  const block=s.add({...task('Study',today),category:'Schedule',start:'09:00',end:({15:'09:15',45:'09:45',90:'10:30',120:'11:00'})[duration]}).entry
  Object.assign(block,{shared:true,studyFor:deadline.id})
  s.save(block.id,s.version)
  const draft=planWeek(s,{},at('08:00'))
  assert.equal(draft.filter(r=>r.state==='new').length,expected)
  block.done=true
  assert.equal(planWeek(s,{},at('08:00')).length,expected)
 }
})
test('daily planning and booking avoid a timed exam even before it is pinned',async()=>{
 const {studySlot}=await import('../dist/adaptive.js')
 const s=new CampusStore()
 const exam=s.add({...task('Exam',today),start:'09:00',end:'10:30'}).entry
 const essay=s.add({...task('Essay',today),dueTime:'12:00'}).entry
 const draft=planWeek(s,{},at('08:00'))
 assert.equal(draft.find(r=>r.taskId===essay.id).start,'10:30')
 assert.equal(studySlot(s,{},essay,45,today,'09:15',at('08:00')),null)
 assert.equal(s.plan.includes(exam.id),false)
})

test('recover the exact gap after a lab when rounding would miss the cutoff',()=>{
 const s=new CampusStore()
 const lab=s.add({...task('Lab',today),category:'Schedule',start:'09:00',end:'10:07'}).entry
 s.save(lab.id,s.version)
 s.add({...task('Report',today),effort:90,dueTime:'11:37'})
 const rows=planWeek(s,{},at('08:00'))
 assert.deepEqual(rows.map(r=>[r.start,r.end]),[['10:07','10:52'],['10:52','11:37']])
 assert.ok(approveWeek(s,{},rows,at('08:00')))
 assert.deepEqual(conflicts(s.entries),[])
 assert.equal(planWeek(s,{},at('08:00')).every(r=>r.state==='saved'),true)
})

test('repair keeps the full private booking or reports the missing time',()=>{
 for(const cutoff of ['11:29','11:30']){
  const s=new CampusStore()
  const essay=s.add({...task('Essay',today),effort:90,dueTime:cutoff}).entry
  const session=s.add({...task('Study',today),category:'Schedule',start:'09:00',end:'10:30'}).entry
  Object.assign(session,{shared:false,studyFor:essay.id})
  s.save(session.id,s.version)
  const lab=s.add({...task('Lab',today),category:'Schedule',start:'09:00',end:'10:00'}).entry
  s.save(lab.id,s.version)
  const rows=planWeek(s,{},at('08:00'))
  if(cutoff==='11:29'){
   assert.equal(rows[0].state,'blocked')
   assert.match(rows[0].reason,/90 minutes/)
   assert.equal(approveWeek(s,{},rows,at('08:00')),false)
  }else{
   assert.equal(rows[0].end,'11:30')
   assert.ok(approveWeek(s,{},rows,at('08:00')))
   assert.deepEqual(planWeek(s,{},at('08:00')).map(r=>r.state),['saved'])
  }
 }
})

test('an urgent deadline can use the last 45 minutes after the five-minute lead time',()=>{
 const s=new CampusStore()
 s.add({...task('Revision',today),dueTime:'14:53'})
 const draft=planWeek(s,{},at('14:03'))
 assert.equal(draft[0].start,'14:08')
 assert.equal(approveWeek(s,{},draft,at('14:04')),false)
 assert.equal(planWeek(s,{},at('14:04'))[0].state,'blocked')
})

test('today’s moving start can shift the grid even when the lab aligns with study hours',()=>{
 const s=new CampusStore()
 const lab=s.add({...task('Lab',today),category:'Schedule',start:'09:12',end:'10:07'}).entry
 s.save(lab.id,s.version)
 s.add({...task('Quiz',today),dueTime:'10:52'})
 const rows=planWeek(s,{studyStart:'09:07',studyEnd:'17:07'},at('09:10'))
 assert.deepEqual(rows.map(r=>[r.start,r.end]),[['10:07','10:52']])
})

test('estimated work uses actual minutes and leaves space for another deadline',()=>{
 const s=new CampusStore()
 s.add({...task('Essay',today),effort:60,dueTime:'10:00'})
 s.add({...task('Review',today),effort:20,dueTime:'10:20'})
 const draft=planWeek(s,{},at('08:30'))
 assert.deepEqual(draft.map(r=>[r.start,r.end]),[['09:00','09:45'],['09:45','10:00'],['10:00','10:20']])
 assert.ok(approveWeek(s,{},draft,at('08:30')))
 assert.equal(planWeek(s,{},at('08:30')).every(r=>r.state==='saved'),true)
})

test('three short gaps rescue ninety minutes without moving labs or repeating completed work',()=>{
 const s=new CampusStore()
 const assignment=s.add({...task('Essay',today),effort:90,dueTime:'11:30',steps:['Outline','Draft']}).entry
 for(const [start,end] of [['09:30','10:00'],['10:30','11:00']]){
  const lab=s.add({...task('Studio',today),category:'Schedule',start,end}).entry
  s.save(lab.id,s.version)
 }
 const draft=planWeek(s,{},at('08:30'))
 assert.deepEqual(draft.map(r=>[r.start,r.end]),[['09:00','09:30'],['10:00','10:30'],['11:00','11:30']])
 assert.equal(draft[0].step,'Outline')
 assert.match(draft[2].step,/Draft/)
 assert.ok(draft.every(r=>r.count===3))
 assert.ok(approveWeek(s,{},draft,at('08:30')))
 assert.deepEqual(conflicts(s.entries),[])
 const blocks=s.entries.filter(e=>e.studyFor===assignment.id)
 blocks[0].done=true
 const next=planWeek(s,{},at('09:45'))
 assert.equal(next.length,2)
 assert.ok(next.every(r=>r.state==='saved'))
 assert.match(next.at(-1).step,/Draft/)
})

test('agent and private planner agree on the last exact short slot',async()=>{
 const {studySlot}=await import('../dist/adaptive.js')
 const s=new CampusStore()
 const deadline=s.add({...task('Review',today),effort:30,dueTime:'09:38'}).entry
 const now=at('09:03')
 const [draft]=planWeek(s,{},now)
 const slot={date:today,start:'09:08',end:'09:38'}
 assert.equal(draft.start,slot.start)
 assert.deepEqual(studySlot(s,{},deadline,30,'','',now),slot)
 assert.deepEqual(studySlot(s,{},deadline,30,today,slot.start,now),slot)
 assert.equal(studySlot(s,{},deadline,30,today,'09:07',now),null)
})

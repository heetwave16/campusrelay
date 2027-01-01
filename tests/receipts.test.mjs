import test from 'node:test'
import assert from 'node:assert/strict'
import {ActionRegistry} from '../dist/runtime/actions.js'
import {registerActions} from '../dist/site-actions.js'
import {store,prefs} from '../dist/board.js'
import {shift,iso} from '../dist/core.js'
import * as planner from '../dist/notice.js'

function actions(){
 const registry=new ActionRegistry()
 const refs={}
 registerActions({register:def=>refs[def.name]=registry.register({base:'https://campus.example/',network:'campus_relay'},{...def,timeoutMs:100})})
 return (...calls)=>registry.execute(calls.flatMap(([name,args])=>registry.prepare({kind:'action',action:refs[name],arguments:args})),async()=>true,'batch')
}
const notice=['parse_and_add_notice',{rawText:'Biology seminar '+shift(iso(new Date()),2)+' 09:00–10:30',addToPlan:true}]
test('a rejected action stops subsequent approved writes',async()=>{
 const rows=await actions()(['save_to_plan',{id:'missing',expectedVersion:store.version}],notice)
 assert.deepEqual(rows.map(r=>r.status),['failed','not_started'])
 assert.equal(store.plan.length,0)
})
test('late approval after timeout cannot apply a write',async t=>{
 globalThis.window={}
 let release,signal
 globalThis.__campusUi={propose:(item,name,s)=>{signal=s;return new Promise(resolve=>{release=resolve})}}
 t.after(()=>{delete globalThis.window;delete globalThis.__campusUi})
 const [row]=await actions()(notice)
 assert.equal(row.status,'unknown')
 release(true)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(store.plan.length,0)
 assert.equal(signal.aborted,true)
 globalThis.__campusUi.propose=async()=>false
 assert.equal((await actions()(notice))[0].status,'cancelled')
})
test('empty imports return a reason and course membership stays private',async()=>{
 prefs.courses.push('CS 599')
 const [result]=await actions()(['import_external_feed',{feedType:'slack_json',content:'[]'}])
 assert.equal(result.status,'failed')
 assert.equal(result.result.importedCount,0)
 assert.ok(result.result.reason)
 const [course]=await actions()(['manage_course_tracker',{operation:'query_deadlines',courseCode:'CS 599'}])
 assert.equal(course.result.tracked,false)
})
test('opportunities reserve distinct times around academic drafts, personal hours and private events',()=>{
 const now=new Date('2031-04-23T08:00:00'),date=iso(now)
 const school={id:'a',title:'Paper',category:'Academic',date,dueTime:'11:00',effort:90}
 const busy={id:'b',date,start:'10:30',end:'11:15',shared:false}
 const board={entries:[school,busy],plan:['b']}
 const slots=planner.freeGaps(board,{studyStart:'09:00',studyEnd:'12:00'},now)
 assert.equal(slots.length,3)
 assert.deepEqual(slots[0],{date,start:'11:15',end:'12:00'})
 assert.deepEqual(slots.slice(1).map(x=>[x.date,x.start]),[[shift(date,1),'09:00'],[shift(date,1),'09:45']])
 assert.deepEqual(board.plan,['b'])
})

test('the model cannot run a second write after an earlier website action fails',async()=>{
 const {executeToolCalls}=await import('../dist/runtime/runner.js')
 const registry=new ActionRegistry(),base='https://campus.example/',network='campus_relay'
 const calls=[]
 registerActions({register:def=>{
  if(!['save_to_plan','parse_and_add_notice'].includes(def.name))return
  const ref=registry.register({base,network},def)
  calls.push({name:def.name,entry:{kind:'website',ref,parallelSafe:false},
   args:def.name==='save_to_plan'?{id:'missing',expectedVersion:store.version}:notice[1]})
 }})
 const statuses=[]
 const ctx={actions:registry,isTop:true,baseOrigin:base,network:{name:network},confirmWebsiteActions:async()=>true,
  trace:{start(){},end(){},note:(kind,row)=>{if(kind==='action_receipt')statuses.push(row.status)}},
  manifest:{actions:{agentTools:calls.map(c=>c.name)}}}
 const results=await executeToolCalls(ctx,calls,null,[])
 assert.deepEqual(results.map(r=>JSON.parse(r.content).status),['failed','not_started'])
 assert.deepEqual(statuses,['failed'])
 assert.equal(store.plan.length,0)
})

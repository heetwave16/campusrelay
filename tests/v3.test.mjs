import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {ActionRegistry} from '../dist/runtime/actions.js'
import {AgentNetwork,validateNetwork,filterSlyData,allowedDownstreamSly} from '../dist/runtime/kernel.js'
import {manifestAllowsPeer} from '../dist/runtime/engine.js'
import {RemoteRegistry} from '../dist/runtime/remote.js'
import {consumeRemoteBudget,consumeAgentBudget} from '../dist/runtime/runner.js'
import {registerActions} from '../dist/site-actions.js'
import {store,prefs,day,buildSlyContext,workspaceState} from '../dist/board.js'
import {calendarText,parseEml,extractCourseCode,extractRoom,shift} from '../dist/core.js'
import {createHandler} from '../server.mjs'

function setupRegistry(){
 const registry=new ActionRegistry()
 const refs={}
 registerActions({register:d=>{refs[d.name]=registry.register({base:'https://campus.example/',network:'campus_relay'},d)}})
 return {registry,refs}
}

test('all 15 site actions register with strict schema and proper read/write/irreversible effects',()=>{
 const {registry,refs}=setupRegistry()
 const expected=[
  ['get_workspace_state', 'read'],['sync_external_connector', 'write'],['resolve_schedule_conflict', 'irreversible'],['lock_study_block', 'irreversible'],['adapt_workspace_focus', 'write'],['clear_or_reset_workspace', 'irreversible'],
  ['search_campus','read'],
  ['read_plan','read'],
  ['save_to_plan','irreversible'],
  ['parse_and_add_notice','write'],
  ['detect_and_resolve_conflicts','irreversible'],
  ['schedule_study_block','irreversible'],
  ['manage_course_tracker','write'],
  ['import_external_feed','irreversible'],
  ['adapt_workspace_ui','write']
 ]
 assert.deepEqual(Object.keys(refs).sort(),expected.map(x=>x[0]).sort())
 for(const [name,effect] of expected){
  const entry=registry.entries.get(refs[name])
  assert.equal(entry.effect,effect)
  assert.equal(entry.availability,'local-only')
 }
})

test('parse_and_add_notice, conflict resolution, study block, course tracker, and workspace UI adaptation execute with confirmation',async()=>{
 const prevEntries=store.entries,prevPlan=store.plan,prevCourses=[...prefs.courses]
 store.entries=[];store.plan=[];prefs.courses=[]
 try{
  const {registry,refs}=setupRegistry()
  const confirmCalls=[]
  const confirm=async items=>{confirmCalls.push(items);return true}

  // 1. parse_and_add_notice extracts courseCode, room, date, time, category
  const p1=registry.prepare({kind:'action',action:refs.parse_and_add_notice,arguments:{
   rawText:`CS 301 Lecture moved to ${shift(day,1)} 10:00–11:30 in Room 302`,
   shareWithAI:true,addToPlan:true
  }})
  const [r1]=await registry.execute(p1,confirm,'req-1')
  assert.equal(r1.status,'succeeded')
  assert.equal(r1.result.ok,true)
  assert.equal(r1.result.extracted.courseCode,'CS 301')
  assert.equal(r1.result.extracted.room,'Room 302')
  assert.equal(r1.result.addedToPlan,true)

  // Add second overlapping item to create real conflict
  const p2=registry.prepare({kind:'action',action:refs.parse_and_add_notice,arguments:{
   rawText:`DES 204 Studio Critique on ${shift(day,1)} 11:00–12:00 in Studio 4`,
   shareWithAI:true,addToPlan:true
  }})
  const [r2]=await registry.execute(p2,confirm,'req-2')
  assert.equal(r2.result.ok,true)

  // 2. read_plan sees the 1 overlap
  const [rp]=await registry.execute(registry.prepare({kind:'action',action:refs.read_plan,arguments:{}}),confirm,'req-rp')
  assert.equal(rp.result.conflicts.length,1)

  // 3. detect_and_resolve_conflicts reschedules to next free slot
  const [rc]=await registry.execute(registry.prepare({kind:'action',action:refs.detect_and_resolve_conflicts,arguments:{strategy:'reschedule_next_free'}}),confirm,'req-3')
  assert.equal(rc.result.ok,true)
  assert.equal(rc.result.remainingConflicts.length,0)

  // 4. schedule_study_block books open gap and updates .ics export state
  const [sb]=await registry.execute(registry.prepare({kind:'action',action:refs.schedule_study_block,arguments:{courseCode:'CS 301',durationMinutes:45}}),confirm,'req-4')
  assert.equal(sb.result.ok,true)
  assert.equal(sb.result.icsExportReady,true)
  assert.ok(sb.result.icsHasEvent)

  // 5. manage_course_tracker discovers and queries course deadlines
  const [mc]=await registry.execute(registry.prepare({kind:'action',action:refs.manage_course_tracker,arguments:{operation:'query_deadlines',courseCode:'CS 301'}}),confirm,'req-5')
  assert.equal(mc.result.ok,true)
  assert.ok(mc.result.total>=2)

  // 6. adapt_workspace_ui switches workspace mode
  const [ui]=await registry.execute(registry.prepare({kind:'action',action:refs.adapt_workspace_ui,arguments:{mode:'exam_crunch',reason:'Midterm prep'}}),confirm,'req-6')
  assert.equal(ui.result.ok,true)
  assert.equal(workspaceState.mode,'exam_crunch')
  assert.ok(confirmCalls.length>=4)
 }finally{
  store.entries=prevEntries;store.plan=prevPlan;prefs.courses=prevCourses
  workspaceState.mode='default';workspaceState.reason=''
 }
})

test('import_external_feed parses .ics, .eml, and public GitHub issues cleanly',async t=>{
 const prevEntries=store.entries,prevPlan=store.plan
 store.entries=[];store.plan=[]
 try{
  const {registry,refs}=setupRegistry()
  const ics=calendarText([{id:'ext1',title:'CS 101 Exam',category:'Academic',date:shift(day,2),start:'09:00',end:'10:00',source:'Cal',detail:'Room 101',tags:[]}])
  const [ri]=await registry.execute(registry.prepare({kind:'action',action:refs.import_external_feed,arguments:{feedType:'ics_text',content:ics}}),async()=>true,'imp-1')
  assert.equal(ri.result.importedCount,1)

  const eml=`Subject: MATH 202 Quiz Reminder\nFrom: Prof Ada <ada@univ.edu>\nDate: ${day}T09:00:00Z\n\nQuiz tomorrow at 2:00 PM to 3:00 PM in Hall B.`
  const parsed=parseEml(eml,new Date(day+'T12:00:00'))
  assert.equal(parsed.out.length,1)
  assert.equal(extractCourseCode(parsed.out[0].title),'MATH 202')
  assert.equal(extractRoom(parsed.out[0].detail),'Hall B')

  t.mock.method(globalThis,'fetch',async(url,opts)=>{
   assert.match(String(url),/api\.github\.com\/repos\/mozilla-ai\/otari\/issues/)
   assert.equal(opts.credentials,'omit')
   return {ok:true,json:async()=>[{id:1,number:42,title:'Good first issue',html_url:'https://github.com/mozilla-ai/otari/issues/42',labels:[{name:'good first issue'}],body:'Help wanted'}]}
  })
  const [rg]=await registry.execute(registry.prepare({kind:'action',action:refs.import_external_feed,arguments:{feedType:'github_issues',repo:'mozilla-ai/otari'}}),async()=>true,'imp-2')
  assert.equal(rg.result.ok,true)
  assert.equal(rg.result.importedCount,1)
 }finally{
  store.entries=prevEntries;store.plan=prevPlan
 }
})

test('links.json binds opportunity_board and sly_data filters private fields across origins',async()=>{
 const links=JSON.parse(await readFile(new URL('../dist/links.json',import.meta.url),'utf8'))
 assert.ok(links.networks.campus_relay.opportunity_board)

 const netJson=JSON.parse(await readFile(new URL('../dist/campus_relay.network.json',import.meta.url),'utf8'))
 const network=new AgentNetwork(netJson,'campus_relay')
 const coord=network.getAgentSpec('campus_coordinator')
 const fullSly=buildSlyContext()
 const forwarded=filterSlyData(fullSly,allowedDownstreamSly(coord))
 assert.ok('interest_tags' in forwarded)
 assert.ok('skill_tags' in forwarded)
 assert.equal('private_schedule' in forwarded,false)
 assert.equal('raw_personal_notices' in forwarded,false)
 assert.equal('private_grades_note' in forwarded,false)
 assert.equal('local_free_slots' in forwarded,false)
})

test('Spec §6 #7 guardrails fail closed on invalid manifest, denied origin, cycle, and over-budget',()=>{
 const bad=new AgentNetwork({tools:[{name:'front',instructions:'x',tools:['missing_agent']}]},'bad')
 assert.ok(validateNetwork(bad).errors.length>0)

 const closedManifest={peer_policy:{mode:'closed'},allowed_peers:['https://allowed.example']}
 assert.equal(manifestAllowsPeer('https://denied.example/net',closedManifest),false)
 assert.equal(manifestAllowsPeer('https://allowed.example/net',closedManifest),true)

 const reg=new RemoteRegistry()
 assert.throws(()=>reg.checkCycle(['https://a.example::net'],'https://a.example','net'),{code:'COMPOSITION_CYCLE'})

 const comp={remoteCalls:4,maxRemoteCalls:4,peerCalls:new Map(),maxCallsPerPeer:1,agentCalls:24,maxAgentCalls:24,deadline:Date.now()+60000}
 assert.ok(consumeRemoteBudget(comp,'https://peer.example::board'))
 assert.ok(consumeAgentBudget(comp))
})

test('optional publisher inference proxy fails closed when unconfigured and forwards safely when configured',async()=>{
 const res501={status:200,headers:{},writeHead(n,h){this.status=n;Object.assign(this.headers,h);return this},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(b){this.body=b?.toString()||''}}
 await createHandler(8787,{})({method:'POST',url:'/api/llm/v1/chat/completions',headers:{host:'127.0.0.1:8787'},async *[Symbol.asyncIterator](){yield Buffer.from('{}')}},res501)
 assert.equal(res501.status,501)

 const temporaryKey=crypto.randomUUID()
 const resOk={status:200,headers:{},writeHead(n,h){this.status=n;Object.assign(this.headers,h);return this},setHeader(k,v){this.headers[k.toLowerCase()]=v},write(c){this.body=(this.body||'')+c.toString()},end(b){if(b)this.body=(this.body||'')+b.toString()}}
 await createHandler(8787,{PUBLISHER_INFERENCE_URL:'https://router.example/v1',PUBLISHER_INFERENCE_KEY:temporaryKey},async(u,opts)=>{
  assert.equal(u,'https://router.example/v1/chat/completions')
  assert.equal(opts.headers.Authorization,'Bearer '+temporaryKey)
  return new Response('{"id":"ok"}',{status:200,headers:{'Content-Type':'application/json'}})
 })({method:'POST',url:'/api/llm/v1/chat/completions',headers:{host:'127.0.0.1:8787'},async *[Symbol.asyncIterator](){yield Buffer.from('{"model":"test"}')}},resOk)
 assert.equal(resOk.status,200)
 assert.ok(!resOk.body.includes(temporaryKey))
})

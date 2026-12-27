import test from 'node:test'
import assert from 'node:assert/strict'
import {protect,checkRequest} from '../dist/boundary.js'
import {day,store,publicTags} from '../dist/board.js'
import {shift} from '../dist/core.js'
import {registerActions} from '../dist/site-actions.js'

test('exact one-use peer consent precedes resolution and restricts the actual envelope',async()=>{
 const ref='https://board.example/opportunity_board'
 let contacts=0,cards=0,payload,allow=false
 const engine={actions:{execute(){}},askVisitor:fn=>fn(),requestConsent(){},slyData:{interest_tags:['Python','student@example.com'],private_schedule:['lab']},
 resolveRemote:async()=>{contacts++;return {invoke:async req=>{payload=req;return {result:{text:''}}}}}}
 protect(engine,ref,async()=>{cards++;return allow?'allow':'decline'},()=>{})
 const info={kind:'network',peerOrigin:'board.example',requestText:'Python | good first issue'}
 assert.equal(await engine.requestConsent({...info,requestText:'Python | good first issue\nGPA 4'}),'decline')
 assert.equal(cards,0)
 assert.equal(await engine.requestConsent(info),'decline')
 await assert.rejects(engine.resolveRemote(ref))
 assert.equal(contacts,0)
 allow=true
 await engine.requestConsent(info)
 const session=await engine.resolveRemote(ref)
 const req={user_message:{text:info.requestText,type:1},sly_data:engine.slyData}
 await session.invoke(req)
 assert.deepEqual(payload.sly_data,{interest_tags:['Python'],skill_tags:[]})
 await assert.rejects(session.invoke(req))
 await assert.rejects(engine.resolveRemote(ref))
 assert.deepEqual(publicTags(['CS 301','python','freeform']),['Python'])
})

test('canary accepted only on selected router authorization, never peer or action input',()=>{
 const key='canary-test-only',router='https://router.example/v1',peer='https://peer.example'
 const check=url=>checkRequest(new Request(url,{headers:{Authorization:'Bearer '+key}}),key,router,peer)
 assert.equal(check(router+'/chat/completions'),'router')
 for(const url of [peer+'/agent-manifest.json',router+'/wrong','https://other.example/'])assert.throws(()=>check(url))
 const engine={byokKey:key,actions:{execute(){assert.fail()}},requestConsent(){},resolveRemote(){}}
 protect(engine,'')
 assert.throws(()=>engine.actions.execute([{args:{content:key}}]),/Credential/)
})

test('private receipts omit records and study writes reject occupied, missing or expired windows',async()=>{
 const actions={}
 registerActions({register:d=>actions[d.name]=d.execute})
 const date=shift(day,1)
 const r=await actions.parse_and_add_notice({rawText:'CS 301 Secret lecture '+date+' 10:00–11:30 in Room 302',addToPlan:true})
 assert.equal(r.addedToPlan,true)
 assert.ok(!JSON.stringify(r).includes('Secret'))
 const imp=await actions.import_external_feed({feedType:'slack_json',content:JSON.stringify([{text:'Secret meeting tomorrow at 11 AM'}])})
 assert.equal(imp.importedCount,1)
 assert.deepEqual(imp.imported,[])
 const due=await actions.parse_and_add_notice({rawText:'CS 302 exam '+date+' 12:00–13:30 in Room 303',shareWithAI:true})
 const count=store.entries.length
 for(const opts of [{date,start:'10:30'},{date,start:'11:45',deadlineId:due.entry.id},{date:shift(day,-1),start:'11:00'},{deadlineId:'missing'}])
  assert.equal((await actions.schedule_study_block(opts)).ok,false)
 assert.equal(store.entries.length,count)
})

test('single-time due notice blocks later sessions even after time review normalization',async()=>{
 const actions={}
 registerActions({register:d=>actions[d.name]=d.execute})
 const date=shift(day,3)
 const due=await actions.parse_and_add_notice({rawText:'CS 402 assignment due '+date+' at 10:00 AM',shareWithAI:true})
 assert.equal((await actions.schedule_study_block({date,start:'09:30',deadlineId:due.entry.id})).ok,false)
})

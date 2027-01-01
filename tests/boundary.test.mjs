import test from 'node:test'
import assert from 'node:assert/strict'
import {protect,checkRequest} from '../dist/boundary.js'
import {day,store,publicTags} from '../dist/board.js'
import {shift} from '../dist/core.js'
import {registerActions} from '../dist/site-actions.js'
import {ActionRegistry} from '../dist/runtime/actions.js'
import {dispatchToolCall} from '../dist/runtime/runner.js'
import {registerActions as bridgeActions} from '../docs/bridge/bridge-actions.js'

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

function boardFixture({invoke,respond}={}){
 const base='https://board.example',network='opportunity_board',ref=base+'/'+network
 const language='Python',label='help wanted',requestText=language+' | '+label
 const issue={title:'Fix docs',label,repository:'test/project',number:4,url:'https://github.com/test/project/issues/4',updatedAt:'2026-01-01T00:00:00.000Z'}
 const actions=new ActionRegistry(),calls=[],shown=[],traces=[]
 let action
 bridgeActions({register:def=>{
   action=actions.register({base,network},def,async(args,{slyData})=>{
     calls.push({args,slyData})
     return respond?respond(issue):{ok:true,records:[issue],language,label}
   })
 }})
 const trace={start:()=>({}),end:(_,data)=>traces.push(data.status),note:()=>{}}
 const ctx={actions,trace,network:{name:network},manifest:{actions:{agentTools:['search_board']}},baseOrigin:base,isTop:false}
 const search=args=>dispatchToolCall(ctx,{kind:'website',ref:action},args)
 const engine={actions,trace,slyData:{},askVisitor:fn=>fn(),requestConsent(){},resolveRemote:async()=>({
   invoke:async()=>{
     await invoke?.(search)
     return {result:{text:'Invented result https://github.com/fake/project/issues/9',presentation:{components:[{}]}},slyData:{extra:true}}
   }
 })}
 protect(engine,ref,async()=>'allow',value=>shown.push(value))
 const authorize=async(direct=false)=>{
   assert.equal(await engine.requestConsent({kind:'network',peerOrigin:'board.example',requestText,direct}),'allow')
   return engine.resolveRemote(ref)
 }
 const ask=async()=> (await authorize()).invoke({user_message:{type:1,text:requestText}})
 return {ask,authorize,search,calls,shown,traces,issue,expected:{args:{language,label},slyData:{}}}
}

test('only the approved filters reach the bridge, once, even for overlapping calls',async()=>{
 const fixture=boardFixture({invoke:async search=>{
   await assert.rejects(search({language:'Ruby'}),/Consent/)
   await assert.rejects(search({label:'good first issue'}),/Consent/)
   // Omitted optional fields must resolve to the consented language and label.
   const first=search({})
   await assert.rejects(search({}),/Consent/)
   await first
 }})
 await assert.rejects(fixture.search({}),/Consent/)
 const response=await fixture.ask()
 await assert.rejects(fixture.search({}),/Consent/)
 assert.deepEqual(fixture.calls,[fixture.expected])
 assert.deepEqual(fixture.shown[0].records,[fixture.issue])
 assert.deepEqual(response,{result:{text:JSON.stringify(fixture.shown[0])},slyData:{}})
 assert.doesNotMatch(JSON.stringify(response),/fake|Invented/)
})

test('direct and agent searches share the same validated records, private metadata stays out',async()=>{
 const f=boardFixture({invoke:search=>search({language:'Python',label:'help wanted'}),respond:issue=>({
   ok:true,language:'Python',label:issue.label,records:[
     {...issue,unrelated:'sentinel'},issue,{...issue,url:'https://github.com/../project/issues/4',repository:'../project'},
     {...issue,url:'https://github.com/test/project/issues/11'}, {...issue,url:'https://example.org/test/project/issues/4'}
   ]
 })})
 const direct=await f.authorize(true)
 const result=await direct.search()
 await assert.rejects(direct.search(),/consent/i)
 await f.ask()
 assert.deepEqual(f.shown,[result,result])
 assert.deepEqual(f.calls,[f.expected,f.expected])
 assert.equal(result.partial,true)
 assert.deepEqual(result.records,[f.issue])
 assert.deepEqual(f.traces,['ok','ok'])
})

test('a missing, failed or mismatched receipt cannot produce planning suggestions',async()=>{
 for(const options of [
   {},
   {invoke:search=>search({}),respond:()=>({ok:false,error:'sentinel'})},
   {invoke:search=>search({}),respond:issue=>({ok:true,language:'Rust',label:issue.label,records:[issue]})}
 ]){
   const f=boardFixture(options)
   const result=await f.ask()
   assert.equal(f.shown[0].ok,false)
   assert.deepEqual(f.shown[0].records,[])
   assert.doesNotMatch(result.result.text,/fake|sentinel|github\.com/)
   if(f.calls.length)assert.deepEqual(f.traces,['failed'])
 }
})

test('a peer interrupted after the read preserves verified results and closes its approval',async()=>{
 const f=boardFixture({invoke:async search=>{
   const row=await search({})
   row.result.records[0].title='Changed after search'
   throw Error('Final model call interrupted')
 }})
 await assert.rejects(f.ask(),/interrupted/)
 assert.deepEqual(f.shown[0].records,[f.issue])
 await assert.rejects(f.search({}),/Consent/)
 assert.equal(f.calls.length,1)
})

test('workspace trace distinguishes transport uncertainty, refusal and unsaved changes',async()=>{
 const seen=[]
 const engine={actions:{execute:async(_,rows)=>rows},requestConsent(){},resolveRemote(){},
   trace:{start:()=>({}),end:(_,data)=>seen.push(data.status)}}
 protect(engine,'')
 for(const rows of [null,[{status:'unknown'}],[{status:'cancelled'}],[{status:'succeeded',result:{ok:false}}],
   [{status:'succeeded',result:{ok:true,durable:false}}],[{status:'succeeded',result:{ok:true}}]])
   await engine.actions.execute([{entry:{name:'save_to_plan'}}],rows)
 assert.deepEqual(seen,['declined','unknown','declined','failed','failed','ok'])
})

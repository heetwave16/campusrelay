import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {canUseByokCookie} from '../dist/runtime/byok.js'
test('saved notices persist, a stale tab cannot overwrite newer data',async()=>{
 const data=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 const a=await import('../dist/board.js?a'),b=await import('../dist/board.js?b')
 const entry=a.store.add({title:'Private',source:'Test',detail:'',category:'Resource',providerId:'Drive:test'}).entry
 assert.equal(a.persist(),true)
 assert.equal(b.persist(),false)
 const c=await import('../dist/board.js?c')
 assert.equal(c.store.entries[0].providerId,entry.providerId)
 assert.equal(c.shared().length,0)
})
test('no connector credentials are mirrored into model cookies',()=>{
 globalThis.location={hostname:'127.0.0.1'}
 assert.equal(canUseByokCookie(),false)
})
test('network routing matches the configured peer and peer action policies are closed',async()=>{
 const read=async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8'))
 const main=await read('../dist/agent-manifest.json')
 const links=await read('../dist/links.json')
 const ref=new URL(links.networks.campus_relay.opportunity_board)
 assert.ok(ref.pathname.endsWith('/opportunity_board'))
 assert.ok(ref.protocol==='https:'||['127.0.0.1','localhost'].includes(ref.hostname))
 assert.deepEqual(main.allowed_peers,[ref.origin,'https://deadline-desk-agent.pages.dev'])
 assert.equal(new Set(main.allowed_peers).size,2)
 assert.deepEqual(main.peer_policy.deny_origins,[])
 assert.equal(main.peer_policy.mode,'closed')
 const peer=await read('../docs/agent-manifest.json')
 assert.deepEqual(peer.allowed_peers,[])
 assert.equal(peer.peer_policy.mode,'closed')
})
test('live storage refresh preserves private links, clock preferences and stale version checks',async()=>{
 const data=new Map(),handlers={}
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 globalThis.window={addEventListener:(name,f)=>handlers[name]=f,setInterval(){}}
 globalThis.document={querySelector(){return null},addEventListener(){},dispatchEvent(){}}
 try{
  const a=await import('../dist/board.js?writer')
  const b=await import('../dist/board.js?reader')
  const task=a.store.add({title:'Exam',category:'Academic',source:'Classroom',detail:'',date:'2031-02-20'}).entry
  const study=a.store.add({title:'Study',category:'Schedule',source:'Personal planner',tags:['Study block'],date:'2031-02-19',start:'13:00',end:'13:45',detail:''}).entry
  study.studyFor=task.id
  a.store.save(study.id,a.store.version)
  a.prefs.studyStart='12:30'
  assert.ok(a.persist())
  const old=b.store.version
  handlers.storage({key:'campusrelay-v3'})
  assert.equal(b.prefs.studyStart,'12:30')
  assert.equal(b.store.entries[1].studyFor,task.id)
  assert.equal(b.store.save(task.id,old).ok,false)
  assert.equal(b.shared().length,0)
  assert.ok(b.persist())
 }finally{delete globalThis.window;delete globalThis.document}
})

test('reset requires confirmation, protects newer tabs and erases old settings after reload',async()=>{
 const data=new Map([['campusrelay-v2',JSON.stringify({revision:4,prefs:{estimates:{report:120},studyStart:'07:00',studyEnd:'17:00'}})]])
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}})
 const a=await import('../dist/board.js')
 const b=await import('../dist/board.js?staleReset')
 const {registerActions}=await import('../dist/site-actions.js')
 const actions={}
 registerActions({register:d=>actions[d.name]=d.execute})
 a.setWorkspaceMode('exam_crunch','Private')
 a.setWorkspaceMode('conflict_triage','Conflicting items')
 a.loadDemoScenario()
 const version=a.store.version
 assert.equal(a.prefs.estimates.report,120)
 const original=data.get('campusrelay-v3')
 assert.ok(original)
 assert.equal(b.resetWorkspace().ok,false)
 globalThis.confirm=()=>false
 assert.equal(actions.clear_or_reset_workspace({expectedVersion:version}).ok,false)
 assert.equal(data.get('campusrelay-v3'),original)
 globalThis.confirm=()=>true
 assert.equal(actions.clear_or_reset_workspace({expectedVersion:version}).durable,true)
 delete globalThis.confirm
 assert.equal(a.priorMode,null)
 assert.deepEqual(a.workspaceState,{mode:'default',reason:''})
 assert.equal(data.has('campusrelay-v2'),false)
 const fresh=await import('../dist/board.js?afterReset')
 assert.deepEqual(fresh.store.entries,[])
 assert.deepEqual(fresh.store.plan,[])
 assert.deepEqual(fresh.prefs,{courses:[],interests:[],studyStart:'09:00',studyEnd:'20:00',estimates:{}})
})

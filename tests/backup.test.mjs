import test from 'node:test'
import assert from 'node:assert/strict'

const memory=new Map([['nsweb-byok-profiles-v1','MODEL_SENTINEL']])
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:key=>memory.get(key),setItem:(key,data)=>memory.set(key,data)
}})
const board=await import('../dist/board.js?source')
const task=board.store.add({title:'Essay',source:'Student',category:'Academic',detail:'',date:'2031-04-24',effort:45}).entry
task.shared=true
const session=board.store.add({title:'Study',source:'Personal planner',category:'Schedule',detail:'',date:'2031-04-23',start:'10:00',end:'10:45',tags:['Study block']}).entry
Object.assign(session,{studyFor:task.id,done:true,extra:'SECRET_METADATA'})
board.store.save(session.id,board.store.version)
Object.assign(board.prefs,{courses:['CS 301'],studyStart:'07:00',estimates:{essay:45}})
test('a backup restores a linked completed plan privately across reload without browser secrets',async()=>{
 const raw=board.exportWorkspace()
 assert.doesNotMatch(raw,/MODEL_SENTINEL|SECRET_METADATA/)
 const target=await import('../dist/board.js?target')
 const preview=target.reviewWorkspace(raw)
 assert.equal(target.store.entries.length,0)
 assert.equal(target.applyWorkspace(preview).ok,true)
 assert.equal(target.applyWorkspace(preview).ok,false)
 const copy=await import('../dist/board.js?copy')
 assert.deepEqual(copy.store.plan,[session.id])
 assert.equal(copy.shared().length,0)
 assert.equal(copy.store.entries[1].studyFor,task.id)
 assert.equal(copy.store.entries[1].done,true)
 assert.deepEqual(copy.prefs,board.prefs)
 assert.equal(memory.get('nsweb-byok-profiles-v1'),'MODEL_SENTINEL')
})
test('invalid, duplicate, dangling or malformed records reject the entire import',()=>{
 for(const alter of [b=>b.format='other',b=>b.entries.push(b.entries[0]),b=>b.entries[0].date='2031-02-31',
  b=>b.entries[1].studyFor='missing',b=>b.plan.push('missing'),b=>b.prefs.studyStart='invalid',b=>b.entries[1].url='javascript:invalid']){
  const data=JSON.parse(board.exportWorkspace())
  alter(data)
  assert.throws(()=>board.reviewWorkspace(JSON.stringify(data)))
 }
})
test('restore cannot overwrite a nonempty workspace, stale tab or failed storage write',async()=>{
 const raw=board.exportWorkspace()
 assert.equal(board.applyWorkspace(board.reviewWorkspace(raw)).ok,false)
 memory.delete('campusrelay-v3')
 const target=await import('../dist/board.js?empty')
 const review=target.reviewWorkspace(raw)
 const write=localStorage.setItem
 localStorage.setItem=()=>{throw Error('Quota')}
 assert.equal(target.applyWorkspace(review).ok,false)
 localStorage.setItem=write
 assert.equal(target.store.entries.length,0)
 memory.set('campusrelay-v3','{"revision":99}')
 assert.equal(target.applyWorkspace(review).ok,false)
 assert.equal(target.store.entries.length,0)
 assert.equal(memory.get('campusrelay-v3'),'{"revision":99}')
})
test('a surviving shared study block can be backed up after deleting or reclassifying its deadline',async()=>{
 memory.delete('campusrelay-v3')
 const target=await import('../dist/board.js?orphan')
 const data=JSON.parse(board.exportWorkspace())
 target.store.entries=data.entries
 target.store.plan=data.plan
 const [deadline,block]=data.entries
 deadline.shared=block.shared=true
 for(const mode of ['reclassify','delete']){
  deadline.category='Academic'
  block.studyFor=deadline.id
  if(mode==='reclassify')deadline.category='Resource'
  else target.store.entries.shift()
  assert.ok(target.persist())
  assert.equal(block.studyFor,undefined)
  const copy=JSON.parse(target.exportWorkspace())
  assert.deepEqual(copy.plan,[block.id])
  assert.equal(copy.entries.at(-1).shared,false)
 }
})

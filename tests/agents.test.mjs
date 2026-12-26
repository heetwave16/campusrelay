import {test} from 'node:test'
import assert from 'node:assert/strict'
import {searchBoard} from '../../campusrelay-peer/dist/peer-data.js'
import {registerActions as peer} from '../../campusrelay-peer/dist/bridge/bridge-actions.js'
import {registerActions as local} from '../../campusrelay-peer/dist/site-actions.js'
import {registerActions as campus} from '../dist/site-actions.js'
import {registerActions as bridge} from '../dist/bridge/bridge-actions.js'
import {ActionRegistry} from '../dist/runtime/actions.js'
import {store} from '../dist/board.js'

const issue={state:'open',title:'Fixture',html_url:'https://github.com/test/project/issues/12',labels:[{name:'good first issue'}],updated_at:'2026-01-01T00:00:00Z',body:'Test sentinel'}
const ok=items=>({ok:true,json:async()=>({items})})
function register(create){
  const registry=new ActionRegistry()
  const refs={}
  create({register:d=>{refs[d.name]=registry.register({base:'https://example.org/',network:'test'},d)}})
  return {registry,refs}
}
test('GitHub search sends only public filters and returns validated issue metadata',async()=>{
  const result=await searchBoard({language:'C++'},async(url,opts)=>{
    assert.equal(url.origin,'https://api.github.com')
    assert.equal(url.pathname,'/search/issues')
    assert.equal(url.searchParams.get('q'),'is:issue is:open is:public archived:false no:assignee label:"good first issue" language:C++')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'no-referrer')
    assert.equal(opts.headers.Authorization,undefined)
    return ok([issue,{...issue,state:'closed'},{...issue,assignees:[{}]},{...issue,pull_request:{}},{...issue,labels:[]},{...issue,html_url:'https://github.com.attacker.invalid/a/a/issues/2'}])
  })
  assert.equal(result.ok,true)
  assert.equal(result.records.length,1)
  assert.equal(result.records[0].url,issue.html_url)
  assert.equal(result.records[0].repository,'test/project')
  assert.equal(result.partial,true)
  assert.ok(!JSON.stringify(result).includes('sentinel'))
})
test('unknown filters never leave the browser',async()=>{
  let requests=0
  for(const args of [{query:'private'},{language:'name@school.edu'},{label:'private'}]){
    const result=await searchBoard(args,async()=>{requests++;return ok([])})
    assert.equal(result.ok,false)
  }
  assert.equal(requests,0)
})
test('rate limits, malformed data and failures are distinct from an empty result',async()=>{
  for(const request of [async()=>({status:429}),async()=>{throw Error('test sentinel')},async()=>ok(null)]){
    const result=await searchBoard({},request)
    assert.equal(result.ok,false)
    assert.deepEqual(result.records,[])
    assert.doesNotMatch(result.error,/sentinel/)
  }
  const result=await searchBoard({},async()=>ok([]))
  assert.equal(result.ok,true)
  assert.deepEqual(result.records,[])
})
test('Cognizant runtime executes both search actions and validates their closed schema',async t=>{
  t.mock.method(globalThis,'fetch',async()=>ok([issue]))
  for(const create of [peer,local]){
    const {registry,refs}=register(create)
    const action=refs.search_board
    assert.throws(()=>registry.prepare({kind:'action',action,arguments:{query:'private'}}))
    const plan=registry.prepare({kind:'action',action,arguments:{language:'Python'}})
    assert.equal(plan[0].entry.availability,create===peer?'bridge':'local-only')
    const [receipt]=await registry.execute(plan,async()=>true,'test')
    assert.equal(receipt.result.records[0].url,issue.html_url)
  }
})
test('public campus bridge exposes no user records and local search excludes connector IDs and private records',async()=>{
  const entry={category:'Academic',title:'Hidden fixture',source:'Test',detail:'',providerId:'provider sentinel',url:'https://example.org/page?code=secret'}
  const privateItem=store.add(entry).entry
  const sharedItem=store.add({...entry,title:'Visible fixture',providerId:'second provider sentinel'}).entry
  sharedItem.shared=true
  try{
    for(const create of [bridge,campus]){
      const {registry,refs}=register(create)
      if(create===bridge)assert.deepEqual(Object.keys(refs),['search_campus'])
      const plan=registry.prepare({kind:'action',action:refs.search_campus,arguments:{}})
      const [receipt]=await registry.execute(plan,async()=>true,'test')
      assert.equal(receipt.result.records.length,create===bridge?0:1)
      assert.doesNotMatch(JSON.stringify(receipt.result),/provider sentinel|Hidden fixture|secret/)
    }
  }finally{store.entries=store.entries.filter(e=>e!==privateItem&&e!==sharedItem)}
})

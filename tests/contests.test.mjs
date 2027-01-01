import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contestMatches,findContests} from '../dist/contests.js'
import {CampusStore,iso,shift} from '../dist/core.js'
import {freeGap} from '../dist/notice.js'
import {restore} from '../dist/board.js'
import {planWeek} from '../dist/adaptive.js'

const now=new Date('2031-04-23T08:00:00')
const filters={category:'hackathon',language:'English'}
const listing={...filters,open:true,fee:'free',title:'Student challenge',deadline:'2031-04-26T11:00+05:30',
 checked:'2031-04-01',url:'https://test-event.devpost.com/'}
const result=calls=>({ok:true,count:calls.length,calls,filters})
test('FIXTURE distinguish stale listings from closed, fee-based and unverified destinations',()=>{
 const [r]=contestMatches(result([listing,listing]),now)
 assert.equal(r.stale,true)
 assert.equal(r.until,shift(iso(new Date(listing.deadline)),-1))
 for(const data of [{open:false},{fee:'paid'},{url:'https://example.com/?site=test-event.devpost.com/'},{url:'javascript:alert(1)'},{deadline:'2031-04-20T10:00Z'}])
  assert.deepEqual(contestMatches(result([{...listing,...data}]),now),[])
 for(const data of [{title:'<script>bad</script>'},{checked:'2031-04-31'},{deadline:'2031-04-25'},{language:'other'},{category:'unknown'},{open:'yes'}])
  assert.throws(()=>contestMatches(result([{...listing,...data}]),now))
 assert.throws(()=>contestMatches({...result([listing]),count:2},now))
})
test('FIXTURE independent board needs a closed exact allowlist and consent before any fetch',async()=>{
 const origin='https://deadline-desk-agent.pages.dev',trace={note(){}}
 const manifest={allowed_peers:[origin],peer_policy:{mode:'closed'}}
 let asked=0
 const deny=()=>{asked++;return false}
 for(const overrides of [{allowed_peers:[origin+'.example']},{allowed_peers:origin},{peer_policy:{mode:'open'}},{peer_policy:{mode:'closed',deny_origins:[origin]}}])
  await assert.rejects(findContests({...manifest,...overrides},deny,trace))
 assert.equal(asked,0)
 assert.equal(await findContests(manifest,deny,trace),null)
 assert.equal(asked,1)
})
test('FIXTURE a contest review survives reload and a clash cannot move it beyond the review horizon',()=>{
 const [r]=contestMatches(result([listing]),now)
 const store=new CampusStore()
 const slot=freeGap(store,{},now)
 const e=store.add({...slot,category:'Schedule',title:r.title,source:'Personal planner',detail:'',tags:['Study block'],url:r.url}).entry
 e.sprintUntil=r.until
 store.save(e.id,store.version)
 const saved=restore(JSON.parse(JSON.stringify(store)))
 assert.equal(planWeek(saved,{},now)[0].state,'saved')
 const fixed=saved.add({...slot,category:'Schedule',title:'Lab',source:'Private',detail:''}).entry
 saved.save(fixed.id,saved.version)
 const [move]=planWeek(saved,{},now)
 assert.equal(move.state,'move')
 assert.ok(move.date<=r.until)
 assert.equal(move.issue,r.url)
 assert.equal(move.start,slot.end)
})

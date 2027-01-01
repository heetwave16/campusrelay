import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CampusStore,calendarText,conflicts,extractNotice} from '../dist/core.js'
import {restore} from '../dist/board.js'
const item={title:'Fixture',category:'Academic',date:'2031-02-01',start:'14:00',end:'15:30',source:'Test only',detail:'',tags:[]}
test('fresh profile is empty and previous seeded records are excluded',()=>{
 assert.deepEqual(new CampusStore().snapshot().entries,[])
 const s=restore({entries:[{...item,id:'a1'},{...item,id:'public-agent'},{...item,id:'local-test'}],plan:['local-test','a1']})
 assert.deepEqual(s.plan,['local-test']);assert.equal(s.entries.length,1);assert.equal(s.entries[0].shared,false)
})
test('only real overlaps are flagged, adjacent items allowed',()=>{
 assert.equal(conflicts([item,{...item,start:'15:00',end:'16:00'}])[0].overlapStart,'15:00')
 assert.equal(conflicts([item,{...item,start:'15:30',end:'16:00'}]).length,0)
})
test('versioned write and stable provider deduplication',()=>{
 const s=new CampusStore(),x={...item,providerId:'Calendar:1'},id=s.add(x).entry.id
 assert.equal(s.add(x).ok,false);assert.equal(s.save(id,1).ok,false);assert.equal(s.save('missing',s.version).ok,false)
 assert.ok(s.save(id,s.version).ok);assert.equal(s.snapshot().plan.length,1)
 assert.equal(s.search({query:'fixture'}).length,1)
})
test('imports validate source, link, date, time',()=>{
 for(const patch of [{date:'2026-02-30'},{url:'javascript:alert(1)'},{url:'https://user:pw@example.org'},{source:''},{end:'13:00'}])assert.equal(new CampusStore().add({...item,...patch}).ok,false)
})
test('calendar export contains only supplied items',()=>{assert.doesNotMatch(calendarText([]),/BEGIN:VEVENT/);assert.match(calendarText([item]),/DTSTART:20310201T140000/)})
test('pasted notice extraction keeps original text and missing dates blank',()=>{const a=extractNotice('Open-source hackathon\n2027-01-04 13:00–14:00 https://example.org/info');assert.equal(a.category,'Opportunity');assert.equal(a.date,'2027-01-04');assert.equal(a.start,'13:00');assert.equal(a.end,'14:00');assert.equal(a.source,'example.org');assert.match(a.detail,/Open-source hackathon/);assert.equal(extractNotice('Unscheduled lecture').date,'')})
test('restored records retain only recognized connector labels and modes',()=>{
 const restoreItem=(connector,syncMode)=>restore({entries:[{...item,id:'local-safe',connector,syncMode}]}).entries[0]
 assert.equal(restoreItem('Slack','Local bridge').syncMode,'Local bridge')
 assert.equal(restoreItem('Slack','<unknown>').syncMode,undefined)
 assert.equal(restoreItem('Other','Live API').connector,undefined)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sync} from '../connectors.mjs'
import {extractNotice,slots,personalBrief,parseCalendar,calendarText,validateEntry} from '../dist/core.js'
import {store,shared,readPlan} from '../dist/board.js'
import {registerActions} from '../dist/site-actions.js'
import {registerActions as bridge} from '../dist/bridge/bridge-actions.js'
const record={title:'Fixture',category:'Academic',date:'2030-03-01',start:'11:00',end:'12:00',source:'Test',detail:'',tags:['DSA']}
const now=new Date(2026,11,26,10)
test('weekday, single start, no invented duration',()=>{let e=extractNotice('DSA lab moved to Monday at 3 PM',now);assert.deepEqual([e.date,e.start,e.end],['2026-12-28','15:00','']);assert.ok(validateEntry({...e,source:'Lab'}))})
test('Indian date and meridiem range',()=>{let e=extractNotice('Design workshop on 29 Dec 2026, 2:30 PM to 4 PM',now);assert.deepEqual([e.date,e.start,e.end],['2026-12-29','14:30','16:00'])})
test('tomorrow rolls over year end',()=>assert.equal(extractNotice('tomorrow at 12 PM',new Date(2026,11,31)).date,'2027-01-01'))
test('merge busy blocks before suggesting a window',()=>assert.equal(slots([{date:'x',start:'09:00',end:'11:00'},{date:'x',start:'10:00',end:'12:00'}],'x')[0].start,'12:00'))
test('recently completed items leave the brief',()=>assert.equal(personalBrief([{id:'x',done:true,date:'2026-01-01'}],['x'],'2026-01-01').ranked.length,0))
test('calendar round trip and recurring event safeguards',()=>{let cal=calendarText([record]);assert.equal(parseCalendar(cal).out.length,1);assert.equal(parseCalendar(cal.replace('BEGIN:VEVENT','BEGIN:VEVENT\r\nRRULE:FREQ=WEEKLY;COUNT=3')).out.length,3)})
test('private imports stay outside agent search, plan and bridge',async()=>{let rec=store.add({...record,title:'Private exam',source:'Private'}).entry;store.save(rec.id,store.version);let actions={};registerActions({register:x=>actions[x.name]=x});assert.ok(!JSON.stringify(actions.read_plan.execute()).includes('Private exam'));assert.ok(!JSON.stringify(actions.search_campus.execute({})).includes('Private exam'));assert.equal((await actions.save_to_plan.execute({id:rec.id,expectedVersion:store.version})).ok,false);rec.shared=true;assert.ok(shared().includes(rec));let ref;bridge({register:x=>ref=x});assert.equal(ref.availability,'bridge');assert.ok(!JSON.stringify(ref.execute({})).includes('Private exam'))})
const mock=x=>async url=>({ok:true,json:async()=>typeof x==='function'?x(url):x})
test('empty credentials stop before contact',async()=>await assert.rejects(sync('Gmail',{},()=>assert.fail()),/GOOGLE_ACCESS_TOKEN/))
test('Calendar adapter with fixture',async()=>assert.equal((await sync('Calendar',{GOOGLE_ACCESS_TOKEN:'test'},mock({items:[{summary:'Lab',start:{date:'2026-12-28'},end:{date:'2026-12-29'}}]}))).out[0].title,'Lab'))
test('Gmail adapter with fixture',async()=>assert.equal((await sync('Gmail',{GOOGLE_ACCESS_TOKEN:'test'},mock(url=>url.pathname.endsWith('/messages')?{messages:[{id:'a'}]}:{id:'a',payload:{headers:[{name:'Subject',value:'Assignment'}]}}))).out[0].title,'Assignment'))
test('Slack adapter with fixture',async()=>assert.equal((await sync('Slack',{SLACK_TOKEN:'test',SLACK_CHANNEL:'C1'},mock({ok:true,messages:[{ts:'1798251234.000',text:'Workshop'}]}))).out[0].category,'Opportunity'))
import {courseList,prepareImport} from '../dist/core.js'
test('course combines homework, timetable and resources',()=>assert.deepEqual(courseList(['Academic','Schedule','Resource'].map((category,id)=>({...record,category,id})))[0].items.map(e=>e.id),[0,1,2]))
test('single time remains in review note',()=>{const e=prepareImport({...extractNotice('Seminar tomorrow at 3 PM',now),source:'Department'});assert.equal(validateEntry(e),null);assert.match(e.detail,/15:00/);assert.equal(e.start,'')})
test('reject malformed dates and times from JSON',()=>assert.ok(validateEntry({...record,start:['14:00']})))
test('export neutralizes carriage returns',()=>assert.ok(!calendarText([{...record,title:'Example\rBEGIN:VEVENT'}]).includes('\rBEGIN:VEVENT')))

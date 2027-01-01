import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarText,parseCalendar} from '../dist/core.js'

function inZone(t,zone){
 const old=process.env.TZ
 process.env.TZ=zone
 t.after(()=>{if(old===undefined)delete process.env.TZ;else process.env.TZ=old})
}
const event=body=>'BEGIN:VEVENT\nUID:class1\nSUMMARY:CS 401\n'+body+'\nEND:VEVENT\n'
const ny='DTSTART;VALUE=DATE-TIME;TZID="America/New_York":20260302T090000\nDTEND;TZID=America/New_York:20260302T100000'
const utc='DTSTART:20260302T140000Z\nDTEND:20260302T150000Z'

test('campus time follows source DST and skips excluded sessions without extending COUNT',t=>{
 inZone(t,'UTC')
 const {out,skipped}=parseCalendar(event(ny+'\nRRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4\nEXDATE;TZID=America/New_York:20260309T090000\nEXDATE:20260323T130000Z'))
 assert.equal(skipped,0)
 assert.deepEqual(out.map(e=>[e.providerId,e.start,e.end]),[['ical:class1:2026-03-02','14:00','15:00'],['ical:class1:2026-03-16','13:00','14:00']])
})
test('UTC recurrences stay in UTC and UNTIL compares the exact instant',t=>{
 inZone(t,'America/New_York')
 const {out}=parseCalendar(event(utc+'\nRRULE:FREQ=WEEKLY;UNTIL=20260316T135959Z'))
 assert.deepEqual(out.map(e=>[e.date,e.start]),[['2026-03-02','09:00'],['2026-03-09','10:00']])
})
test('date-only events stay on the source day and duplicates are suppressed',t=>{
 inZone(t,'America/Los_Angeles')
 const file=event('DTSTART;VALUE=DATE:20260309\nDTEND;VALUE=DATE:20260310')
 const {out,skipped}=parseCalendar(file+file)
 assert.deepEqual(out.map(e=>[e.date,e.start,e.end]),[['2026-03-09','','']])
 assert.equal(skipped,1)
})
test('incompatible times, unknown zones, invalid dates and unsupported overrides never invent sessions',t=>{
 inZone(t,'UTC')
 for(const body of [
  'DTSTART;VALUE=DATE:20260309\nDTEND:bad',
  'DTSTART:20260230T090000Z\nDTEND:20260230T100000Z',
  'DTSTART:20260302T090000\nDTEND;TZID=Unknown/Zone:20260302T100000',
  ny.replaceAll('20260302T09','20260308T02').replaceAll('20260302T10','20260308T03'),
  utc+'\nRRULE:FREQ=WEEKLY;BYDAY=XX;COUNT=2',
  utc+'\nRRULE:FREQ=WEEKLY;UNTIL=bad',
  utc+'\nRDATE:20260309T140000Z',
 ])assert.deepEqual(parseCalendar(event(body)),{out:[],skipped:1},body)
 const modified=event(utc+'\nRRULE:FREQ=WEEKLY;COUNT=2')+event(utc+'\nRECURRENCE-ID:20260309T140000Z')
 assert.equal(parseCalendar(modified).out.length,0)
})
test('UTF-8 calendar export folds long lines and round-trips title, room and details',()=>{
 const entry={id:'lecture',date:'2026-03-02',start:'10:00',end:'11:00',title:'CS 123, '+ '科学'.repeat(30),room:'Hall B; 2, 3',detail:'Bring a pen.\nCheck C:\\notes',source:'Faculty'}
 const file=calendarText([entry])
 assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
 const [parsed]=parseCalendar(file).out
 assert.equal(parsed.title,entry.title)
 assert.equal(parsed.room,entry.room)
 assert.equal(parsed.detail,entry.detail+'\nSource: Faculty')
})

test('cancellations, malformed rules and duplicate times cannot create extra sessions',()=>{
 for(const body of ['RRULE:FREQ=WEEKLY;COUNT','RRULE:FREQ=DAILY;COUNT=2;COUNT=3','DTSTART:20260302T143000Z','STATUS:CANCELLED']){
  assert.deepEqual(parseCalendar(event(utc+'\n'+body)),{out:[],skipped:1})
 }
 assert.deepEqual(parseCalendar('BEGIN:VCALENDAR\r\nMETHOD:CANCEL\r\n'+event(utc)+'END:VCALENDAR'),{out:[],skipped:1})
})
test('campus weekdays use source dates even if local dates roll back',t=>{
 inZone(t,'America/Los_Angeles')
 const dates='DTSTART;TZID=Asia/Kolkata:20260302T090000\nDTEND;TZID=Asia/Kolkata:20260302T100000'
 const file=event(dates+'\nRRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=2\nBEGIN:VALARM\nSUMMARY:alarm\nEND:VALARM')
 assert.deepEqual(parseCalendar(file).out.map(e=>[e.title,e.date,e.start,e.end]),[
  ['CS 401','2026-03-01','19:30','20:30'],['CS 401','2026-03-08','20:30','21:30']
 ])
})
test('deadline export preserves midnight, late and date-only cutoffs without adding busy time',()=>{
 for(const dueTime of ['00:00','16:00','23:59','']){
  const entry={id:'local-paper',title:'CS 402 essay',source:'Student',category:'Academic',detail:'',date:'2031-04-24',dueTime}
  const text=calendarText([entry])
  assert.match(text,/TRANSP:TRANSPARENT/)
  assert.doesNotMatch(text,/DTEND:/)
  if(dueTime)assert.ok(text.includes('DTSTART:20310424T'+dueTime.replace(':','')+'00'))
  else assert.match(text,/DTSTART;VALUE=DATE:20310424/)
  const [parsed]=parseCalendar(text).out
  assert.deepEqual([parsed.category,parsed.date,parsed.dueTime,parsed.start,parsed.end],['Academic',entry.date,dueTime,'',''])
 }
})
test('calendar accepts bounded same-day duration and skips inconsistent intervals',()=>{
 const start='DTSTART:20310423T093000\n'
 const file=event(start+'DURATION:PT1H15M\nRRULE:FREQ=DAILY;COUNT=2')
 assert.deepEqual(parseCalendar(file).out.map(e=>[e.start,e.end]),[['09:30','10:45'],['09:30','10:45']])
 for(const d of ['P1W','PT','PT0M','PT15S','PT15H','PT30M\nDTEND:20310423T100000','PT30M\nDURATION:PT1H']){
  assert.equal(parseCalendar(event(start+'DURATION:'+d)).out.length,0)
 }
})
test('linked export adds each active deadline once without including unrelated records or private notes',async()=>{
 const {calendarItems}=await import('../dist/core.js')
 const task={id:'a',title:'Report',category:'Academic',date:'2031-04-25',dueTime:'13:00',detail:'Private sentinel',source:'Private sentinel'}
 const block={id:'b',studyFor:'a',date:'2031-04-24',start:'09:00',end:'09:45',category:'Schedule',source:'Student',title:'Study',detail:''}
 const store={entries:[task,block,{...block,id:'c',done:true},{...task,id:'d',title:'Unrelated'}],plan:['b','c']}
 assert.deepEqual(calendarItems(store),[block])
 const events=calendarItems(store,true)
 assert.equal(events.length,2)
 assert.doesNotMatch(calendarText(events),/Private sentinel|Unrelated/)
 store.plan.push('a')
 assert.equal(calendarItems(store,true).length,2)
 task.done=true
 assert.deepEqual(calendarItems(store,true),[block])
})

test('a scheduled academic event keeps both its meeting and submission cutoff',()=>{
 const meeting={id:'exam',title:'Lab practical',source:'Course',category:'Academic',date:'2031-04-25',start:'09:00',end:'10:30',dueTime:'17:00',detail:''}
 const [restored]=parseCalendar(calendarText([meeting])).out
 for(const k of ['category','date','start','end','dueTime'])assert.equal(restored[k],meeting[k])
})
test('room detection skips relative dates and lab assignments before an actual room',async()=>{
 const {extractRoom}=await import('../dist/core.js')
 assert.equal(extractRoom('Private lab today 09:00–10:00'),'')
 assert.equal(extractRoom('Lab report due tomorrow in Lab 402'),'Lab 402')
 assert.equal(extractRoom('Studio critique in Studio 3B'),'Studio 3B')
 assert.equal(extractRoom('Seminar in Hall B'),'Hall B')
})

test('one moved class and one cancellation keep the original weekly identities across DST',t=>{
 inZone(t,'UTC')
 const master=event(ny+'\nRRULE:FREQ=WEEKLY;COUNT=4')
 const moved=event('RECURRENCE-ID:20260309T130000Z\nDTSTART;TZID=America/New_York:20260310T113000\nDURATION:PT75M\nLOCATION:Lab B')
 const cancelled=event('RECURRENCE-ID;TZID=America/New_York:20260316T090000\nSTATUS:CANCELLED')
 for(const text of [master+moved+cancelled,cancelled+moved+master]){
  const {out,skipped,cancellations}=parseCalendar(text)
  assert.equal(skipped,0)
  assert.deepEqual(out.map(e=>[e.providerId,e.date,e.start,e.end,e.room]),[
   ['ical:class1:2026-03-02','2026-03-02','14:00','15:00',''],
   ['ical:class1:2026-03-09','2026-03-10','15:30','16:45','Lab B'],
   ['ical:class1:2026-03-23','2026-03-23','13:00','14:00','']
  ])
  assert.deepEqual(cancellations,['ical:class1:2026-03-16'])
 }
})
test('ambiguous, orphan and unsupported changes never reserve the old slot',()=>{
 const master=event(utc+'\nRRULE:FREQ=WEEKLY;COUNT=2')
 const id='RECURRENCE-ID:20260309T140000Z'
 const moved=event(id+'\nDTSTART:20260310T100000Z\nDURATION:PT1H')
 for(const text of [moved,master+moved+moved,master+event(id+'\nDTSTART:bad'),master+event(id+'\n'+id+'\nSTATUS:CANCELLED'),
  master+moved.replace('RECURRENCE-ID:','RECURRENCE-ID;RANGE=THISANDFUTURE:')]){
  const r=parseCalendar(text)
  assert.deepEqual(r.out,[])
  assert.ok(r.skipped)
 }
})

test('a later cancellation outside the preview limit cannot hide the first month',t=>{
 inZone(t,'UTC')
 const master=event(utc+'\nRRULE:FREQ=DAILY')
 const later=event('RECURRENCE-ID:20260405T140000Z\nSTATUS:CANCELLED')
 const r=parseCalendar(master+later)
 assert.equal(r.out.length,32)
 assert.equal(r.skipped,1)
 assert.equal(r.cancellations,undefined)
})
test('conflicting masters cannot both schedule and cancel the same slot',()=>{
 const dates=utc+'\nRRULE:FREQ=WEEKLY;COUNT=3'
 for(const text of [event(dates)+event(dates+'\nEXDATE:20260309T140000Z'),event(dates+'\nEXDATE:20260309T140000Z')+event(dates)]){
  const r=parseCalendar(text)
  assert.equal(r.out.length,0)
  assert.equal(r.cancellations,undefined)
  assert.ok(r.skipped)
 }
})

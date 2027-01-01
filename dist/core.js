import {CATEGORIES} from './data.js';
export function safeUrl(str){ if(!str)return ''; try{let u=new URL(str); return !u.username&&!u.password&&['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''} }
export function validateEntry(e){
 if(!e || typeof e.title!=='string'||!e.title.trim()||e.title.length>180||!CATEGORIES.includes(e.category)) return 'Choose a category and provide a title (up to 180 characters).';
 if([e.date,e.start,e.end,e.url].some(v=>v!=null&&typeof v!=='string'))return 'Invalid date, time or link format.';
 if(e.date && (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||Number.isNaN(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date))return 'Enter a valid date.';
 if([e.start,e.end].some(x=>x&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))return 'Enter valid times.';
 if((e.start||e.end)&&(!e.date||!e.start||!e.end||e.end<=e.start))return 'Use a date and a time range with end after start.';
 if(e.dueTime&&(!e.date||typeof e.dueTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.dueTime)))return 'Use a valid date and deadline time.';
 if(typeof e.source!=='string'||!e.source.trim()||e.source.length>160)return 'Name the source so the notice can be verified.';
 if(typeof e.detail!=='string'||e.detail.length>3000)return 'Details must be at most 3,000 characters.';
 if(e.url&&!safeUrl(e.url))return 'Use an HTTP or HTTPS source link.';
 return null;
}
export const scrub=value=>String(value??'').replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\u{e0000}-\u{e007f}]/gu,'')
export function cleanEntry(e,id){
 e={...e,title:scrub(e.title),source:scrub(e.source),detail:scrub(e.detail),tags:Array.isArray(e.tags)?e.tags.map(scrub):[],room:scrub(e.room),courseCode:scrub(e.courseCode)}

 const room=typeof e.room==='string'?e.room.trim().slice(0,80):'';
 const courseCode=typeof e.courseCode==='string'?e.courseCode.trim().slice(0,40):'';
 return {
  id,
  ...(typeof e.providerId==="string"&&e.providerId.length<=1024?{providerId:e.providerId}:{}),
  ...(['Gmail','Calendar','Classroom','Drive','Slack','Outlook','OutlookCalendar','GitHub'].includes(e.connector)&&
      ['Live API','Local file','Local bridge','Connected account','Calendar feed'].includes(e.syncMode)?{connector:e.connector,syncMode:e.syncMode}:{}),
  ...(e.category==='Academic'&&Number.isInteger(e.effort)&&e.effort>0&&e.effort<=1800?{
   effort:e.effort,steps:Array.isArray(e.steps)?e.steps.slice(0,40).map(x=>scrub(x).slice(0,100)):[],
   priority:[1,2,3].includes(e.priority)?e.priority:1
  }:{}),
  category:e.category,
  title:e.title.trim(),
  date:e.date||'',
  dueTime:e.category==='Academic'&&e.date?e.dueTime||'':'',
  start:e.start||'',
  end:e.end||'',
  source:e.source.trim(),
  detail:e.detail.trim(),
  tags:(Array.isArray(e.tags)?e.tags:[]).slice(0,8).map(s=>String(s).slice(0,45)),
  url:safeUrl(e.url),
  ...(room?{room}:{}),
  ...(courseCode?{courseCode}:{})
 };
}
export function conflicts(entries){
 let dated=entries.filter(e=>e.date&&e.start&&e.end);
 let pairs=[];
 for(let i=0;i<dated.length;i++)for(let j=i+1;j<dated.length;j++){let a=dated[i],b=dated[j];if(a.date===b.date&&a.start<b.end&&b.start<a.end)pairs.push({first:a.id,second:b.id,date:a.date,firstTitle:a.title,secondTitle:b.title,overlapStart:a.start>b.start?a.start:b.start,overlapEnd:a.end<b.end?a.end:b.end})}
 return pairs;
}
export class CampusStore{
 constructor(entries=[],plan=[]){this.entries=entries.map(e=>({...e,tags:[...e.tags]}));const ids=new Set(this.entries.map(e=>e.id));this.plan=[...new Set(plan)].filter(id=>ids.has(id));this.version=1}
 search({category='All',query=''}={}){let q=String(query).toLowerCase().trim(),terms=q.split(/\s+/).filter(Boolean);return this.entries.filter(e=>(category==='All'||e.category===category)&&terms.every(t=>[e.title,e.detail,e.category,e.source,e.room||'',e.courseCode||'',...e.tags].join(' ').toLowerCase().includes(t))).map(e=>({...e,saved:this.plan.includes(e.id)}))}
 snapshot(){let saved=this.entries.filter(e=>this.plan.includes(e.id));return {version:this.version,entries:this.search(),plan:saved.map(e=>({...e})),conflicts:conflicts(saved),dataNotice:'Check imported notices against their original sources.'}}
 add(e){let error=validateEntry(e);if(error)return {ok:false,reason:error};if(e.providerId&&this.entries.some(x=>x.providerId===e.providerId))return {ok:false,reason:'Already imported'};let id='local-'+globalThis.crypto.randomUUID();let entry=cleanEntry(e,id);this.entries.push(entry);this.version++;return {ok:true,entry,version:this.version}}
 save(id,expectedVersion){if(expectedVersion!==this.version)return {ok:false,reason:'The plan changed. Read the current plan and retry only on request.'};let e=this.entries.find(x=>x.id===id);if(!e)return {ok:false,reason:'Unknown record ID.'};if(!e.date)return {ok:false,reason:'This resource has no scheduled date.'};if(!this.plan.includes(id)){this.plan.push(id);this.version++}return {ok:true,entry:e,version:this.version,conflicts:this.snapshot().conflicts}}
 remove(id){if(!this.plan.includes(id))return {ok:false,reason:'Item is not in the plan.'};this.plan=this.plan.filter(x=>x!==id);this.version++;return {ok:true,version:this.version}}
}
const escapeIcs=s=>String(s).replace(/\r\n?/g,'\n').replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(';','\\;').replaceAll(',','\\,');
// The normal calendar contains only pinned records. Opting in adds just
// the title and timing of the related deadline, never its private notes.
export function calendarItems(store,includeDeadlines=false){
 const saved=new Set(store.plan)
 const linked=new Set(includeDeadlines?store.entries.filter(e=>saved.has(e.id)&&e.studyFor).map(e=>e.studyFor):[])
 const items=[]
 for(const e of store.entries){
  if(e.done||!e.date)continue
  if(saved.has(e.id))items.push(e)
  else if(e.category==='Academic'&&linked.has(e.id)){
   const {id,title,date,start,end,dueTime,category}=e
   items.push({id,title,date,start,end,dueTime,category,source:'CampusRelay',detail:''})
  }
 }
 return items
}
export function calendarText(entries){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CampusRelay//Student Plan//EN','CALSCALE:GREGORIAN']
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z')
 for(const e of entries){
  if(!/^\d{4}-\d\d-\d\d$/.test(e.date)||[e.start,e.end].some(t=>t&&!/^\d\d:\d\d$/.test(t)))continue
  const ds=e.date.replaceAll('-','')
  lines.push('BEGIN:VEVENT','UID:'+escapeIcs(e.id)+'@campusrelay','DTSTAMP:'+stamp,'SUMMARY:'+escapeIcs(e.title),'DESCRIPTION:'+escapeIcs(e.detail+'\nSource: '+e.source))
  lines.push('CLASS:PRIVATE')
  if(e.room)lines.push('LOCATION:'+escapeIcs(e.room))
  if(e.start&&e.end){
   lines.push('DTSTART:'+ds+'T'+e.start.replace(':','')+'00','DTEND:'+ds+'T'+e.end.replace(':','')+'00')
   if(e.category==='Academic'){
    lines.push('X-CAMPUSRELAY-ACADEMIC:TRUE')
    if(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.dueTime))lines.push('X-CAMPUSRELAY-DUE-TIME:'+e.dueTime)
   }
  }
  else{
   const deadline=e.category==='Academic'
   if(deadline)lines.push('X-CAMPUSRELAY-DEADLINE:TRUE','TRANSP:TRANSPARENT')
   if(deadline&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.dueTime))lines.push('DTSTART:'+ds+'T'+e.dueTime.replace(':','')+'00')
   else lines.push('DTSTART;VALUE=DATE:'+ds)
  }
  lines.push('END:VEVENT')
 }
 // Fold at UTF-8 character boundaries, including the continuation space in the limit.
 const encoder=new TextEncoder()
 return lines.concat('END:VCALENDAR','').map(line=>{
  if(encoder.encode(line).length<=75)return line
  let folded='',size=0
  for(const char of line){
   const code=char.codePointAt(0),bytes=code<128?1:code<2048?2:code<65536?3:4
   if(size+bytes>75){folded+='\r\n ';size=1}
   folded+=char
   size+=bytes
  }
  return folded
 }).join('\r\n')
}

const COURSE_STOPWORDS=new Set(['AM','PM','UTC','GMT','EST','PST','IST','CET','JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC','HTTP','HTTPS','JSON','HTML','RFC','UTF','ROOM','HALL','LAB','BLDG','WEEK','DAY','PAGE']);
export function extractCourseCode(text){
 const matches=String(text||'').matchAll(/\b([A-Z]{2,5})[\s-]?(\d{3,4}[A-Z]?)\b/g);
 for(const m of matches){
  if(COURSE_STOPWORDS.has(m[1]))continue;
  return `${m[1]} ${m[2]}`;
 }
 return '';
}
export function extractRoom(text){
 const rooms=/\b(Room|Rm|Lab|Hall|Bldg|Building|Auditorium|Studio)\s+([A-Z0-9][A-Z0-9.-]{0,16})\b/gi
 for(const [,kind,label] of String(text||'').matchAll(rooms)){
  // Avoid reading "lab today" or "studio critique" as physical locations.
  if(/[0-9]/.test(label)||/^[a-z]$/i.test(label)||/^[A-Z]{2,5}$/.test(label)&&!/^(TODAY|DUE|ON|FOR|AT|IN)$/.test(label))return kind+' '+label
 }
 return ''
}
export function discoverCourseCodes(records=[]){
 const codes=new Set();
 for(const e of records){
  if(e?.done)continue;
  if(e.courseCode)codes.add(e.courseCode);
  const found=extractCourseCode([e.title,e.detail,...(e.tags||[])].join(' '));
  if(found)codes.add(found);
 }
 return [...codes];
}

// Conservative, reviewable extraction of a pasted notice. Unknown fields stay blank.
function initialNotice(raw){
 let text=String(raw||'').trim().slice(0,3000);
 if(!text)return {title:'',category:'Academic',date:'',start:'',end:'',source:'',detail:'',url:'',tags:[],courseCode:'',room:''};
 let title=text.split(/\r?\n/).find(line=>line.trim())?.replace(/^(?:subject|re|fwd)\s*:\s*/i,'').trim().slice(0,180)||'';
 let category=/\b(hackathon|internship|scholarship|workshop|competition|opportunity|recruitment)\b/i.test(text)?'Opportunity':/\b(lecture|timetable|meeting|session|class|reschedule)\b/i.test(text)?'Schedule':/\b(resource|tutorial|documentation|learning materials|syllabus|reading)\b/i.test(text)?'Resource':'Academic';
 let date=text.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0]||'';
 let range=text.match(/\b([01]\d|2[0-3]):([0-5]\d)\s*(?:–|—|-|to)\s*([01]\d|2[0-3]):([0-5]\d)\b/i);
 let url=safeUrl(text.match(/https?:\/\/[^\s<>]+/i)?.[0]?.replace(/[),.]+$/,'')||'');
 let source='';if(url){try{source=new URL(url).hostname}catch{}}
 const courseCode=extractCourseCode(text);
 const room=extractRoom(text);
 const tags=[];
 if(courseCode)tags.push(courseCode);
 if(room)tags.push(room);
 return {title,category,date,start:range?range[1]+':'+range[2]:'',end:range?range[3]+':'+range[4]:'',source,detail:text,url,tags,courseCode,room};
}
export const pad=x=>String(x).padStart(2,'0')
export const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export function shift(date,n){let d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)}
export const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
export const clock=m=>pad(Math.floor(m/60))+':'+pad(m%60)
export function extractNotice(raw,now=new Date()){
 const e=initialNotice(scrub(raw)),s=e.detail.toLowerCase(),today=iso(now)
 const named=s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ ,]*(20\d\d)?\b/)
 const monthFirst=s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:[ ,]+(20\d\d))?\b/)
 const numeric=s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d\d)\b/)
 const days='sunday monday tuesday wednesday thursday friday saturday'.split(' ')
 const day=days.findIndex(x=>new RegExp('\\b'+x+'\\b').test(s))
 const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
 if(!e.date){
 if(named){let m=months.indexOf(named[2])+1;e.date=(named[3]||now.getFullYear())+'-'+pad(m)+'-'+pad(named[1]);if(!named[3]&&e.date<today)e.date=(now.getFullYear()+1)+e.date.slice(4)}
 else if(monthFirst){let m=months.indexOf(monthFirst[1])+1;e.date=(monthFirst[3]||now.getFullYear())+'-'+pad(m)+'-'+pad(monthFirst[2]);if(!monthFirst[3]&&e.date<today)e.date=(now.getFullYear()+1)+e.date.slice(4)}
 else if(numeric)e.date=numeric[3]+'-'+pad(numeric[2])+'-'+pad(numeric[1])
 else if(/\btomorrow\b/.test(s))e.date=shift(today,1)
 else if(/\btoday\b/.test(s))e.date=today
 else if(day>=0)e.date=shift(today,(day-now.getDay()+7)%7||(/\bnext\b/.test(s)?7:0))
 }
 if(e.date&&(isNaN(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date))e.date=''
 const times=[...s.replace(/https?:\/\/\S+/g,'').matchAll(/\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\b/g)].filter(x=>x[2]||x[3]).map(x=>{let h=+x[1];if(x[3]&&(h>12||!h)||h>23)return '';return pad(x[3]?h%12+(x[3]==='pm'?12:0):h)+':'+(x[2]||'00')}).filter(Boolean)
 if(times.length){e.start=times[0];e.end=times[1]||''}
 if(/\b(lab|seminar|tutorial session|critique|lecture)\b/.test(s)&&!/\b(submission|due|deadline|exam|midterm|quiz)\b/.test(s))e.category='Schedule'
 return e
}
export function slots(list,date,length=45,from=540){
 let t=from,options=[]
 for(const e of [...list.filter(x=>x.date===date&&x.start&&x.end),{start:'20:00',end:'20:00'}].sort((a,b)=>a.start.localeCompare(b.start))){
 if(t+length<=Math.min(1200,minutes(e.start)))options.push({date,start:clock(t),end:clock(t+length)})
 t=Math.max(t,minutes(e.end))
 }
 return options
}
export function nextMinute(now=new Date()){
 return Math.ceil((now.getHours()*60+now.getMinutes()+now.getSeconds()/60+now.getMilliseconds()/60000)/15)*15
}
export function findStudySlots(entries,plan,fromDate,length=45,deadlineDate='',daysAhead=7,nowMinutes=540){
 const planned=entries.filter(e=>plan.includes(e.id)&&!e.done&&e.date>=fromDate);
 if(deadlineDate && deadlineDate<fromDate)return []
 const endLimit=deadlineDate&&deadlineDate>=fromDate?deadlineDate:shift(fromDate,daysAhead);
 const found=[];
 for(let i=0;i<=daysAhead;i++){
  const d=shift(fromDate,i);
  if(d>endLimit)break;
  const today=iso(new Date())
  if(d<today)continue
  const startFrom=Math.max(540,i===0?nowMinutes:0,d===today?nextMinute():0)
  for(const slot of slots(planned,d,length,startFrom)){
   found.push(slot);
   if(found.length>=8)return found;
  }
 }
 return found;
}
export function personalBrief(records,plan,today,interests=[]){
 const active=records.filter(e=>!e.done)
 const timeline=active.filter(e=>plan.includes(e.id)&&e.date>=today).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))
 const clashes=conflicts(timeline)
 const weights=e=>(e.date===today?60:e.date&&e.date<today?40:e.date&&e.date<=shift(today,3)?32:0)+(e.category==='Academic'?15:0)+(clashes.some(p=>[p.first,p.second].includes(e.id))?30:0)+interests.filter(i=>i&&[e.title,e.detail,...e.tags].join(' ').toLowerCase().includes(i.toLowerCase())).length*6
 return {timeline,clashes,ranked:active.filter(e=>e.date>=today||e.category==='Academic'||!e.date).sort((a,b)=>weights(b)-weights(a)||a.date.localeCompare(b.date))}
}
export function parseCalendar(text){
 const out=[],seen=new Set(),excludedSeries=new Set(),formats=new Map()
 let skipped=0
 const day=86400000,days=['SU','MO','TU','WE','TH','FR','SA']
 const unescapeText=s=>s.replace(/\\([\\Nn,;])/g,(_,c)=>/[nN]/.test(c)?'\n':c)
 // Use UTC fields as a wall-clock coordinate until the occurrence date is known.
 function stamp(field,value=field?.value){
  const m=value?.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/i)
  if(!m)return null
  const allDay=!m[4],tzid=field.params.match(/;TZID=("[^"]+"|[^;]+)/i)?.[1].replace(/^"|"$/g,'')
  const type=field.params.match(/;VALUE=([^;]+)/i)?.[1].toUpperCase()
  if(/;TZID=/i.test(field.params)&&(!tzid||allDay||m[7]))return null
  if(/;VALUE=/i.test(field.params)&&type!==(allDay?'DATE':'DATE-TIME'))return null
  const raw=m[1]+'-'+m[2]+'-'+m[3]+'T'+(m[4]||'00')+':'+(m[5]||'00')+':'+(m[6]||'00')+'.000Z'
  const wall=Date.parse(raw)
  if(!Number.isFinite(wall)||new Date(wall).toISOString()!==raw)return null
  return {wall,allDay,zone:m[7]?'UTC':tzid||''}
 }
 function instant(stamp,wall=stamp.wall){
  if(stamp.allDay||stamp.zone==='UTC')return wall
  if(!stamp.zone){
   const d=new Date(new Date(wall).toISOString().slice(0,-1))
   return d.getTime()-d.getTimezoneOffset()*60000===wall?d.getTime():NaN
  }
  if(!formats.has(stamp.zone)){
   try{formats.set(stamp.zone,new Intl.DateTimeFormat('en-GB',{timeZone:stamp.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}))}
   catch{return NaN}
  }
  const format=formats.get(stamp.zone)
  const local=t=>{
   const p=Object.fromEntries(format.formatToParts(t).map(({type,value})=>[type,value]))
   return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)
  }
  // Try the earlier offset first on fall-back days. Reject missing spring-forward times.
  for(const probe of [wall-day,wall+day]){
   const candidate=wall-(local(probe)-probe)
   if(local(candidate)===wall)return candidate
  }
  return NaN
 }
 const blocks=String(text).replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').split(/^BEGIN:VEVENT[ \t]*$/mi).slice(1)
 if(/^METHOD:CANCEL[ \t]*$/mi.test(text))return {out:[],skipped:blocks.length}
 const events=[],changes=[],bySeries=new Map(),cancellations=[]
 for(const block of blocks){
  const end=block.search(/^END:VEVENT[ \t]*$/mi)
  if(end<0){skipped++;continue}
  const fields=new Map(),exceptions=[]
  let alarm=false,ambiguous=false
  for(const line of block.slice(0,end).split('\n')){
   if(/^BEGIN:VALARM$/i.test(line)){alarm=true;continue}
   if(/^END:VALARM$/i.test(line)){alarm=false;continue}
   if(alarm)continue
   const match=line.match(/^([A-Z-]+)(;[^:]*)?:(.*)$/i)
   if(!match)continue
   const name=match[1].toUpperCase(),field={params:match[2]||'',value:match[3].trim()}
   if(name==='EXDATE')exceptions.push(field)
   else if(fields.has(name)&&['UID','RECURRENCE-ID','STATUS','DTSTART','DTEND','DURATION','X-CAMPUSRELAY-DEADLINE','X-CAMPUSRELAY-ACADEMIC','X-CAMPUSRELAY-DUE-TIME','RRULE'].includes(name))ambiguous=true
   else fields.set(name,field)
  }
  const read=k=>fields.get(k)?.value||'',uid=read('UID')
  const recurrence=fields.get('RECURRENCE-ID'),cancelled=read('STATUS').toUpperCase()==='CANCELLED'
  if(ambiguous||cancelled&&!recurrence){
   if(uid)excludedSeries.add(uid)
   skipped++;continue
  }
  const event={fields,exceptions,read,uid}
  if(!recurrence){events.push(event);continue}
  const original=stamp(recurrence),key=original&&instant(original)
  const series=bySeries.get(uid)||new Map()
  if(!uid||!Number.isFinite(key)||series.has(key)||/;RANGE=/i.test(recurrence.params)||
     fields.has('RRULE')||fields.has('RDATE')||fields.has('EXRULE')||exceptions.length){
   if(uid)excludedSeries.add(uid)
   skipped++;continue
  }
  const change={original,cancelled,matched:false}
  series.set(key,change)
  bySeries.set(uid,series)
  if(!cancelled)changes.push({...event,change})
 }
 const masters=new Map()
 for(const event of events)if(event.uid){
  const prior=masters.get(event.uid)
  if(prior&&(bySeries.has(event.uid)||prior.exceptions.length||event.exceptions.length))excludedSeries.add(event.uid)
  masters.set(event.uid,event)
 }
 for(const {uid,fields} of changes){
  const master=masters.get(uid)
  if(!master){excludedSeries.add(uid);continue}
  for(const key of ['SUMMARY','LOCATION','DESCRIPTION','URL']){
   if(!fields.has(key)&&master.fields.has(key))fields.set(key,master.fields.get(key))
  }
 }
 // Decode replacement times first, using the same validation as ordinary events.
 // Only a matching occurrence from the master may publish a replacement.
 for(const {fields,exceptions,read,uid,change} of changes.concat(events)){
  if(out.length+cancellations.length>=500){skipped++;continue}
  const a=stamp(fields.get('DTSTART')),b=stamp(fields.get('DTEND'))
  if(excludedSeries.has(uid)||fields.has('EXRULE')||fields.has('RDATE')||!a){skipped++;continue}
  const deadline=read('X-CAMPUSRELAY-DEADLINE')==='TRUE'
  const start=instant(a)
  let duration=0
  if(deadline){
   if(fields.has('DTEND')||fields.has('DURATION')){skipped++;continue}
  }else if(fields.has('DURATION')){
   // Only exact whole minutes fit the planner. Reject ambiguous or mixed ends.
   const span=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(read('DURATION'))
   if(a.allDay||fields.has('DTEND')||!span){skipped++;continue}
   duration=(Number(span[1]||0)*3600+Number(span[2]||0)*60+Number(span[3]||0))*1000
   if(duration%60000!==0){skipped++;continue}
  }else if(a.allDay){
   if(fields.has('DTEND')&&(!b?.allDay||b.wall!==a.wall+day)){skipped++;continue}
  }else{
   if(!b||b.allDay||!!a.zone!==!!b.zone){skipped++;continue}
   duration=instant(b)-start
  }
  if(!Number.isFinite(start+duration)||!deadline&&!a.allDay&&(duration<=0||duration>day)){skipped++;continue}
  const location=unescapeText(read('LOCATION')),title=unescapeText(read('SUMMARY')),description=unescapeText(read('DESCRIPTION'))
  const courseCode=extractCourseCode(title+' '+description)
  const base={title,category:'Schedule',source:'Calendar import',url:safeUrl(read('URL')),tags:courseCode?[courseCode]:[],detail:(description||location).slice(0,3000),room:location.slice(0,80),courseCode}
  const rule=read('RRULE').toUpperCase()
  const parts=rule?rule.split(';'):[]
  const opts=Object.fromEntries(parts.map(s=>s.split('=')))
  const first=new Date(a.wall).getUTCDay(),allowed=opts.BYDAY?.split(',')
  const count=rule?Math.min(64,Number(opts.COUNT??32)):1,interval=Number(opts.INTERVAL??1)
  if(fields.has('RRULE')){
   const invalid=parts.some(p=>!/^(FREQ|COUNT|INTERVAL|UNTIL|BYDAY|WKST)=[^=]+$/.test(p))||Object.keys(opts).length!==parts.length
   const invalidDays=allowed?.some(d=>!days.includes(d))||!days.includes(opts.WKST??'MO')
   const invalidCount=opts.COUNT&&opts.UNTIL||[opts.COUNT,opts.INTERVAL].some(v=>v!==undefined&&(!/^\d+$/.test(v)||!Number.isSafeInteger(+v)||+v<1))
   if(invalid||invalidDays||invalidCount||!['DAILY','WEEKLY'].includes(opts.FREQ)){skipped++;continue}
  }
  const until=stamp({params:'',value:opts.UNTIL})
  if('UNTIL' in opts&&(!until||until.allDay!==a.allDay||!!until.zone!==!!a.zone)){skipped++;continue}
  const limit=until?instant(until):Infinity
  const excluded=new Set()
  for(const field of exceptions)for(const value of field.value.split(',')){
   const ex=stamp(field,value)
   excluded.add(ex&&ex.allDay===a.allDay&&!!ex.zone===!!a.zone?instant(ex):NaN)
  }
  if(excluded.has(NaN)||Number.isNaN(limit)){skipped++;continue}
  const series=!change&&bySeries.get(uid)
  const pending=[],removed=[]
  let occurrences=0,lastExpanded=-Infinity
  const time=d=>a.allDay?'':clock(d.getHours()*60+d.getMinutes())
  const before=out.length,weekOffset=(first+7-days.indexOf(opts.WKST??'MO'))%7
  for(let n=0;n<=730&&occurrences<count&&out.length+cancellations.length+pending.length+removed.length<500;n++){
   const weekday=(first+n)%7
   if(opts.FREQ==='WEEKLY'?(Math.floor((n+weekOffset)/7)%interval||(!allowed&&weekday!==first)):n%interval)continue
   if(allowed&&!allowed.includes(days[weekday]))continue
   const wall=a.wall+n*day,t=n?instant(a,wall):start
   if(t>limit)break
   if(!Number.isFinite(t))continue
   occurrences++
   lastExpanded=t
   const replacement=series&&series.get(t)
   const sourceDay=new Date(wall).toISOString().slice(0,10)
   const providerId=uid?'ical:'+uid+(rule?':'+sourceDay:''):''
   if(replacement){
    replacement.matched=true
    if(replacement.cancelled)removed.push(providerId)
    else if(replacement.entry)pending.push({...replacement.entry,providerId})
    continue
   }
   if(excluded.has(t)){
    if(uid&&rule)removed.push(providerId)
    continue
   }
   const from=new Date(t),to=new Date(t+duration)
   if(!a.allDay&&iso(from)!==iso(to))continue
   const e={...base,date:a.allDay?sourceDay:iso(from),start:time(from),end:time(to)}
   if(deadline)Object.assign(e,{category:'Academic',dueTime:e.start,start:'',end:''})
   else if(read('X-CAMPUSRELAY-ACADEMIC')==='TRUE'){
    e.category='Academic'
    e.dueTime=read('X-CAMPUSRELAY-DUE-TIME')
   }
   if(validateEntry(e))continue
   if(change){change.entry=e;change.allDay=a.allDay;continue}
   if(uid)e.providerId=providerId
   pending.push(e)
  }
  if(change)continue
  if(series){
   // Later changes outside this bounded preview remain counted as skipped.
   const capped=occurrences===count&&(!opts.COUNT||+opts.COUNT>count)||
    out.length+cancellations.length+pending.length+removed.length>=500
   const invalid=[...series].some(([key,r])=>{
    if(!r.matched)return !capped||key<=lastExpanded
    return r.original.allDay!==a.allDay||!!r.original.zone!==!!a.zone||
     !r.cancelled&&(!r.entry||r.allDay!==a.allDay)
   })
   const slots=new Set(pending.map(e=>e.date+e.start))
   if(!rule||invalid||slots.size!==pending.length){skipped++;continue}
  }
  cancellations.push(...removed)
  for(const e of pending){
   const key=e.providerId||JSON.stringify([title,e.date,e.start,e.end,e.dueTime,location])
   if(seen.has(key))continue
   seen.add(key)
   out.push(e)
  }
  if(before===out.length&&!removed.length)skipped++
 }
 for(const series of bySeries.values())for(const r of series.values())if(!r.matched)skipped++
 return cancellations.length?{out,skipped,cancellations}:{out,skipped}
}
export function parseEml(text,now=new Date()){
 const raw=String(text||'').replace(/\r\n?/g,'\n').trim();
 if(!raw)return {out:[],skipped:1};
 const splitAt=raw.indexOf('\n\n');
 const headerBlock=splitAt>=0?raw.slice(0,splitAt):raw;
 let body=splitAt>=0?raw.slice(splitAt+2):raw;
 const unfolded=headerBlock.replace(/\n[ \t]+/g,' ');
 const readHeader=name=>unfolded.match(new RegExp('^'+name+':(.*)$','mi'))?.[1]?.trim()||'';
 const subject=readHeader('Subject');
 const from=readHeader('From').replace(/<[^>]+>/g,'').replace(/["']/g,'').trim();
 const dateHdr=readHeader('Date');
 const parsedDate=dateHdr&&Number.isFinite(Date.parse(dateHdr))?new Date(dateHdr):now;
 body=body.replace(/<[^>]+>/g,' ').replace(/\s+\n/g,'\n').trim().slice(0,2600);
 const extracted=extractNotice((subject?subject+'\n':'')+body,parsedDate);
 const item=prepareImport({...extracted,source:from||extracted.source||'Email (.eml) import'});
 if(validateEntry(item))return {out:[],skipped:1};
 return {out:[item],skipped:0};
}

export function prepareImport(e){
 if(e&&typeof e.detail==='string'&&(e.start||e.end)&&(!e.date||!e.start||!e.end||e.end<=e.start)){
 if(e.category==='Academic'&&e.date&&e.start&&!e.end)return {...e,dueTime:e.start,start:'',end:'',detail:('Deadline time · '+e.start+'\n'+e.detail).slice(0,3000)}
 const note='Check time before planning · '+[e.start,e.end].filter(Boolean).join(' – ')
 return {...e,start:'',end:'',detail:(note+'\n'+e.detail).slice(0,3000),warning:note}
 }
 return e
}
export function courseList(records,custom=[]){
 const subjects=[...new Set([...custom,...discoverCourseCodes(records),...records.filter(e=>e.category==='Academic').flatMap(e=>e.tags.filter(t=>!['deadline','assignment','exam','homework','async'].includes(t.toLowerCase())))])]
 return subjects.filter(Boolean).map(name=>({name,items:records.filter(e=>!e.done&&[e.title,e.detail,e.courseCode||'',...e.tags].some(s=>s.toLowerCase().includes(name.toLowerCase()))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))}))
}

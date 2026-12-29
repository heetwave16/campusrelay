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
  ...(e.connector?{connector:e.connector,syncMode:e.syncMode}:{}),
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
 constructor(entries=[],plan=[]){this.entries=entries.map(e=>({...e,tags:[...e.tags]}));this.plan=[...new Set(plan)].filter(id=>this.entries.some(e=>e.id===id));this.version=1}
 search({category='All',query=''}={}){let q=String(query).toLowerCase().trim(),terms=q.split(/\s+/).filter(Boolean);return this.entries.filter(e=>(category==='All'||e.category===category)&&terms.every(t=>[e.title,e.detail,e.category,e.source,e.room||'',e.courseCode||'',...e.tags].join(' ').toLowerCase().includes(t))).map(e=>({...e,saved:this.plan.includes(e.id)}))}
 snapshot(){let saved=this.entries.filter(e=>this.plan.includes(e.id));return {version:this.version,entries:this.search(),plan:saved.map(e=>({...e})),conflicts:conflicts(saved),dataNotice:'Check imported notices against their original sources.'}}
 add(e){let error=validateEntry(e);if(error)return {ok:false,reason:error};if(e.providerId&&this.entries.some(x=>x.providerId===e.providerId))return {ok:false,reason:'Already imported'};let id='local-'+globalThis.crypto.randomUUID();let entry=cleanEntry(e,id);this.entries.push(entry);this.version++;return {ok:true,entry,version:this.version}}
 save(id,expectedVersion){if(expectedVersion!==this.version)return {ok:false,reason:'The plan changed. Read the current plan and retry only on request.'};let e=this.entries.find(x=>x.id===id);if(!e)return {ok:false,reason:'Unknown record ID.'};if(!e.date)return {ok:false,reason:'This resource has no scheduled date.'};if(!this.plan.includes(id)){this.plan.push(id);this.version++}return {ok:true,entry:e,version:this.version,conflicts:this.snapshot().conflicts}}
 remove(id){if(!this.plan.includes(id))return {ok:false,reason:'Item is not in the plan.'};this.plan=this.plan.filter(x=>x!==id);this.version++;return {ok:true,version:this.version}}
}
const escapeIcs=s=>String(s).replace(/\r\n?/g,'\n').replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(';','\\;').replaceAll(',','\\,');
export function calendarText(entries){let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CampusRelay//Student Plan//EN','CALSCALE:GREGORIAN'];for(let e of entries){if(!e.date)continue;let ds=e.date.replaceAll('-','');let uid=e.id+'@campusrelay';lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z'),'SUMMARY:'+escapeIcs(e.title),'DESCRIPTION:'+escapeIcs(e.detail+'\nSource: '+e.source));if(e.room)lines.push('LOCATION:'+escapeIcs(e.room));if(e.start&&e.end){lines.push('DTSTART:'+ds+'T'+e.start.replace(':','')+'00','DTEND:'+ds+'T'+e.end.replace(':','')+'00')}else lines.push('DTSTART;VALUE=DATE:'+ds);lines.push('END:VEVENT')}return lines.concat('END:VCALENDAR','').join('\r\n')}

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
 const m=String(text||'').match(/\b((?:Room|Rm|Lab|Hall|Bldg|Building|Auditorium|Studio)\s+[A-Z0-9][A-Z0-9.-]{0,16})\b/i);
 return m?m[1].replace(/\s+/g,' ').trim():'';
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
 let out=[],skipped=0
 for(let block of text.replace(/\r?\n[ \t]/g,'').split('BEGIN:VEVENT').slice(1)){
 block=block.split('END:VEVENT')[0]
 const read=k=>block.match(new RegExp('^'+k+'(?:;[^:\\n]*)?:(.*)$','mi'))?.[1]?.trim()||''
 const stamp=k=>{let v=read(k).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d\d)?(Z)?)?$/);if(!v)return null;let d=v[1]+'-'+v[2]+'-'+v[3],t=v[4]?v[4]+':'+v[5]:'';if(v[6]){let x=new Date(d+'T'+t+':00Z');if(isNaN(x))return null;d=iso(x);t=clock(x.getHours()*60+x.getMinutes())}return {date:d,time:t}}
 const a=stamp('DTSTART'),b=stamp('DTEND'),zone=block.match(/DTSTART;TZID=([^:]+)/)?.[1]
 if(!a||read('STATUS')==='CANCELLED'||zone&&zone!==Intl.DateTimeFormat().resolvedOptions().timeZone||a.time&&(!b||b.date!==a.date)||!a.time&&b&&b.date!==shift(a.date,1)){skipped++;continue}
 const location=read('LOCATION').replace(/\\([,;])/g,'$1');
 const title=read('SUMMARY').replace(/\\([,;])/g,'$1');
 const courseCode=extractCourseCode(title+' '+read('DESCRIPTION'));
 let e={title,category:'Schedule',source:'Calendar import',url:safeUrl(read('URL')),tags:courseCode?[courseCode]:[],date:a.date,start:a.time,end:b?.time||'',detail:location||read('DESCRIPTION').slice(0,500),room:location.slice(0,80),courseCode}
 if(validateEntry(e)){skipped++;continue}
 const rule=read('RRULE')
 const opts=Object.fromEntries(rule.split(';').map(s=>s.split('=')))
 if(rule&&(!['DAILY','WEEKLY'].includes(opts.FREQ)||Object.keys(opts).some(k=>!['FREQ','COUNT','INTERVAL','UNTIL','BYDAY'].includes(k))||read('EXDATE'))){skipped++;continue}
 const count=rule?Math.min(64,Number(opts.COUNT||32)):1
 const interval=Number(opts.INTERVAL||1)
 if(!Number.isInteger(count)||count<1||!Number.isInteger(interval)||interval<1){skipped++;continue}
 const days=['SU','MO','TU','WE','TH','FR','SA']
 const first=new Date(a.date+'T12:00:00').getDay()
 const allowed=opts.BYDAY?.split(',')
 let emitted=0
 for(let n=0;n<=730&&emitted<count&&out.length<500;n++){
  const d=shift(a.date,n),weekday=(first+n)%7
  if(opts.UNTIL&&d.replaceAll('-','')>opts.UNTIL.slice(0,8))break
  if(opts.FREQ==='WEEKLY'?(Math.floor((n+(first+6)%7)/7)%interval||(!allowed&&weekday!==first)):n%interval)continue
  if(allowed&&!allowed.includes(days[weekday]))continue
  out.push({...e,date:d,...(read('UID')?{providerId:'ical:'+read('UID')+(rule?':'+d:'')}:{})})
  emitted++
 }
 if(!emitted)skipped++
 }
 return {out,skipped}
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

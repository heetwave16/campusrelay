import {CATEGORIES} from './data.js';
export function safeUrl(str){ if(!str)return ''; try{let u=new URL(str); return !u.username&&!u.password&&['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''} }
export function validateEntry(e){
 if(!e || typeof e.title!=='string'||!e.title.trim()||e.title.length>180||!CATEGORIES.includes(e.category)) return 'Choose a category and provide a title (up to 180 characters).';
 if([e.date,e.start,e.end,e.url].some(v=>v!=null&&typeof v!=='string'))return 'Invalid date, time or link format.';
 if(e.date && (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||Number.isNaN(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date))return 'Enter a valid date.';
 if([e.start,e.end].some(x=>x&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))return 'Enter valid times.';
 if((e.start||e.end)&&(!e.date||!e.start||!e.end||e.end<=e.start))return 'Use a date and a time range with end after start.';
 if(typeof e.source!=='string'||!e.source.trim()||e.source.length>160)return 'Name the source so the notice can be verified.';
 if(typeof e.detail!=='string'||e.detail.length>3000)return 'Details must be at most 3,000 characters.';
 if(e.url&&!safeUrl(e.url))return 'Use an HTTP or HTTPS source link.';
 return null;
}
export function cleanEntry(e,id){return {id,location:typeof e.location==='string'?e.location.trim().slice(0,160):'',...(typeof e.providerId==="string"&&e.providerId.length<=1024?{providerId:e.providerId}:{}),category:e.category,title:e.title.trim(),date:e.date||'',start:e.start||'',end:e.end||'',source:e.source.trim(),detail:e.detail.trim(),tags:(Array.isArray(e.tags)?e.tags:[]).slice(0,8).map(s=>String(s).slice(0,45)),url:safeUrl(e.url)}}
export function conflicts(entries){
 let dated=entries.filter(e=>e.date&&e.start&&e.end);
 let pairs=[];
 for(let i=0;i<dated.length;i++)for(let j=i+1;j<dated.length;j++){let a=dated[i],b=dated[j];if(a.date===b.date&&a.start<b.end&&b.start<a.end)pairs.push({first:a.id,second:b.id,date:a.date,firstTitle:a.title,secondTitle:b.title,overlapStart:a.start>b.start?a.start:b.start,overlapEnd:a.end<b.end?a.end:b.end})}
 return pairs;
}
export class CampusStore{
 constructor(entries=[],plan=[]){this.entries=entries.map(e=>({...e,tags:[...e.tags]}));this.plan=[...new Set(plan)].filter(id=>this.entries.some(e=>e.id===id));this.version=1}
 search({category='All',query=''}={}){let q=String(query).toLowerCase().trim(),terms=q.split(/\s+/).filter(Boolean);return this.entries.filter(e=>(category==='All'||e.category===category)&&terms.every(t=>[e.title,e.detail,e.category,e.source,...e.tags].join(' ').toLowerCase().includes(t))).map(e=>({...e,saved:this.plan.includes(e.id)}))}
 snapshot(){let saved=this.entries.filter(e=>this.plan.includes(e.id));return {version:this.version,entries:this.search(),plan:saved.map(e=>({...e})),conflicts:conflicts(saved),dataNotice:'Check imported notices against their original sources.'}}
 add(e){let error=validateEntry(e);if(error)return {ok:false,reason:error};if(e.providerId&&this.entries.some(x=>x.providerId===e.providerId))return {ok:false,reason:'Already imported'};let id='local-'+globalThis.crypto.randomUUID();let entry=cleanEntry(e,id);this.entries.push(entry);this.version++;return {ok:true,entry,version:this.version}}
 save(id,expectedVersion){if(expectedVersion!==this.version)return {ok:false,reason:'The plan changed. Read the current plan and retry only on request.'};let e=this.entries.find(x=>x.id===id);if(!e)return {ok:false,reason:'Unknown record ID.'};if(!e.date)return {ok:false,reason:'This resource has no scheduled date.'};if(!this.plan.includes(id)){this.plan.push(id);this.version++}return {ok:true,entry:e,version:this.version,conflicts:this.snapshot().conflicts}}
 remove(id){if(!this.plan.includes(id))return {ok:false,reason:'Item is not in the plan.'};this.plan=this.plan.filter(x=>x!==id);this.version++;return {ok:true,version:this.version}}
}
const escapeIcs=s=>String(s).replace(/\r\n?/g,'\n').replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(';','\\;').replaceAll(',','\\,');
export function calendarText(entries){let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CampusRelay//Student Plan//EN','CALSCALE:GREGORIAN'];for(let e of entries){if(!e.date)continue;let ds=e.date.replaceAll('-','');let uid=e.id+'@campusrelay';lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z'),'SUMMARY:'+escapeIcs(e.title),'DESCRIPTION:'+escapeIcs(e.detail+'\nSource: '+e.source));if(e.location)lines.push('LOCATION:'+escapeIcs(e.location));if(e.start&&e.end){lines.push('DTSTART:'+ds+'T'+e.start.replace(':','')+'00','DTEND:'+ds+'T'+e.end.replace(':','')+'00')}else lines.push('DTSTART;VALUE=DATE:'+ds);lines.push('END:VEVENT')}return lines.concat('END:VCALENDAR','').join('\r\n')}

// Conservative, reviewable extraction of a pasted notice. Unknown fields stay blank.
function initialNotice(raw){
 let text=String(raw||'').trim().slice(0,3000);
 if(!text)return {title:'',category:'Academic',date:'',start:'',end:'',source:'',detail:'',url:'',tags:[]};
 let title=text.split(/\r?\n/).find(line=>line.trim())?.trim().slice(0,180)||'';
 let lower=text.toLowerCase();
 let category=/\b(hackathon|internship|scholarship|workshop|competition|opportunity|recruitment)\b/i.test(text)?'Opportunity':/\b(lecture|timetable|meeting|session|class|reschedule)\b/i.test(text)?'Schedule':/\b(resource|tutorial|documentation|learning materials)\b/i.test(text)?'Resource':'Academic';
 let date=text.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0]||'';
 let range=text.match(/\b([01]\d|2[0-3]):([0-5]\d)\s*(?:–|—|-|to)\s*([01]\d|2[0-3]):([0-5]\d)\b/i);
 let url=safeUrl(text.match(/https?:\/\/[^\s<>]+/i)?.[0]?.replace(/[),.]+$/,'')||'');
 let source='';if(url){try{source=new URL(url).hostname}catch{}}
 return {title,category,date,start:range?range[1]+':'+range[2]:'',end:range?range[3]+':'+range[4]:'',source,detail:text,url,tags:[]};
}
export const pad=x=>String(x).padStart(2,'0')
export const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export function shift(date,n){let d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)}
export const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
export const clock=m=>pad(Math.floor(m/60))+':'+pad(m%60)
export function courseCodes(text){
 const codes=[]
 for(const match of text.matchAll(/\b([a-z]{2,7})[ -]?(\d{2,3}[a-z]?)\b/gi)){
  const prefix=match[1].toUpperCase()
  if(!/^(CS|CSE|IT|EE|ECE|ME|MATH|HIST|PHYS|CHEM|BIO|ENG|ECON|PSY|DES|STAT|ART|LAW|BUS|COMP|PHIL|SOC|DATA)$/.test(prefix)&&
    (match[1]!==prefix||/^(ROOM|RM|HALL|BLDG|LAB|DUE|AT|ON|BY|IN|AM|PM|TO|THE|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$/.test(prefix)))continue
  codes.push(prefix+' '+match[2].toUpperCase())
 }
 return [...new Set(codes)]
}
export function extractNotice(raw,now=new Date()){
 const e=initialNotice(raw),s=e.detail.toLowerCase(),today=iso(now)
 const subject=e.detail.match(/^subject:\s*(.+)$/im)?.[1]
 e.title=(subject||e.detail.split(/\r?\n/).find(line=>!/^\s*(from:|to:|sent:|date:|dear\b|hi\b|hello\b)/i.test(line))||e.title).replace(/^\s*(?:#+\s*|\[[^\]]+\]\s*[^:]{1,35}:\s*|(?:re|fw|fwd):\s*)/i,'').trim().slice(0,180)
 e.source=subject?'Email':/whatsapp/i.test(s)?'WhatsApp':/slack/i.test(s)?'Slack':e.source||'Pasted notice'
 e.tags=courseCodes(e.detail)
 e.location=e.detail.match(/\b(?:location|venue)\s*:\s*([^\n,;]{1,80})/i)?.[1]||e.detail.match(/\b(?:room|rm\.?|hall|lab)\s+[A-Z]?\d+[A-Z]?\b/i)?.[0]||''
 const named=s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ ,]*(20\d\d)?\b/)
 const numeric=s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d\d)\b/)
 const days='sunday monday tuesday wednesday thursday friday saturday'.split(' ')
 const day=days.findIndex(x=>new RegExp('\\b'+x+'\\b').test(s))
 if(!e.date){
 if(named){let m='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(named[2])+1;e.date=(named[3]||now.getFullYear())+'-'+pad(m)+'-'+pad(named[1]);if(!named[3]&&e.date<today)e.date=(now.getFullYear()+1)+e.date.slice(4)}
 else if(numeric)e.date=numeric[3]+'-'+pad(numeric[2])+'-'+pad(numeric[1])
 else if(/\btomorrow\b/.test(s))e.date=shift(today,1)
 else if(/\btoday\b/.test(s))e.date=today
 else if(day>=0)e.date=shift(today,(day-now.getDay()+7)%7||(/\bnext\b/.test(s)?7:0))
 }
 if(e.date&&(isNaN(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date))e.date=''
 const times=[...s.replace(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(am|pm)\b/g,'$1$3 to $2$3').replace(/https?:\/\/\S+/g,'').matchAll(/\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\b/g)].filter(x=>x[2]||x[3]).map(x=>{let h=+x[1];if(x[3]&&(h>12||!h)||h>23)return '';return pad(x[3]?h%12+(x[3]==='pm'?12:0):h)+':'+(x[2]||'00')}).filter(Boolean)
 if(times.length){e.start=times[0];e.end=times[1]||''}
 if(/\b(lab|seminar|tutorial session)\b/.test(s)&&!/\b(submission|due|deadline)\b/.test(s))e.category='Schedule'
 if(/\b(deadline|due|submit|submission)\b/.test(s)&&e.category!=='Opportunity')e.category='Academic'
 e.kind=e.category==='Academic'?(/\b(deadline|due|submit|submission|assignment|exam)\b/.test(s)?'Deadline':'Announcement'):e.category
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
 const stamp=k=>{let v=read(k).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d\d)?(Z)?)?$/);if(!v)return null;let d=v[1]+'-'+v[2]+'-'+v[3],t=v[4]?v[4]+':'+v[5]:'';if(v[6]){let x=new Date(d+'T'+t+':00Z');if(isNaN(+x))return null;d=iso(x);t=clock(x.getHours()*60+x.getMinutes())}return {date:d,time:t}}
 const a=stamp('DTSTART'),b=stamp('DTEND'),zone=block.match(/DTSTART;TZID=([^:]+)/)?.[1]
 if(!a||read('RRULE')||read('STATUS')==='CANCELLED'||zone&&zone!==Intl.DateTimeFormat().resolvedOptions().timeZone||a.time&&(!b||b.date!==a.date)||!a.time&&b&&b.date!==shift(a.date,1)){skipped++;continue}
 let e={title:read('SUMMARY').replace(/\\([,;])/g,'$1'),category:'Schedule',source:'Calendar import',url:safeUrl(read('URL')),tags:courseCodes(read('SUMMARY')),date:a.date,start:a.time,end:b?.time||'',location:read('LOCATION'),detail:read('DESCRIPTION').slice(0,500)||read('LOCATION')}
 if(read('UID'))e.providerId='ICS:'+read('UID').slice(0,700)+':'+read('RECURRENCE-ID').slice(0,80)
 if(validateEntry(e))skipped++;else out.push(e)
 }
 return {out,skipped}
}

export function prepareImport(e){
 if(e&&typeof e.detail==='string'&&(e.start||e.end)&&(!e.date||!e.start||!e.end||e.end<=e.start)){
 const note='Check time before planning · '+[e.start,e.end].filter(Boolean).join(' – ')
 return {...e,start:'',end:'',detail:(note+'\n'+e.detail).slice(0,3000),warning:note}
 }
 return e
}
export function courseList(records,custom=[]){
 const subjects=[...new Set([...custom,...records.flatMap(e=>courseCodes([e.title,...e.tags].join(' '))),...records.filter(e=>e.category==='Academic').flatMap(e=>e.tags.filter(t=>!['deadline','assignment','exam','homework'].includes(t.toLowerCase())))])]
 return subjects.filter(Boolean).map(name=>({name,items:records.filter(e=>!e.done&&(courseCodes(e.title).includes(name)||[e.title,e.detail,...e.tags].some(s=>s.toLowerCase().includes(name.toLowerCase())))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))}))
}

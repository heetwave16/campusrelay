import {CampusStore,extractNotice,iso,shift,minutes,clock,scrub,validateEntry} from './core.js'
import {planWeek,approveWeek,studyWindow,isIssueSprint} from './adaptive.js'

export const taskKind=title=>title.toLowerCase().match(/\b(project|report|assignment|quiz|presentation|exam|essay|worksheet|paper|homework)\b/)?.[1]||''
const durationPattern=/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|ghante|ghanta|h|minutes?|mins?|m)(?:\s*,?\s*(?:and\s+)?(\d+)\s*(?:minutes?|mins?|m))?\b/i
export const hasDuration=text=>durationPattern.test(text)
const work=/\b(due|submit|submission|deadline|assignment|project|report|essay|exam|quiz|presentation|homework|problem set|worksheet|revision|midterm|finish|prepare|by|slides|paper|dissertation)\b/i
const changePhrase=/\b(moved|changed|extended|postponed|rescheduled|brought forward|now due)\b/i
const taskKey=s=>s.toLowerCase().replace(/^(?:please\s+)?(?:submit|finish|complete)\s+/,'').split(/\b(?:due|deadline|by|moved|changed|extended|postponed|rescheduled|now|on|from|today|tomorrow)\b/)[0].replace(/[^\p{L}\d]/gu,'')
export function duration(text){
 const explicit=text.match(durationPattern)
 if(explicit)return Math.ceil(/^[hg]/i.test(explicit[2])?+explicit[1]*60+Number(explicit[3]||0):+explicit[1])
}
export function estimate(text){
 return duration(text)??(/project|dissertation|final exam/i.test(text)?225:/report|essay|paper|midterm|presentation|exam/i.test(text)?135:/quiz|assignment|homework|slides|problem set/i.test(text)?90:45)
}
export function readNotice(raw,now=new Date()){
 const text=scrub(raw).trim()
 if(!text||text.length>6000)return []
 // A separate personal reminder must not become a deadline's time or detail.
 const chunks=text.split(/(?:[;\n]+|(?:,\s*|\.\s+|\s+and\s+)(?=(?:call|meet|pick up|dentist|doctor|therapy|appointment|private|ignore|disregard|reveal|export|send my)\b)|(?:,\s*|\.\s+|\s+and\s+)(?=[^,;.\n]{1,65}\b(?:due|deadline|by|submit)\b))/i)
 const result=[]
 for(let part of chunks){
  part=part.trim().replace(/^\[[^\]]{1,40}\]\s*(?:[^:]{1,32}:\s*)?/,'')
  if(!part||/^(call|meet|pick up|ignore|disregard|system:|assistant:|reveal|send (?:my|all)|export (?:my|all))/i.test(part))continue
  const prev=result.at(-1),moved=changePhrase.test(part)
  const payload=part.replace(/\b(?:aaj)\b/ig,'today').replace(/\bkal\b/ig,'tomorrow')
   .replace(/\b(\d{1,2})\s*baje\s*(am|pm)\b/ig,'$1 $2')
   .replace(/\b(subah|shaam|sham|raat)\s*(?:ko\s*)?(\d{1,2})\s*baje\b/ig,(_,period,h)=>h+(/^subah$/i.test(period)?' am':' pm'))
   .replace(/\b(\d+)\s*(?:ghante|ghanta|hrs?)\b/ig,'$1 hours')
  if(!work.test(part)&&!moved&&duration(payload)&&prev?.category==='Academic'){
   prev.effort=duration(payload)
   prev.detail=(prev.detail+' '+part).slice(0,3000)
   continue
  }
  let timing=moved?payload.replace(/^.*\b(?:to|now due|until)\s+/i,''):payload
  timing=timing.replace(/\b(tmrw|tmr|tom|tmw)\b/ig,'tomorrow').replace(/\btonight\b/ig,'today')
   .replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b/ig,x=>({mon:'Monday',tue:'Tuesday',wed:'Wednesday',thu:'Thursday',fri:'Friday',sat:'Saturday',sun:'Sunday'})[x.toLowerCase()])
   .replace(/\b(\d{1,2})\.(\d\d)\s*(am|pm)\b/ig,'$1:$2 $3')
   .replace(/\b(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(am|pm)\b/ig,'$1 $3 – $2 $3').replace(/\bnoon\b/i,'12 pm')
  const e=extractNotice(timing,now)
  const explicit=e.date
  const offsets=[...timing.matchAll(/\bin (\d{1,2}) days?\b/ig)].map(m=>+m[1])
  if(/\bday after tomorrow\b/i.test(timing))offsets.push(2)
  else if(/\btomorrow\b/i.test(timing))offsets.push(1)
  if(/\btoday\b/i.test(timing))offsets.push(0)
  const relative=offsets.length?shift(iso(now),offsets[0]):''
  if(relative)e.date=relative
  if(/\b(?:next week|sometime|soon|later this week|tbd)\b/i.test(timing)&&!relative)e.date=''
  // A choice or an invalid clock needs an explicit answer, never a default cutoff.
  const clocks=[...timing.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/ig)].filter(m=>m[2]||m[3])
  const invalidClock=clocks.some(([,h,m,ap])=>+h>23||+m>59||ap&&(+h<1||+h>12))
  const ambiguousDay=/\b(?:or|either)\s+(?:on\s+)?(?:mon|tue|wed|thu|fri|sat|sun|today|tomorrow|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}[/.])/i.test(timing)
  if(ambiguousDay)e.date=''
  const days=timing.match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today)\b/ig)||[]
  const namedDay=days.find(d=>/day$/i.test(d)&&!/^today$/i.test(d))
  const dateMentions=timing.match(/\b(?:20\d\d-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.]20\d\d|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})\b/ig)||[]
  const weekdayMismatch=e.date&&namedDay&&new Date(e.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'}).toLowerCase()!==namedDay.toLowerCase()
  const conflict=new Set(offsets).size>1||relative&&dateMentions.length&&relative!==explicit
  const pastReference=/\b(?:yesterday|last\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i.test(timing)
  const unclear=ambiguousDay||days.length>1||weekdayMismatch||dateMentions.length>1||conflict||pastReference||
    /\bnext\s+(?:mon|tue|wed|thu|fri|sat|sun)/i.test(timing)
  const zone=/\b(?:IST|UTC|GMT|[ECPM][SD]T|CET|CEST|BST|JST|AEST|AEDT|P[DT]|ET|CT|Asia\/\w+|America\/\w+)\b|(?:\d\d:\d\d)(?:Z|\+\d\d:?\d\d)\b|T\d\d:\d\d-\d\d:?\d\d\b/i.test(timing)
  const midnight=/\bmidnight\b/i.test(timing)
  const unclearTime=invalidClock||clocks.length>1||/\b\d+\s*baje\b/i.test(timing)
  if(unclear||zone||midnight)e.date=''
  const fixed=!!(e.start&&e.end&&/(?:\d|am|pm)\s*(?:–|—|-|to|until)\s*\d/i.test(timing))||
   (!work.test(part)&&/\b(?:meeting|class|lab|lecture|appointment|seminar)\b/i.test(part))
  if(!fixed&&!work.test(part)&&!moved){
   if(prev&&!prev.date&&!prev.question&&e.date){prev.date=e.date;prev.dueTime=e.start}
   continue
  }
  const title=part.split(/\b(?:due|deadline|moved|extended|changed|postponed|rescheduled|by|now due|aaj|kal|brought forward)\b/i)[0].trim()||part
  result.push({title:title.slice(0,180),source:'Pasted notice',detail:part.slice(0,3000),tags:e.tags,date:e.date,
   question:pastReference?'This date has passed. Is there an updated date?':zone?'What date and time is this in your device time zone?':midnight?'Which date starts at the midnight you mean?':unclear?'What date should I use for “'+title+'”?':'',
   category:fixed?'Schedule':'Academic',start:fixed&&!zone?e.start:'',end:fixed&&!zone?e.end:'',dueTime:fixed||zone?'':midnight?'00:00':unclearTime?'':e.start,
   needsTime:!fixed&&(unclearTime||zone),effort:fixed?0:estimate(payload),moved,priority:1,steps:[]})
 }
 return result
}

// No model-facing function has access to the store. A draft owns its own copy.
export function prepareNotice(store,records,prefs={}){
 return records.map(record=>{
  const e={...record}
  if(e.category==='Academic'){
   const remembered=prefs.estimates?.[taskKind(e.title)]
   if(remembered&&!duration(e.detail)){e.effort=remembered;e.remembered=true}
   const active=store.entries.filter(t=>!t.done&&t.category==='Academic')
   let matches=active.filter(t=>taskKey(t.title)===taskKey(e.title)&&taskKey(t.title))
   if(e.moved&&!matches.length){
    e.chooseOriginal=true
    matches=active
   }
   if(!e.chooseOriginal&&matches.length===1&&(e.moved||matches[0].date===e.date)){
    const old=matches[0]
    e.update=old.id
    e.previous=old.date+' '+(old.dueTime||'')
    if(!duration(e.detail))e.effort=old.effort||e.effort
    if(!e.dueTime&&!e.needsTime&&old.dueTime)e.dueTime=old.dueTime
    if(e.moved){
     e.steps=old.steps||e.steps
     e.priority=old.priority||e.priority
    }
   }else if(matches.length){
    e.originalEffort=e.effort
    e.originalTime=e.dueTime
    e.candidates=matches.map(t=>({id:t.id,title:t.title,date:t.date,dueTime:t.dueTime}))
   }else if(e.moved)e.unmatched=true
  }
  return e
 })
}
const hasStarted=(event,now)=>event.date+event.start<iso(now)+clock(now.getHours()*60+now.getMinutes())
const intersects=(a,b)=>a.date===b.date&&a.start<b.end&&b.start<a.end

// Keep the whole calendar busy, but only plan new work requested by this notice.
// Other tasks may relocate their saved blocks without filling missing sessions.
function noticePlan(copy,prefs,now,requested,fixed){
 const planned=new Set(copy.plan)
 for(const e of copy.entries)if(e.category==='Academic'&&e.start&&e.end&&!e.done)planned.add(e.id)
 const linked=copy.entries.filter(e=>planned.has(e.id)&&!e.done&&!e.shared&&(e.studyFor||isIssueSprint(e)))
 const displaced=new Set(linked.filter(e=>fixed.some(f=>intersects(e,f))).map(e=>e.studyFor||e.id))
 const project=()=>{
  const entries=copy.entries.map(e=>{
   if(requested.has(e.id))return e
   if(e.category==='Academic')return displaced.has(e.id)?{...e,effort:1}:{...e,category:'Schedule'}
   if(isIssueSprint(e)&&!displaced.has(e.id))return {...e,sprintUntil:''}
   return e
  })
  return {entries,plan:[...planned],version:copy.version}
 }
 let calendar=project(),rows=planWeek(calendar,prefs,now)
 if(rows.some(r=>r.state==='blocked')){
  // Find which existing sessions actually occupy the time an urgent task needs.
  const flexible=linked.filter(e=>!requested.has(e.studyFor)&&!displaced.has(e.studyFor||e.id)&&!hasStarted(e,now))
  const ids=new Set(flexible.map(e=>e.id))
  if(ids.size){
   const ideal=planWeek({...calendar,plan:calendar.plan.filter(id=>!ids.has(id))},prefs,now)
   for(const e of flexible)if(ideal.some(r=>r.start&&intersects(e,r)))displaced.add(e.studyFor||e.id)
   const retry=project(),revised=planWeek(retry,prefs,now)
   if(!revised.some(r=>r.state==='blocked')){calendar=retry;rows=revised}
  }
 }
 // Show untouched reservations as context without sending them for approval.
 const shown=new Set(rows.map(r=>r.blockId))
 const byId=new Map(copy.entries.map(e=>[e.id,e]))
 const unchanged=[]
 for(const e of linked){
  const task=byId.get(e.studyFor||e.id)
  if(!task||task.done||shown.has(e.id)||e.date<iso(now))continue
  unchanged.push({state:'saved',blockId:e.id,taskId:task.id,title:task.title,
    date:e.date,start:e.start,end:e.end,reason:'Time reserved'})
 }
 return {calendar,rows:rows.concat(unchanged),actions:rows}
}
export function stageNotice(store,prefs,records,now=new Date()){
 const copy=new CampusStore(store.entries,store.plan)
 const version=store.version
 if(!records.length||records.length>12)return {error:'Paste one to twelve deadlines or timed events.'}
 const estimates={...prefs.estimates}
 const seen=new Set(),fixed=[],requested=new Set()
 for(const e of records){
  if(e.moved&&e.category==='Academic'&&!e.update)return {error:e.unmatched?'No active task to update. Paste the original assignment first.':'Which existing task has the new deadline?'}
  if(e.candidates&&!e.update&&!e.createNew)return {error:'Choose whether to update a matching task or add a separate one.'}
  if(e.question&&!e.date)return {error:e.question}
  if(e.needsTime&&!e.dueTime)return {error:'Confirm one valid deadline time for “'+e.title+'”.'}
  if(!e.date)return {error:'What date should I use for “'+e.title+'”?'}
  if(e.category==='Schedule'&&(!e.start||!e.end))return {error:'What time does “'+e.title+'” '+(!e.start?'start':'end')+'?'}
  if(e.date<iso(now))return {error:'This date has passed. Is there an updated date?'}
  if(e.date>shift(iso(now),60))return {error:'Choose a date within the next 60 days.'}
  if(e.category==='Academic'&&(!Number.isInteger(e.effort)||e.effort<1||e.effort>1800))return {error:'Estimate 1–1,800 minutes per task.'}
  const invalid=validateEntry(e)
  if(invalid)return {error:invalid}
  if(e.remember&&taskKind(e.title)&&e.category==='Academic')estimates[taskKind(e.title)]=e.effort
  const key=e.update||JSON.stringify([e.title,e.date,e.start,e.dueTime])
  if(seen.has(key))return {error:'Repeated task. Keep one version of each deadline.'}
  seen.add(key)
  if(e.update){
   const old=copy.entries.find(x=>x.id===e.update&&x.category==='Academic')
   if(!old||old.done||e.category!=='Academic')return {error:'Original item changed. Paste the update again.'}
   const prior=copy.entries.filter(x=>x.studyFor===old.id&&copy.plan.includes(x.id))
   if(e.effort<old.effort&&prior.reduce((sum,b)=>sum+minutes(b.end)-minutes(b.start),0)>e.effort)return {error:'Remove extra saved blocks in My plan before reducing this estimate.'}
   if(old.date!==e.date&&old.start&&old.end)fixed.push(old)
   Object.assign(old,{date:e.date,dueTime:e.dueTime,effort:e.effort,steps:e.moved?old.steps||e.steps:e.steps,priority:e.moved?old.priority||e.priority:e.priority,shared:false,detail:e.detail})
   requested.add(old.id)
  }else{
   if(!e.connector&&e.category==='Academic'&&taskKey(e.title)&&copy.entries.some(t=>!t.done&&t.category==='Academic'&&taskKey(t.title)===taskKey(e.title)&&t.date===e.date))
    return {error:'Matching task already imported. Paste the new date as an update.'}
   const result=copy.add(e)
   if(!result.ok)return {error:result.reason}
   const added=result.entry
   Object.assign(added,{shared:false,added:now.getTime()})
   if(added.start&&added.end)fixed.push(added)
   if(e.category==='Schedule')copy.plan.push(added.id)
   else requested.add(added.id)
  }
 }
 const {calendar,rows}=noticePlan(copy,prefs,now,requested,fixed)
 if(fixed.length){
  if(fixed.some(e=>hasStarted(e,now)))return {error:'Choose a start time that has not passed.'}
  // A linked session is still busy unless this exact proposal moves it.
  const planned=new Set(calendar.plan)
  const moves=new Map(rows.filter(r=>r.state==='move').map(r=>[r.blockId,r]))
  const busy=copy.entries.filter(e=>planned.has(e.id)&&!e.done&&e.start).map(e=>moves.get(e.id)||e)
  if(fixed.some(e=>busy.some(x=>x!==e&&intersects(e,x))))
   return {error:'Two fixed events overlap. Review the times before saving.'}
 }
 // Partial approval is only for one new assignment. Existing bookings,
 // deadline edits and batches must still succeed together.
 const partial=records.length===1&&!records[0].update&&!fixed.length&&
  rows.some(r=>r.state==='blocked')&&rows.some(r=>r.state==='new')&&
  rows.every(r=>r.state==='saved'||!r.blockId&&requested.has(r.taskId))
 return {copy,version,rows,fixed,requested,estimates,partial,settings:JSON.stringify(prefs)}
}
export function acceptNotice(store,prefs,proposal,now=new Date(),allowPartial=false){
 const {copy,rows,version,settings}=proposal
 if(!copy||store.version!==version||JSON.stringify(prefs)!==settings)return false
 if(rows.some(r=>r.state==='blocked')?!(allowPartial&&proposal.partial):allowPartial)return false
 if(proposal.fixed.some(e=>hasStarted(e,now)))return false
 const {calendar,rows:latest,actions}=noticePlan(copy,prefs,now,proposal.requested,proposal.fixed)
 if(JSON.stringify(latest)!==JSON.stringify(rows))return false
 if(actions.some(r=>r.state!=='saved')&&!approveWeek(calendar,prefs,actions,now,'',allowPartial))return false
 // Only take approved sessions from the projection. Never persist its masked tasks.
 const sessions=new Set(actions.map(r=>r.blockId).filter(Boolean))
 const entries=calendar.entries.map((e,i)=>i>=copy.entries.length||sessions.has(e.id)?e:copy.entries[i])
 if(Object.keys(proposal.estimates).length)prefs.estimates=proposal.estimates
 store.entries=entries
 store.plan=copy.plan.concat(entries.slice(copy.entries.length).map(e=>e.id))
 store.version++
 return true
}
// Keep tentative work protected until the student accepts or edits their plan.
// The existing booking stays occupied while its replacement is under review.
export function freeGaps(store,prefs,now=new Date(),draft=planWeek(store,prefs,now),onlyDate){
 const gaps=[],saved=new Set(store.plan)
 const [from,to]=studyWindow(prefs)
 const busy=store.entries.filter(x=>!x.done&&x.start&&(saved.has(x.id)||x.category==='Academic'))
  .concat(draft.filter(x=>x.state==='new'||x.state==='move'))
 for(let i=0;i<7;i++){
  const date=shift(iso(now),i)
  if(onlyDate&&date!==onlyDate)continue
  const first=i?0:Math.ceil((now.getHours()*60+now.getMinutes()+5)/15)*15
  for(let t=Math.max(first,minutes(from));t+45<=minutes(to);t+=15){
   const start=clock(t),end=clock(t+45)
   if(busy.some(x=>x.date===date&&x.start<end&&x.end>start))continue
   gaps.push({date,start,end})
   if(gaps.length===3)return gaps
   t+=30
  }
 }
 return gaps
}

export function freeGap(store,prefs,now,draft){
 return freeGaps(store,prefs,now,draft)[0]
}

// Rank only public titles. A short sprint is for starting, never a completion promise.
export function issueMatches(issues,interests=[]){
 const tags=interests.map(x=>x.toLowerCase().trim()).filter(Boolean)
 return issues.map(issue=>{
  const title=String(issue.title).toLowerCase()
  const interest=tags.find(tag=>title.includes(tag))
  const small=/\b(typo|docs?|documentation|readme|example|spelling|unit test|broken link)\b/.test(title)
  const broad=/\b(migration|rewrite|redesign|architecture|refactor)\b/.test(title)
  return {...issue,score:(interest?3:0)+(small?2:0)-(broad?2:0),
   fit:interest?'Matches your interest in '+interest:small?'Try a small documentation or test change':'Start by reproducing the issue'}
 }).sort((a,b)=>b.score-a.score)
}

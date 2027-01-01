import {iso,shift,minutes,clock,CampusStore} from './core.js'

export const sessionCount=effort=>Number.isInteger(effort)&&effort>0&&effort<=1800?Math.ceil(effort/45):1

// A pure projection. Only an explicit approval turns a suggestion into a saved block.
export function cutoffFor(task,fallback='20:00'){
 return task.start || task.dueTime || task.detail?.match(/^Check time before planning · ((?:[01]\d|2[0-3]):[0-5]\d)/)?.[1] || fallback
}

export function studyWindow(prefs={}){
 const valid=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)
 if(valid(prefs.studyStart)&&valid(prefs.studyEnd)&&minutes(prefs.studyEnd)-minutes(prefs.studyStart)>=45)
   return [prefs.studyStart,prefs.studyEnd]
 return ['09:00','20:00']
}

// Return an exact requested slot or the first available gap. Call again after approval.
export function studySlot(store,prefs,deadline,duration,date='',start='',now=new Date()){
 const today=iso(now),[from,until]=studyWindow(prefs)
 const last=deadline?.date||shift(today,7),cutoff=deadline?cutoffFor(deadline,until):until
 const earliest=now.getHours()*60+now.getMinutes()+5
 const planned=new Set(store.plan)
 const busy=store.entries.filter(e=>(planned.has(e.id)||e.category==='Academic')&&!e.done&&e.start&&e.end)
   .sort((a,b)=>a.start.localeCompare(b.start))
 for(let i=0;i<=(date?0:60);i++){
  const d=date||shift(today,i)
  if(d<today||d>last)break
  const stop=Math.min(minutes(until),d===last?minutes(cutoff):1440)
  let t=Math.max(minutes(from),d===today?earliest:0)
  if(start){
   if(minutes(start)<t)return null
   t=minutes(start)
  }
  for(const e of busy){
   if(e.date!==d||minutes(e.end)<=t)continue
   if(t+duration<=minutes(e.start))break
   if(start)return null
   t=minutes(e.end)
  }
  if(t+duration<=stop)return {date:d,start:clock(t),end:clock(t+duration)}
 }
 return null
}

export const sessions=sessionCount
export const devpostLink=url=>typeof url==='string'&&/^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.devpost\.com\/$/.test(url)
export function isIssueSprint(entry){
 return !entry.shared&&entry.source==='Personal planner'&&Array.isArray(entry.tags)&&entry.tags.includes('Study block')&&
  (devpostLink(entry.url)||/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*$/.test(entry.url))&&
  /^\d{4}-\d{2}-\d{2}$/.test(entry.sprintUntil)&&entry.start&&entry.end&&minutes(entry.end)-minutes(entry.start)===45
}

export function planWeek(store,prefs={},now=new Date(),postpone=''){
 let first=allocate(store,prefs,now,postpone,false,false)
 const blocked=rows=>rows.reduce((n,r)=>n+(r.state==='blocked'?r.duration:0),0)
 const missing=blocked(first)
 if(!missing)return first
 // Try exact meeting boundaries before asking to move any other bookings.
 const [from]=studyWindow(prefs)
 const ready=now.getHours()*60+now.getMinutes()+5
 const offGrid=(ready>minutes(from)&&(ready%15!==0||minutes(from)%15!==0))||
  store.entries.some(e=>!e.done&&e.end&&(minutes(e.end)-minutes(from))%15)
 if(offGrid){
  const exact=allocate(store,prefs,now,postpone,false,true)
  // Never trade an earlier deadline for a later one.
  const budget=new Map()
  for(const r of first)if(r.state==='blocked')budget.set(r.taskId,(budget.get(r.taskId)||0)+r.duration)
  const lost=exact.some(r=>{
   if(r.state!=='blocked')return false
   const left=(budget.get(r.taskId)||0)-r.duration
   budget.set(r.taskId,left)
   return left<0
  })
  if(!lost&&blocked(exact)<missing)first=exact
 }
 if(postpone||!blocked(first)||!first.some(r=>r.state==='saved'))return first
 // Release only flexible bookings before the last blocked deadline first.
 const horizon=first.filter(r=>r.state==='blocked').map(r=>r.due+r.cutoff).sort().at(-1)
 const targeted=allocate(store,prefs,now,postpone,horizon,offGrid)
 if(!blocked(targeted))return targeted
 // Reclaim flexible time only if all displaced work fits.
 const retry=allocate(store,prefs,now,postpone,true,offGrid)
 return retry.some(r=>r.state==='blocked')?first:retry
}

// Use a 15-minute minimum for focus. Borrow from the preceding session
// instead of rounding a small final remainder up to another full session.
function focusLengths(total){
 const lengths=[]
 while(total>45){
  const take=Math.min(45,total-15)
  lengths.push(take)
  total-=take
 }
 if(total>0)lengths.push(Math.max(15,total))
 return lengths
}

// A fallback for unsaved work only. Reconsider its tentative slots as a
// group, respecting every fixed booking and every earlier commitment.
function fitAcrossGaps(days,task,until,remaining,proposed){
 const own=new Set(proposed)
 const gaps=[]
 let capacity=0
 for(const [date,day] of days){
  if(date>task.date)break
  const stop=date===task.date?Math.min(until,minutes(cutoffFor(task,clock(until)))):until
  let cursor=day.first
  if(stop-cursor<15)continue
  const record=end=>{
   if(end-cursor<15)return
   gaps.push({date,start:cursor,length:end-cursor})
   capacity+=end-cursor
  }
  for(const e of day.reserved.filter(e=>!own.has(e)).sort((a,b)=>a.start.localeCompare(b.start))){
   record(Math.min(stop,minutes(e.start)))
   cursor=Math.max(cursor,minutes(e.end))
   if(cursor>=stop)break
  }
  record(stop)
  if(capacity>=remaining)break
 }
 const shortfall=Math.max(0,remaining-capacity)
 if(shortfall){
  const already=proposed.reduce((sum,e)=>sum+minutes(e.end)-minutes(e.start),0)
  if(shortfall<15||capacity<=already||capacity<15)return
  remaining=capacity
 }
 // Prefer fewer interruptions. Reserve at least 15 minutes for each
 // remaining gap so the final piece never spills past its boundary.
 gaps.sort((a,b)=>b.length-a.length)
 let needed=0,available=0
 while(available<remaining)available+=gaps[needed++].length
 const slots=[]
 for(const gap of gaps.slice(0,needed)){
  const take=Math.max(15,Math.min(gap.length,remaining-15*(--needed)))
  let start=gap.start
  for(const duration of focusLengths(take)){
   slots.push({date:gap.date,start:clock(start),end:clock(start+duration),duration})
   start+=duration
  }
  remaining-=take
  if(remaining<=0)break
 }
 if(remaining>0)return
 for(const slot of proposed){
  const day=days.get(slot.date)
  day.reserved.splice(day.reserved.indexOf(slot),1)
  day.load--
  day.next=day.first
 }
 for(const slot of slots){
  const day=days.get(slot.date)
  day.reserved.push(slot)
  day.load++
 }
 return {slots,shortfall}
}

function allocate(store,prefs,now,postpone,repack,exact){
 const today=iso(now),weekEnd=shift(today,6),last=shift(today,60)
 const nowMin=now.getHours()*60+now.getMinutes()
 const earliest=exact?nowMin+5:Math.ceil((nowMin+5)/15)*15
 const [start,end]=studyWindow(prefs)
 const saved=new Set(store.plan)
 const active=store.entries.filter(e=>!e.done)
 // Board sprints have a local review horizon, never a fabricated GitHub deadline.
 const sprints=active.filter(e=>saved.has(e.id)&&isIssueSprint(e)&&e.sprintUntil>=today&&e.sprintUntil<=last)
  .map(e=>({id:e.id,title:e.title,date:e.sprintUntil,issue:e.url}))
 const due=active.filter(e=>e.category==='Academic'&&e.date>=today&&e.date<=(e.effort?last:weekEnd))
   .concat(sprints)
   .sort((a,b)=>(a.date+cutoffFor(a,end)).localeCompare(b.date+cutoffFor(b,end))||(b.priority||0)-(a.priority||0)||a.id.localeCompare(b.id))
 if(!due.length)return []
 const linked=new Map()
 for(const e of store.entries)if(e.studyFor&&saved.has(e.id)){
  const blocks=linked.get(e.studyFor)||[]
  blocks.push(e)
  linked.set(e.studyFor,blocks)
 }
 for(const entry of active)if(isIssueSprint(entry))linked.set(entry.id,[entry])
 const movable=new Set()
 if(repack)for(const task of due)for(const e of linked.get(task.id)||[]){
  if(repack!==true&&e.date+e.start>=repack)continue
  if(!e.shared&&!e.done&&(e.date>today||e.date===today&&minutes(e.start)>=earliest))movable.add(e)
 }
 const rows=[],days=new Map()
 const from=minutes(start),until=minutes(end)
 for(let date=today;date<=last;date=shift(date,1)){
  const first=date===today?Math.max(from,earliest):from
  days.set(date,{first,next:first,occupied:[],reserved:[],load:0})
 }
 for(const e of active){
  const day=days.get(e.date)
  if(!day||!e.start||!e.end||(!saved.has(e.id)&&e.category!=='Academic'))continue
  day.occupied.push(e)
  if(!movable.has(e))day.reserved.push(e)
  if(e.studyFor||isIssueSprint(e))day.load++
 }
 const overlaps=(a,b)=>a.date===b.date&&a.start<b.end&&b.start<a.end
 for(const task of due){
  const prior=linked.get(task.id)||[]
  // An approved custom-length block counts its actual minutes, including
  // completed work. Without an estimate a single booking fulfils the draft.
  const covered=prior.reduce((sum,e)=>sum+minutes(e.end)-minutes(e.start),0)
  const remaining=task.effort?Math.max(0,task.effort-covered):prior.length?0:45
  const lengths=focusLengths(remaining),proposed=[]
  const count=prior.length+lengths.length
  const offset=rows.length
  for(let index=0;index<count;index++){
   const old=prior[index]
   if(old?.done)continue
   const duration=old?minutes(old.end)-minutes(old.start):lengths[index-prior.length]
   const cutoff=cutoffFor(task,end)
   // The shared projection deliberately uses default hours. An approved fixed
   // booking may use different private hours, so only an exact cutoff can displace it.
   const limit=task.date+(old?.shared&&!cutoffFor(task,'')?'23:59':cutoff)
   const step=task.steps?.[index]||''
   const base={index,count,duration,step,issue:task.issue,taskId:task.id,title:task.title,due:task.date,cutoff,exact:!!cutoffFor(task,''),blockId:old?.id||''}
   const previous=old?{date:old.date,start:old.start,end:old.end}:null
   const clash=old&&days.get(old.date)?.occupied.find(e=>e!==old&&overlaps(old,e))
   const missed=old&&(old.date<today||old.date===today&&minutes(old.end)<=nowMin)
   let reason=!old?'':missed?'Uncompleted session ended':clash?'Overlaps '+clash.title:
     old.date+old.end>limit?'Deadline moved earlier':old.id===postpone?'You need a later time':
     !old.shared&&(old.start<start||old.end>end)?'Outside study hours':''
   if(movable.has(old)&&!reason)reason='Making room for an earlier deadline'
   // A shared booking requires a separate explicit change. It is never a flexible draft.
   if(old?.shared&&reason){
    rows.push({...base,state:'blocked',previous,reason:reason+'. Review the fixed shared booking.'})
    continue
   }
   if(old&&!reason){
    rows.push({...base,...previous,state:'saved',reason:'Time reserved'})
    continue
   }
   if(task.date===today&&minutes(cutoff)<=nowMin){
    rows.push({...base,state:'blocked',previous,reason:base.exact?'Deadline has passed today. Check for an extension.':'No study hours left today. Review your hours.'})
    continue
   }
   // Earlier deadlines get first choice. Spread sessions across days when slack permits.
   let slot,bestLoad=Infinity
   for(const [d,day] of days){
    if(d>task.date)break
    if(day.load>=bestLoad)continue
    const stop=d===task.date?Math.min(until,minutes(cutoff)):until
    // Reservations only grow. A move can reuse its own old slot, so it
    // must still check earlier candidates skipped by other sessions.
    const first=old?.date===d||duration!==45?day.first:day.next
    for(let t=first;t+duration<=stop;){
     const candidate={date:d,start:clock(t),end:clock(t+duration)}
     const wait=old&&old.id===postpone&&d+candidate.start<old.date+old.end
     const obstacle=wait?old:day.reserved.find(e=>e!==old&&overlaps(e,candidate))
     if(obstacle){
      if(wait&&d<old.date)break
      const free=minutes(obstacle.end)
      t=exact?free:t+Math.ceil((free-t)/15)*15
      if(!old&&duration===45)day.next=t
      continue
     }
     slot=candidate
     bestLoad=day.load
     break
    }
    if(slot&&(old||count>1||repack||bestLoad===0))break
   }
   // A displaced session gets the earliest safe replacement. Do not count it against itself.
   if(!slot){
    rows.push({...base,state:'blocked',previous,reason:(reason?reason+'. ':'')+'No free '+duration+' minutes before the deadline.'})
    continue
   }
   if(old&&old.date===slot.date&&old.start===slot.start&&old.end===slot.end){
    days.get(old.date).reserved.push(old)
    rows.push({...base,...previous,state:'saved',reason:'Time reserved'})
    continue
   }
   const priorDay=old&&days.get(old.date)
   if(priorDay)priorDay.load=Math.max(0,priorDay.load-1)
   const chosen=days.get(slot.date)
   if(!old)proposed.push(slot)
   chosen.reserved.push(slot)
   chosen.load++
   rows.push({...base,...slot,previous,state:old?'move':'new',reason:reason||(count>1?'Earliest available time before deadline':'First free gap on the least busy study day')})
  }
  if(task.effort&&proposed.length<lengths.length&&remaining>=30){
   const parts=fitAcrossGaps(days,task,until,remaining,proposed)
   if(parts){
    const startNew=rows.length-lengths.length
    const template=rows[startNew]
    rows.length=startNew
    parts.slots.forEach((slot,i)=>rows.push({...template,...slot,index:prior.length+i,state:'new',
      reason:parts.slots.length===1?'Fits the exact gap before the deadline':'Split across free gaps before the deadline'}))
    for(const [i,duration] of focusLengths(parts.shortfall).entries()){
     rows.push({...template,index:prior.length+parts.slots.length+i,state:'blocked',duration,
      date:undefined,start:undefined,end:undefined,reason:'No free '+duration+' minutes before the deadline.'})
    }
   }
  }
  // A repaired first session can land after an untouched one. Keep the work
  // instructions in chronological order while preserving calendar event IDs.
  const sequence=rows.splice(offset).sort((a,b)=>((a.date||'z')+a.start).localeCompare((b.date||'z')+b.start))
  const indexes=sequence.map(r=>r.index).sort((a,b)=>a-b)
  const totalCount=prior.length+sequence.filter(r=>!r.blockId).length
  sequence.forEach((row,i)=>{
   row.index=indexes[i]
   row.count=totalCount
   const steps=task.steps||[]
   const stepIndex=steps.length&&row.count>sessionCount(task.effort)?
    Math.floor(row.index*steps.length/row.count):row.index
   row.step=steps[stepIndex]||''
   rows.push(row)
  })
 }
 return rows
}

export function approveWeek(store,prefs,shown,now=new Date(),postpone='',allowPartial=false){
 const latest=planWeek(store,prefs,now,postpone)
 if(JSON.stringify(latest)!==JSON.stringify(shown))return false
 // Only the single-assignment consent path may accept a shortfall.
 if(latest.some(r=>r.state==='blocked')){
  const pending=latest.filter(r=>r.state!=='saved')
  if(allowPartial!==true||postpone||pending.some(r=>r.blockId||r.taskId!==pending[0].taskId))return false
 }
 const changes=latest.filter(r=>r.state==='move'||r.state==='new')
 if(!changes.length)return false
 // Stage all records together. A failed validation leaves the original workspace intact.
 const copy=new CampusStore(store.entries,store.plan)
 for(const r of changes){
  const slot={date:r.date,start:r.start,end:r.end}
  if(r.blockId){
   const entry=copy.entries.find(e=>e.id===r.blockId)
   if(!entry||entry.shared||(entry.studyFor!==r.taskId&&!isIssueSprint(entry)))return false
   Object.assign(entry,slot)
  }else{
   const result=copy.add({...slot,title:('Study · '+r.title).slice(0,180),category:'Schedule',source:'Personal planner',detail:r.step||'Private preparation session',tags:['Study block']})
   if(!result.ok)return false
   Object.assign(result.entry,{studyFor:r.taskId,shared:false,added:now.getTime()})
   copy.plan.push(result.entry.id)
  }
 }
 for(const task of copy.entries.filter(e=>e.steps?.length)){
  const sessions=copy.entries.filter(e=>e.studyFor===task.id&&copy.plan.includes(e.id)&&!e.done)
    .sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))
  const ordered=latest.filter(r=>r.taskId===task.id&&r.state!=='blocked')
  sessions.forEach((e,i)=>{if(!e.shared&&ordered[i])e.detail=ordered[i].step||'Private preparation session'})
 }
 store.entries=copy.entries
 store.plan=copy.plan
 store.version++
 return true
}

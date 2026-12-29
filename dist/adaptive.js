import {iso,shift,minutes,clock,CampusStore} from './core.js'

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

export const devpostLink=url=>typeof url==='string'&&/^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.devpost\.com\/$/.test(url)

export function isIssueSprint(entry){
 return !entry.shared&&entry.source==='Personal planner'&&Array.isArray(entry.tags)&&entry.tags.includes('Study block')&&
  (devpostLink(entry.url)||/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*$/.test(entry.url))&&
  /^\d{4}-\d{2}-\d{2}$/.test(entry.sprintUntil)&&entry.start&&entry.end&&minutes(entry.end)-minutes(entry.start)===45
}

export function planWeek(store,prefs={},now=new Date(),postpone=''){
 const first=allocate(store,prefs,now,postpone,false)
 if(postpone||!first.some(r=>r.state==='blocked')||!first.some(r=>r.state==='saved'))return first
 // First release only the flexible slots inside the blocked deadlines.
 // A later session should not move just because an earlier window is full.
 const horizon=first.filter(r=>r.state==='blocked').map(r=>r.due+r.cutoff).sort().at(-1)
 const targeted=allocate(store,prefs,now,postpone,horizon)
 if(!targeted.some(r=>r.state==='blocked'))return targeted
 // Cascading changes may need a wider window. Keep the original draft on failure.
 const retry=allocate(store,prefs,now,postpone,true)
 return retry.some(r=>r.state==='blocked')?first:retry
}

export const sessions=n=>Number.isInteger(n)&&n>0&&n<=1800?Math.ceil(n/45):1

function allocate(store,prefs,now,postpone,repack){
 const today=iso(now),last=shift(today,60)
 const nowMin=now.getHours()*60+now.getMinutes()
 const earliest=Math.ceil((nowMin+5)/15)*15
 const [start,end]=studyWindow(prefs)
 const saved=new Set(store.plan)
 const active=store.entries.filter(e=>!e.done)
 // Board sprints have a local review horizon, never a fabricated GitHub deadline.
 const sprints=active.filter(e=>saved.has(e.id)&&isIssueSprint(e)&&e.sprintUntil>=today)
  .map(e=>({id:e.id,title:e.title,date:e.sprintUntil,issue:e.url}))
 const due=active.filter(e=>e.category==='Academic'&&e.date>=today&&e.date<=(e.effort?last:shift(today,6)))
   .concat(sprints)
   .sort((a,b)=>(a.date+cutoffFor(a,end)).localeCompare(b.date+cutoffFor(b,end))||(b.priority||0)-(a.priority||0))
 const linked=Map.groupBy(store.entries.filter(e=>e.studyFor&&saved.has(e.id)),e=>e.studyFor)
 for(const entry of active)if(isIssueSprint(entry))linked.set(entry.id,[entry])
 const occupied=active.filter(e=>saved.has(e.id)&&e.start&&e.end&&e.date>=today&&e.date<=last)
 const movable=new Set()
 if(repack)for(const task of due)for(const e of linked.get(task.id)||[]){
  if(repack!==true&&e.date+e.start>=repack)continue
  if(!e.shared&&!e.done&&(e.date>today||e.date===today&&minutes(e.start)>=earliest))movable.add(e)
 }
 const rows=[],reserved=occupied.filter(e=>!movable.has(e))
 const load=new Map()
 for(const e of occupied)if(e.studyFor||isIssueSprint(e))load.set(e.date,(load.get(e.date)||0)+1)
 const overlaps=(a,b)=>a.date===b.date&&a.start<b.end&&b.start<a.end
 for(const task of due){
  const prior=linked.get(task.id)||[],offset=rows.length
  const count=Math.max(prior.length,sessions(task.effort))
  for(let index=0;index<count;index++){
   const old=prior[index]
   if(old?.done)continue
   const cutoff=cutoffFor(task,end)
   const limit=task.date+cutoff
   const base={index,count,issue:task.issue,taskId:task.id,title:task.title,due:task.date,cutoff,exact:!!cutoffFor(task,''),blockId:old?.id||''}
   const previous=old?{date:old.date,start:old.start,end:old.end}:null
   const clash=old&&occupied.find(e=>e!==old&&overlaps(old,e))
   const missed=old&&(old.date<today||old.date===today&&minutes(old.end)<=nowMin)
   const reason=!old?'':missed?'Uncompleted session ended':clash?'Overlaps '+clash.title:
     old.date+old.end>limit?'Deadline moved earlier':old.id===postpone?'You need a later time':
     old.start<start||old.end>end?'Outside study hours':movable.has(old)&&reserved.some(r=>overlaps(old,r))?'Making room for an earlier deadline':''
   if(old&&!reason){
    if(movable.has(old))reserved.push(old)
    rows.push({...base,...previous,state:'saved',reason:'Time reserved'})
    continue
   }
   if(task.date===today&&minutes(cutoff)<=nowMin){
    rows.push({...base,state:'blocked',previous,reason:base.exact?'Deadline has passed today. Check for an extension.':'No study hours left today. Review your hours.'})
    continue
   }
   // Earlier deadlines get first choice. Spread sessions across days when slack permits.
   const options=[]
   for(let d=today;d<=task.date;d=shift(d,1)){
    const stop=Math.min(minutes(end),d===task.date?minutes(cutoff):1440)
    const first=Math.max(minutes(start),d===today?earliest:0)
    for(let t=first;t+45<=stop;t+=15){
     const candidate={date:d,start:clock(t),end:clock(t+45)}
     if(old&&old.id===postpone&&d+candidate.start<old.date+old.end)continue
     if(reserved.some(e=>e!==old&&overlaps(e,candidate)))continue
     options.push(candidate)
     break
    }
    if(options.length&&(old||count>1||repack))break
   }
   // A displaced session gets the earliest safe replacement. Do not count it against itself.
   if(!old&&count===1)options.sort((a,b)=>(load.get(a.date)||0)-(load.get(b.date)||0))
   const slot=options[0]
   if(!slot){
    rows.push({...base,state:'blocked',previous,reason:(reason?reason+'. ':'')+'No free 45 minutes before the deadline.'})
    continue
   }
   if(movable.has(old)&&old.date===slot.date&&old.start===slot.start&&old.end===slot.end){
    reserved.push(old)
    rows.push({...base,...previous,state:'saved',reason:'Time reserved'})
    continue
   }
   if(old)load.set(old.date,Math.max(0,(load.get(old.date)||0)-1))
   reserved.push(slot)
   load.set(slot.date,(load.get(slot.date)||0)+1)
   rows.push({...base,...slot,previous,state:old?'move':'new',reason:reason||(count>1?'Earliest available time':'First free gap on the least busy study day')})
  }
  // Keep steps chronological after a repair without changing calendar event IDs.
  const ordered=rows.splice(offset).sort((a,b)=>((a.date||'z')+a.start).localeCompare((b.date||'z')+b.start))
  const indexes=ordered.map(r=>r.index).sort((a,b)=>a-b)
  ordered.forEach((r,i)=>rows.push({...r,index:indexes[i],step:task.steps?.[indexes[i]]||''}))
 }
 return rows
}

export function approveWeek(store,prefs,shown,now=new Date(),postpone=''){
 const latest=planWeek(store,prefs,now,postpone)
 if(JSON.stringify(latest)!==JSON.stringify(shown))return false
 if(latest.some(r=>r.state==='blocked'))return false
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
  const blocks=copy.entries.filter(e=>e.studyFor===task.id&&copy.plan.includes(e.id)&&!e.done)
    .sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))
  const ordered=latest.filter(r=>r.taskId===task.id&&r.state!=='blocked')
  blocks.forEach((e,i)=>{if(ordered[i])e.detail=ordered[i].step||'Private preparation session'})
 }
 store.entries=copy.entries
 store.plan=copy.plan
 store.version++
 return true
}

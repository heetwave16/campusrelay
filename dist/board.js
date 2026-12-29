import {studyWindow,isIssueSprint} from './adaptive.js'
import {extractNotice,CampusStore,iso,shift,personalBrief,validateEntry,cleanEntry,findStudySlots,discoverCourseCodes} from './core.js'
const key='campusrelay-v3'
let saved,revision=0,stale=false,unsaved=false
function readWorkspace(raw){
 if(raw==null)return null
 const data=JSON.parse(raw)
 if(!Array.isArray(data?.entries)||!Array.isArray(data.plan)||
   data.revision!==undefined&&(!Number.isSafeInteger(data.revision)||data.revision<0))
   throw Error('Invalid workspace')
 const ids=new Set(data.entries.map(e=>e?.id))
 if(ids.size!==data.entries.length||data.entries.some(e=>!/^local-[a-z0-9-]{1,80}$/i.test(e?.id)||validateEntry(e))||
    data.plan.some(id=>!ids.has(id)))throw Error('Damaged workspace')
 return data
}
try{
 const raw=localStorage.getItem(key)
 saved=raw==null?JSON.parse(localStorage.getItem('campusrelay-v2')||'null'):readWorkspace(raw)
}catch(error){
 if(error.name!=='SecurityError'&&typeof document!=='undefined'){
  const el=document.querySelector('#storage')
  if(el){el.hidden=false;el.textContent='Cannot read your saved plan. Check browser storage. Existing data has been left untouched.'}
 }
}
export let day=iso(new Date())
export function restore(data){
 const entries=[],seen=new Set(),links=new Map()
 for(const item of Array.isArray(data?.entries)?data.entries:[]){
  if(!item||!/^local-[a-z0-9-]{1,80}$/i.test(item?.id)||item.sample||seen.has(item.id)||validateEntry(item))continue
  seen.add(item.id)
  if(item.studyFor)links.set(item.id,item.studyFor)
  entries.push({...cleanEntry(item,item.id),done:item.done===true,shared:item.shared===true,added:Number(item.added)||0})
  if(isIssueSprint(item))entries.at(-1).sprintUntil=item.sprintUntil
 }
 for(const entry of entries){
  const link=links.get(entry.id)
  if(link&&!entry.shared&&entry.source==='Personal planner'&&entry.tags.includes('Study block')&&entry.start&&entry.end&&
    entries.some(task=>task.id===link&&task.category==='Academic'))entry.studyFor=link
 }
 return new CampusStore(entries,Array.isArray(data?.plan)?data.plan:[])
}
export const store=restore(saved)
revision=Number(saved?.revision)||0
const strings=a=>Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.length<=100):[]
function readPrefs(input){
 const [studyStart,studyEnd]=studyWindow(input||{})
 const estimates=Object.fromEntries(Object.entries(input?.estimates||{}).filter(([k,v])=>/^[a-z]{1,24}$/.test(k)&&Number.isInteger(v)&&v>0&&v<=1800).slice(0,20))
 return {estimates,interests:strings(input?.interests),courses:strings(input?.courses),studyStart,studyEnd}
}
export const prefs=readPrefs(saved?.prefs)
export const workspaceState={mode:'default',reason:''}
export let priorMode=null
export function undoWorkspaceMode(){
 if(!priorMode)return
 Object.assign(workspaceState,priorMode)
 priorMode=null
 document.dispatchEvent(new Event('campuschange'))
}
export function setWorkspaceMode(mode='default',reason=''){
 const allowed=['default','exam_crunch','conflict_triage','opportunity_discovery']
 const next=allowed.includes(mode)?mode:'default'
 const previous=workspaceState.mode
 if(previous!==next)priorMode={...workspaceState}
 workspaceState.mode=next
 workspaceState.reason=String(reason||'').slice(0,200)
 if(typeof document!=='undefined')document.dispatchEvent(new Event('campuschange'))
 return {previous,mode:next,reason:workspaceState.reason}
}
export function persist(rollback){
 let ok=true
 try{
 const previous=readWorkspace(localStorage.getItem(key))
 stale=(previous?.revision||0)!==revision
 if(stale)throw Error('Stale tab')
 localStorage.setItem(key,JSON.stringify({entries:store.entries,plan:store.plan,prefs,revision:revision+1}))
 revision++
 }catch{
  ok=false
  if(rollback)rollback()
 }
 if(ok||!rollback)unsaved=!ok
 if(typeof document!=='undefined'){
 if(ok||!rollback)document.dispatchEvent(new Event('campuschange'))
 const el=document.querySelector('#storage')
 if(el){
   el.hidden=ok
   el.textContent=ok?'':stale?'Another tab changed your workspace. Export edits before reloading.':rollback?'Nothing saved. Check browser storage and free space before trying again.':'Changes are in this tab only. Export before closing or reloading.'
 }
 }
 return ok
}
if(typeof window!=='undefined'&&window.addEventListener){
 const checkDay=()=>{
  const now=iso(new Date())
  if(now!==day){day=now;document.dispatchEvent(new Event('campuschange'))}
 }
 window.addEventListener('focus',checkDay)
 document.addEventListener('visibilitychange',checkDay)
 window.setInterval(checkDay,30000)
 window.addEventListener('storage',e=>{
  if(e.key!==key&&e.key!==null)return
  const el=document.querySelector('#storage')
  try{
   const data=readWorkspace(localStorage.getItem(key))
   if(data?.revision===revision)return
   if(unsaved||data&&(!Number.isSafeInteger(data.revision)||!Array.isArray(data.entries)))throw Error()
   const next=restore(data)
   store.entries=next.entries
   store.plan=next.plan
   store.version++
   revision=data?.revision||0
   Object.assign(prefs,readPrefs(data?.prefs))
   if(el)el.hidden=true
   document.dispatchEvent(new Event('campusremote'))
   document.dispatchEvent(new Event('campuschange'))
  }catch{
   if(el){el.hidden=false;el.textContent='Another tab changed your workspace. Export unsaved edits before reloading.'}
  }
 })
}
export function visible(){return store.entries}
export function shared(){return visible().filter(e=>e.shared===true)}
export function readPlan(){
 const rows=shared().filter(e=>store.plan.includes(e.id)&&!e.done).map(({providerId,added,...e})=>e)
 return {
  version:store.version,
  plan:rows,
  conflicts:personalBrief(rows,store.plan,day).clashes,
  freeSlots:findStudySlots(rows,store.plan,day,45,shift(day,2),3),
  day,
  workspaceMode:workspaceState.mode,
  scope:'Only explicitly shared items. Private events may also conflict.'
 }
}
export function savePlan(id,v){
 if(!shared().some(e=>e.id===id&&!e.done))return {ok:false,reason:'Unavailable record'}
 const r=store.save(id,v)
 if(!r.ok)return r
 const durable=persist()
 const {providerId,added,...entry}=r.entry
 return {...r,entry,conflicts:readPlan().conflicts,durable}
}
export function buildSlyContext(){
 const privateEntries=visible().filter(e=>!e.shared&&!e.done)
 const interestTags=publicTags(prefs.interests)
 const skillTags=interestTags.slice()
 return {
  private_schedule:privateEntries.filter(e=>e.date).map(e=>({title:e.title,date:e.date,start:e.start,end:e.end,room:e.room||''})),
  raw_personal_notices:privateEntries.map(e=>({id:e.id,title:e.title,source:e.source,detail:e.detail.slice(0,240)})),
  private_grades_note:'Student GPA, advising notes, and unshared inbox items remain local-only in sly_data.',
  local_free_slots:findStudySlots(visible(),store.plan,day,45,shift(day,3),3).slice(0,6),
  interest_tags:interestTags,
  skill_tags:skillTags
 }
}
export function loadDemoScenario(today=day){
 const demoItems=[
  {category:'Academic',courseCode:'CS 301',title:'CS 301 · Distributed Systems Lab 3 Due',date:shift(today,2),start:'',end:'',source:'Demo · Course Syllabus',detail:'Submit Raft consensus lab and written design memo. Course code CS 301.',tags:['CS 301','deadline','Python'],shared:true,planned:false},
  {category:'Schedule',courseCode:'DES 204',room:'Studio 3B',title:'DES 204 · Design Studio Critique',date:shift(today,1),start:'10:00',end:'11:30',source:'Demo · Department Timetable',detail:'Mid-semester studio critique in Studio 3B. Bring printed layout sheets.',tags:['DES 204','Studio 3B'],shared:true,planned:true},
  {category:'Schedule',courseCode:'CS 301',room:'Lab 402',title:'CS 301 · Systems Lab Checkoff',date:shift(today,1),start:'11:00',end:'12:00',source:'Demo · Lab Calendar',detail:'In-person lab checkoff in Lab 402 (overlaps Studio Critique by 30 min).',tags:['CS 301','Lab 402'],shared:true,planned:true},
  {category:'Academic',courseCode:'MATH 210',room:'Hall B',title:'MATH 210 · Linear Algebra Midterm Exam',date:shift(today,3),start:'14:00',end:'16:00',source:'Demo · Exam Timetable',detail:'Closed-book midterm in Hall B covering eigenvalues and SVD.',tags:['MATH 210','exam'],shared:true,planned:true},
  {category:'Schedule',room:'Advising Room 12',title:'Private · Academic Standing & Advising Review',date:today,start:'16:00',end:'16:30',source:'Demo · Private Advising',detail:'Private GPA and graduation audit review. Kept private (not shared with AI).',tags:['Private'],shared:false,planned:true},
  {category:'Opportunity',title:'Campus Open-Source & Python Sprint',date:shift(today,4),start:'17:00',end:'19:00',source:'Demo · Student Computing Club',detail:'Build and ship good first issues with campus mentors. Great match for Python and TypeScript.',tags:['Python','TypeScript','hackathon'],shared:true,planned:false},
  {category:'Resource',courseCode:'CS 301',title:'CS 301 · MIT Distributed Systems Lecture Notes',date:'',start:'',end:'',source:'Demo · Course Reading List',url:'https://pdos.csail.mit.edu/6.824/',detail:'Reference lecture notes and lab reading for CS 301.',tags:['CS 301','Systems'],shared:true,planned:false}
 ]
 let added=0
 for(const item of demoItems){
  if(store.entries.some(e=>e.title===item.title&&e.date===item.date))continue
  const parsed=extractNotice([item.title,item.date,item.start,item.end,item.room,item.detail].filter(Boolean).join('\n'),new Date(today+'T12:00:00'))
  const res=store.add({...item,date:parsed.date||item.date,start:parsed.start||item.start,end:parsed.end||item.end,courseCode:parsed.courseCode||item.courseCode})
  if(res.ok){
   res.entry.shared=item.shared
   res.entry.added=Date.now()
   if(item.planned&&item.date)store.save(res.entry.id,store.version)
   added++
  }
 }
 for(const code of ['CS 301','DES 204','MATH 210']){
  if(!prefs.courses.includes(code))prefs.courses.push(code)
 }
 persist()
 return added
}

export const languages=['Any','Python','TypeScript','JavaScript','Java','Go','Rust','C++','C','Swift','Kotlin','Dart','Ruby','PHP']
export function publicTags(values){
 return languages.slice(1).filter(lang=>values.some(v=>typeof v==='string'&&v.toLowerCase()===lang.toLowerCase())).slice(0,8)
}

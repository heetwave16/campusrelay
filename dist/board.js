import {CampusStore,iso,personalBrief,validateEntry,cleanEntry} from './core.js'
const key='campusrelay-v3'
let saved,revision=0
try{saved=JSON.parse(localStorage.getItem(key)||localStorage.getItem('campusrelay-v2')||'null')}catch{}
export let day=iso(new Date())
export function restore(data){
 const entries=[],seen=new Set()
 for(const item of Array.isArray(data?.entries)?data.entries:[]){
  if(!/^local-[a-z0-9-]{1,80}$/i.test(item?.id)||item.sample||String(item.providerId||'').startsWith('local-relay:')||seen.has(item.id)||validateEntry(item))continue
  seen.add(item.id)
  entries.push({...cleanEntry(item,item.id),done:item.done===true,shared:item.shared===true,added:Number(item.added)||0})
 }
 return new CampusStore(entries,Array.isArray(data?.plan)?data.plan:[])
}
export const store=restore(saved)
revision=Number(saved?.revision)||0
const strings=a=>Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.length<=100):[]
export const prefs={interests:strings(saved?.prefs?.interests),courses:strings(saved?.prefs?.courses)}
export function persist(){
 let ok=true
 try{
 const previous=JSON.parse(localStorage.getItem(key)||'null')
 if((previous?.revision||0)!==revision)throw Error('Stale tab')
 localStorage.setItem(key,JSON.stringify({entries:store.entries,plan:store.plan,prefs,revision:revision+1}))
 revision++
 }catch{ok=false}
 if(typeof document!=='undefined'){
 document.dispatchEvent(new Event('campuschange'))
 const el=document.getElementById('storage')
 if(el&&!ok){el.hidden=false;el.textContent='Changes could not be saved. Download notices before reloading. Check other tabs and storage space.'}
 }
 return ok
}
if(typeof window!=='undefined'&&window.addEventListener){
 window.addEventListener('focus',()=>{const now=iso(new Date());if(now!==day){day=now;document.dispatchEvent(new Event('campuschange'))}})
 window.addEventListener('storage',e=>{if(e.key===key){const el=document.getElementById('storage');if(el){el.hidden=false;el.textContent='Another tab changed your workspace. Reload before editing.'}}})
}
export function visible(){return store.entries}
export function shared(){return visible().filter(e=>e.shared===true)}
export function readPlan(){const rows=shared().filter(e=>store.plan.includes(e.id)&&!e.done).map(({providerId,added,...e})=>e);return {version:store.version,plan:rows,conflicts:personalBrief(rows,store.plan,day).clashes,day,scope:'Only explicitly shared items. Private events may also conflict.'}}
export function savePlan(id,v){if(!shared().some(e=>e.id===id&&!e.done))return {ok:false,reason:'Unavailable record'};const r=store.save(id,v);if(!r.ok)return r;const durable=persist();const {providerId,added,...entry}=r.entry;return {...r,entry,conflicts:readPlan().conflicts,durable}}

// An intervening user edit invalidates the undo snapshot rather than overwriting it.
let undoPoint
export function canUndoAgent(){return undoPoint?.version===store.version}
export function undoAgent(){
 if(!canUndoAgent())return false
 store.entries=undoPoint.entries;store.plan=undoPoint.plan
 undoPoint=null;store.version++;persist();return true
}
export function agentWrite(operation){
 const before=structuredClone({entries:store.entries,plan:store.plan})
 const result=operation()
 if(!result.ok)return result
 undoPoint={...before,version:store.version}
 return {ok:true,version:store.version,durable:persist()}
}

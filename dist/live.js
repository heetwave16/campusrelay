// @ts-check
import {clock,minutes,shift,extractNotice,parseCalendar,prepareImport,validateEntry} from './core.js'

/** @typedef {'workspace'|'opportunity'|'local'} Lane */
/** @typedef {{lane:Lane,message:string,time:number}} Activity */
/** @typedef {{id:string,kind:string,phase:string,agent?:string,status?:string,network?:string}} Span */
/** @typedef {{date:string,start:string,end:string}} WindowSlot */

// One bounded, in-memory feed. Never retain model prompts, tool results or provider payloads.
export function createActivity(){
 /** @type {Activity[]} */
 const history=[]
 /** @type {Map<string,Activity>} */
 const active=new Map()
 /** @type {Set<()=>void>} */
 const listeners=new Set()
 /** @param {string} message @param {Lane} [lane] @param {string} [key] */
 function report(message,lane='local',key=''){
  const item={message,lane,time:Date.now()}
  history.unshift(item)
  history.length=Math.min(history.length,24)
  if(key)active.set(key,item)
  listeners.forEach(fn=>fn())
 }
 /** @param {string} key @param {string} message */
 function finish(key,message){
  const item=active.get(key)
  if(!item)return
  active.delete(key)
  report(message,item.lane)
 }
 const names=new Map([
  ['campus_coordinator','Coordinator'],['academic_agent','Academic agent'],
  ['schedule_agent','Schedule agent'],['resource_agent','Resource agent'],
  ['opportunity_agent','Opportunity agent'],['opportunity_guide','Opportunity guide'],
  ['directory_search','Directory search']
 ])
 /** @param {Span} span */
 function trace(span){
  const peer=span.network==='opportunity_board'
  const name=span.kind==='agent'?names.get(span.agent||''):peer&&span.kind==='remote_call'?'Board request':null
  if(!name)return
  const key='agent:'+span.id
  if(span.phase==='start')report(name+' working…',peer?'opportunity':'workspace',key)
  if(span.phase==='end')finish(key,name+(span.status==='ok'?' finished':' interrupted'))
 }
 /** @param {()=>void} fn */
 function subscribe(fn){listeners.add(fn);fn();return ()=>listeners.delete(fn)}
 return {report,finish,trace,subscribe,history,active}
}
export const activity=createActivity()

// Schedule the first arrival over the current suggestion, not a hard-coded hour.
/** @param {string} today @param {WindowSlot|undefined} slot */
export function relayMessages(today,slot){
 const date=slot?.date||shift(today,1), start=minutes(slot?.start||'09:00')
 const stamp=(/** @type {number} */ offset)=>date.replaceAll('-','')+'T'+clock(start+offset).replace(':','')+'00'
 return [
  {channel:'Calendar',raw:`BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:DES 204 · Portfolio review\nDTSTART:${stamp(0)}\nDTEND:${stamp(60)}\nLOCATION:Design studio B\nEND:VEVENT\nEND:VCALENDAR`},
  {channel:'Slack',raw:`DES 204 · Seminar moved to Room 312\nRoom change from Studio A. Meet on ${date} from ${clock(start+30)} to ${clock(start+90)}. Bring your sketches.`},
  {channel:'Gmail',raw:`DES 204 · Submit your field journal\nProfessor Lin: The revised deadline is ${date}. Upload your research notes and two annotated drawings.`},
  {channel:'Opportunity Board',raw:`Student design workshop · Accessible maps\nOpportunity for student designers and Python contributors. Apply by ${shift(date,2)} to help map accessible routes on campus.`}
 ]
}
/** @param {import('./core.js').CampusStore} store @param {{channel:string,raw:string}} event @param {string} today */
export function ingestRelay(store,event,today){
 const {channel,raw}=event
 const providerId=`local-relay:${today}:${channel}`
 if(store.entries.some(e=>e.providerId===providerId))return null
 const input=channel==='Calendar'?parseCalendar(raw).out[0]:extractNotice(raw)
 if(!input)throw Error('Unreadable calendar event')
 const record=prepareImport({...input,source:channel+' · Local relay',providerId,
  tags:input.category==='Opportunity'?['Design','Python']:['DES 204']})
 const error=validateEntry(record)
 if(error)throw Error(error)
 const result=store.add(record)
 if(!result.ok||!result.entry)throw Error(result.reason)
 const entry=Object.assign(result.entry,{added:Date.now(),shared:false})
 if(entry.date){
  const saved=store.save(entry.id,store.version)
  if(!saved.ok)throw Error(saved.reason)
 }
 return entry
}

// @ts-check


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

// @ts-check
import {activity} from './live.js'

/** @param {HTMLElement} root */
export function mountTelemetry(root){
 const status=root.querySelector('output'),list=root.querySelector('ol')
 if(!status||!list)return
 const output=status,log=list
 const time=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'})
 // Local calculations finish in a single task. Present their actual milestones
 // in order, without throttling the store or delaying real network spans.
 /** @type {string[]} */
 let batch=[]
 let timer=0
 function paint(){
  window.clearTimeout(timer)
  const running=[...activity.active.values()]
  for(const badge of root.querySelectorAll('[data-lane]')){
   badge.classList.toggle('working',running.some(item=>item.lane===badge.getAttribute('data-lane')))
  }
  const latest=activity.history[0]
  const current=running.at(-1)
  const milestones=batch.filter(message=>message.endsWith('…')).slice(-3)
  batch=[]
  function advance(){
   output.textContent=current?.message||milestones.shift()||latest?.message||'No recent activity'
   if(!current&&output.textContent!==latest?.message&&latest)timer=window.setTimeout(advance,320)
  }
  advance()
  output.classList.toggle('working',!!current)
  if(log.parentElement?.hasAttribute('open'))paintLog()
 }
 function paintLog(){
  log?.replaceChildren(...activity.history.map(item=>{
   const row=document.createElement('li'),stamp=document.createElement('time')
   stamp.textContent=time.format(item.time)
   row.append(stamp,item.message)
   return row
  }))
 }
 log.parentElement?.addEventListener('toggle',paintLog)
 activity.subscribe(()=>{
  if(!batch.length)queueMicrotask(paint)
  batch.push(activity.history[0]?.message||'')
 })
}

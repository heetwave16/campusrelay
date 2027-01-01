import assert from 'node:assert/strict'
import {planWeek} from '../dist/adaptive.js'

// Compare the same synthetic term workload across changes. Excludes DOM and I/O.
const now=new Date('2026-12-28T08:00')
for(const size of [10,20,30]){
 const entries=Array.from({length:size},(_,i)=>({
  id:'local-'+i,category:'Academic',date:'2027-02-26',effort:1800,title:'Test '+i,tags:[]
 }))
 const samples=[]
 let rows
 for(let i=0;i<11;i++){
  const start=performance.now()
  rows=planWeek({entries,plan:[]},{},now)
  samples.push(performance.now()-start)
 }
 const blocked=rows.filter(r=>r.state==='blocked').length
 const blockedMinutes=rows.reduce((n,r)=>n+(r.state==='blocked'?r.duration:0),0)
 for(const task of entries)assert.equal(rows.filter(r=>r.taskId===task.id).reduce((n,r)=>n+r.duration,0),task.effort)
 if(size===30){
  // All 61 study days have 660 usable minutes. Each has a 30-minute tail.
  assert.equal(rows.length,1221)
  assert.equal(blocked,306)
  assert.equal(blockedMinutes,30*1800-61*660)
 }else{
  assert.equal(rows.length,size*40)
  assert.equal(blocked,0)
 }
 samples.sort((a,b)=>a-b)
 console.log({tasks:size,rows:rows.length,blocked,blockedMinutes,medianMs:+samples[5].toFixed(2),runs:samples.length})
}

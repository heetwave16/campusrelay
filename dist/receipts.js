import {digest} from './intake.js'
export class Journal{
 rows=[]
 tail=Promise.resolve()
 append(event){
  const payload=JSON.stringify({seq:event.seq,at:event.wall,kind:event.kind,action:event.action,effect:event.effect,status:event.status,decision:event.decision,allowed:event.allowedKeys,withheld:event.withheldKeys})
  return this.tail=this.tail.then(async()=>{
   const prev=this.rows.at(-1)?.hash||''
   this.rows.push({payload,hash:await digest(prev+payload)})
  })
 }
 async verify(tamper=false){
  await this.tail
  let prev=''
  for(const [i,row] of this.rows.entries()){
   prev=await digest(prev+row.payload+(tamper&&i===0?'x':''))
   if(prev!==row.hash)return false
  }
  return !tamper||this.rows.length>0
 }
}
export function receipts(engine){
 const log=new Journal(),panel=document.createElement('section'),summary=document.createElement('p'),status=document.createElement('p')
 document.querySelector('#ns-spec-selftests')?.after(panel)
 panel.className='ns-inspector-card'
 panel.append(summary)
 for(const [label,change] of [['Verify receipts',false],['+1 byte Tamper Test',true]]){
  const b=document.createElement('button')
  b.textContent=label;b.type='button'
  b.onclick=async()=>{const ok=await log.verify(change);status.textContent=change&&!ok?'PASS · altered copy rejected':ok&&!change?'PASS · chain intact':'FAIL · verification mismatch'}
  panel.append(b)
 }
 panel.append(status)
 const collect=e=>{
  if(['action_catalog','consent','sly_data_filter','action_receipt','spec_selftest'].includes(e.kind))
   log.append(e).then(()=>summary.textContent='SHA-256 · '+log.rows.length+' session receipts · '+log.rows.at(-1).hash.slice(0,16))
 }
 engine.trace.events.forEach(collect)
 engine.trace.addEventListener('event',e=>collect(e.detail))
}

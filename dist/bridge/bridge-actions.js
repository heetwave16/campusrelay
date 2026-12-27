// This bridge deliberately has no imports from board.js or access to user records.
import {peerURL} from '../peer-config.js'
export function registerActions(actions) {
  actions.register({name:'check_availability',effect:'read',availability:'bridge',callerOrigins:['https://heetwave16.github.io'],
    description:'Check a proposed time range against caller-supplied anonymous busy intervals in minutes from midnight. No student data access.',
    inputSchema:{type:'object',properties:{start:{type:'integer',minimum:0,maximum:1439},end:{type:'integer',minimum:1,maximum:1440},busy:{type:'string',maxLength:1000}},required:['start','end','busy'],additionalProperties:false},
    execute:({start,end,busy})=>{
      const spans=busy?busy.split(',').map(s=>s.split('-').map(Number)):[]
      if(end<=start||spans.some(a=>a.length!==2||!a.every(Number.isInteger)||a[0]<0||a[1]>1440||a[1]<=a[0]))return {ok:false}
      return {ok:true,available:!spans.some(([a,b])=>a<end&&b>start)}
    }})
  actions.register({
    name:'search_campus', effect:'read', availability:'bridge', callerOrigins:['https://heetwave16.github.io'],
    description:'Describe the public campus service and its linked opportunity board. Personal records are always private to the main site.',
    inputSchema:{type:'object',properties:{category:{type:'string',enum:['All','Academic','Schedule','Opportunity','Resource']},query:{type:'string',maxLength:200}},additionalProperties:false},
    execute:()=>({ok:true,records:[],peerBoard:peerURL?new URL(peerURL).origin:'',notice:'This public bridge cannot read student records or plans. Open CampusRelay directly to search items you choose to share with your model.'})
  })
}

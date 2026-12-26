// This bridge deliberately has no imports from board.js or access to user records.
import {peerURL} from '../peer-config.js'
export function registerActions(actions) {
  actions.register({
    name:'search_campus', effect:'read', availability:'bridge', callerOrigins:['*'],
    description:'Describe the public campus service and its linked opportunity board. Personal records are always private to the main site.',
    inputSchema:{type:'object',properties:{category:{type:'string',enum:['All','Academic','Schedule','Opportunity','Resource']},query:{type:'string',maxLength:200}},additionalProperties:false},
    execute:()=>({ok:true,records:[],peerBoard:peerURL?new URL(peerURL).origin:'',notice:'This public bridge cannot read student records or plans. Open CampusRelay directly to search items you choose to share with your model.'})
  })
}

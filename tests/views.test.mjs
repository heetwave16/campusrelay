import {store,day} from '../dist/board.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
test('render all destinations, review a conflict, update plan and open study editor',async()=>{
 const nodes={},events={}
 globalThis.document={getElementById(id){return nodes[id]??={innerHTML:'',textContent:'',showModal(){this.open=true},close(){this.open=false}}},addEventListener(k,fn){events[k]=fn},dispatchEvent(e){events[e.type]?.()},querySelector(s){return this.getElementById(s.slice(1))}}
 globalThis.window={scrollTo(){}}
 await import('../dist/app.js')
 const click=(action,id='')=>events.click({target:{closest:()=>({dataset:{do:action,id}})}})
 assert.match(nodes.screen.innerHTML,/Set up your workspace/)
 assert.doesNotMatch(nodes.screen.innerHTML,/sample campus|demo|DSA revision/i)
 const ids=['14:00','14:30'].map(start=>store.add({title:'Test event '+start,source:'Test',category:'Schedule',start,end:'15:00',date:day,detail:''}).entry.id)
 store.plan=ids;events.campuschange()
 assert.match(nodes.screen.innerHTML,/30 min overlap/)
 for(let [i,title] of ['Your daily brief','Campus inbox','Plan your week','Opportunities','Learning resources','Agent workspace','Connected sources','Your courses'].entries()){
 await click('page',String(i));assert.ok(nodes.screen.innerHTML.includes('<h1>'+title+'</h1>'))}
 await click('page','5');await click('answer','Conflicts');assert.match(nodes.answer.innerHTML,/30 min overlap/)
 await click('resolve',ids.join('|'));assert.match(nodes.inside.innerHTML,/Test event/);await click('toggle',ids[1])
 await click('page','0');assert.doesNotMatch(nodes.screen.innerHTML,/30 min overlap/)
 assert.equal(store.plan.length,1)
 await click('focus','2027-01-01|11:00|11:45|');assert.match(nodes.inside.innerHTML,/11:45/)
})

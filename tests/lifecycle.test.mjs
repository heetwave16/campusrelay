import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {canUseByokCookie} from '../dist/runtime/byok.js'
test('saved notices persist, a stale tab cannot overwrite newer data',async()=>{
 const data=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 const a=await import('../dist/board.js?a'),b=await import('../dist/board.js?b')
 const entry=a.store.add({title:'Private',source:'Test',detail:'',category:'Resource',providerId:'Drive:test'}).entry
 assert.equal(a.persist(),true)
 assert.equal(b.persist(),false)
 const c=await import('../dist/board.js?c')
 assert.equal(c.store.entries[0].providerId,entry.providerId)
 assert.equal(c.shared().length,0)
})
test('no connector credentials are mirrored into model cookies',()=>{
 globalThis.location={hostname:'127.0.0.1'}
 assert.equal(canUseByokCookie(),false)
})
test('network routing is local and peer action policies are closed',async()=>{
 const read=async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8'))
 const main=await read('../dist/agent-manifest.json')
 assert.deepEqual(main.allowed_peers,['http://127.0.0.1:8788'])
 assert.equal(main.peer_policy.mode,'closed')
 const peer=await read('../../campusrelay-peer/dist/agent-manifest.json')
 assert.deepEqual(peer.allowed_peers,[])
 assert.equal(peer.peer_policy.mode,'closed')
})

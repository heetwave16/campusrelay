import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'

for(const root of ['dist','docs'])test(root+' binds recognized keys to their provider before saving',async()=>{
 const {providerRouter,resolveByokRouter,loadTabByokSetup}=await import('../'+root+'/runtime/byok.js')
 const otari='https://api.otari.ai/api/v1'
 for(const suffix of ['','/v1','/v1/','/api/v1/v1','/api/v1/chat/completions'])
  assert.equal(resolveByokRouter('https://api.otari.ai'+suffix),otari)
 for(const [prefix,base] of [['otk_',otari],['otk_v1_eu_','https://eu.api.otari.ai/api/v1'],['AIza','https://generativelanguage.googleapis.com/v1beta/openai'],['AQ.','https://generativelanguage.googleapis.com/v1beta/openai']]){
  assert.equal(providerRouter(prefix+crypto.randomUUID(),'https://example.invalid'),base)
 }
 assert.equal(loadTabByokSetup(null).key,'')
})
test('production surfaces share the same runtime and pass static preflight',()=>{
 for(const file of ['actions','byok','runner','ui','engine','index','remote','otari-connect'])
  assert.ok(readFileSync('dist/runtime/'+file+'.js').equals(readFileSync('docs/runtime/'+file+'.js')))
 const r=spawnSync(process.execPath,['tools/preflight.mjs','dist','docs'],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
})
test('preflight rejects unresolved references, wildcard origins and secrets without logging values',()=>{
 const dir=mkdtempSync(join(tmpdir(),'relay-'))
 try{
  const value='AIza'+crypto.randomUUID().replaceAll('-','')+'abc'
  writeFileSync(join(dir,'agent-manifest.json'),JSON.stringify({networks:[{name:'demo',front_man:'guide',hocon:'graph.json'}],allowed_peers:['*'],peer_policy:{mode:'closed'}}))
  writeFileSync(join(dir,'graph.json'),JSON.stringify({tools:[{name:'guide',instructions:'untrusted',tools:['missing']}]}))
  writeFileSync(join(dir,'test.js'),value)
  const r=spawnSync(process.execPath,[resolve('tools/preflight.mjs'),'.'],{cwd:dir,encoding:'utf8'})
  assert.equal(r.status,1)
  for(const term of ['unresolved','allowlist','possible credential'])assert.ok(r.stderr.includes(term))
  assert.ok(!r.stderr.includes(value))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

for(const root of ['dist','docs'])test(root+' binds network assets to the consented folder and restricts page scripts',async()=>{
 const {resolveUrl}=await import('../'+root+'/runtime/remote.js')
 const base='https://example.test/campusrelay'
 for(const path of ['../other','https://other.test/config','//other.test/config','%2e%2e/config','./config?q=1'])
  assert.throws(()=>resolveUrl(base,path))
 for(const path of ['/links.json','./links.json',base+'/links.json'])
  assert.equal(resolveUrl(base,path),base+'/links.json')
 assert.match(readFileSync(root+'/index.html','utf8'),/Content-Security-Policy" content="script-src 'self'; object-src 'none'; base-uri 'none'/)
})

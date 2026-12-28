import {test} from 'node:test'
import assert from 'node:assert/strict'
import {models,endpoint,modelId,safeBase,google} from '../dist/runtime/catalog.js'
import {parseDrop,isStudy} from '../dist/space.js'
import {findStudySlots,nextMinute,iso,shift} from '../dist/core.js'
import {loadTabByokSetup} from '../dist/runtime/byok.js'
test('key routing and chat ranking respect endpoint boundaries',()=>{
 for(const [prefix,host] of Object.entries({'sk-or-':'openrouter.ai','sk-':'api.openai.com','sk-ant-':'api.anthropic.com','tk_':'api.otari.ai','otk_v1_eu_':'eu.api.otari.ai','gsk_':'api.groq.com',AIza:'generativelanguage.googleapis.com'}))
   assert.equal(new URL(endpoint(prefix+crypto.randomUUID())).host,host)
 const catalog=models({models:[{name:'models/embedding'},{name:'models/large'},{name:'models/flash-new',capabilities:{tools:true}},{id:'models/voice',supportedGenerationMethods:['embedContent']}]},google)
 assert.deepEqual(catalog.map(m=>m.id),['flash-new','large'])
 assert.equal(modelId('models/foo','https://example.org'),'models/foo')
 assert.equal(models({data:[{id:'connected',byok:true}]},endpoint('otk_'))[0].free,true)
 assert.throws(()=>safeBase('http://untrusted.example'))
 assert.throws(()=>safeBase('https://host.example?query=x'))
})
test('legacy AI Studio profiles migrate in browser storage',()=>{
 const key='nsweb-byok-profiles-v1'
 const data=new Map([[key,JSON.stringify({selectedId:'a',profiles:[{id:'a',router:google,model:'models/flash'}]})]])
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 assert.equal(loadTabByokSetup().model,'flash')
 assert.equal(JSON.parse(data.get(key)).profiles[0].model,'flash')
})
test('dropzone reads paste, EML, JSON and ICS without saving',async()=>{
 const [notice]=(await parseDrop('CS 301 Lab tomorrow 11:15 to 12:15')).out
 assert.equal(notice.date,shift(iso(new Date()),1))
 assert.equal(notice.start,'11:15')
 assert.equal((await parseDrop('Subject: Exam tomorrow\n\nCS 301','exam.eml')).out.length,1)
 assert.equal((await parseDrop('[{"text":"Hi"}]','chat.json')).out.length,1)
 assert.equal((await parseDrop('BEGIN:VEVENT\nSUMMARY:Office\nDTSTART:20300202T120000\nDTEND:20300202T130000\nEND:VEVENT')).out[0].end,'13:00')
 assert.ok(isStudy({source:'Personal planner',tags:['Study block']}))
})
test('future gaps skip yesterday and round partial minutes upward',()=>{
 const today=iso(new Date())
 assert.equal(nextMinute(new Date(2030,1,1,11,15,1)),690)
 assert.deepEqual(findStudySlots([],[],shift(today,-1),45,'',0),[])
 assert.deepEqual(findStudySlots([],[],today,45,'',0,1199),[])
})

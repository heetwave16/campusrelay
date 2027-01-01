// Read ephemeral test credentials from stdin. Never print requests or raw responses.
import {analyzeNotice,modelRequest} from '../dist/judgment.js'
import {createInterface} from 'node:readline'
const input=createInterface({input:process.stdin,terminal:false})
const configs=[
 ['Gemini','https://generativelanguage.googleapis.com/v1beta/openai','gemini-3.1-flash-lite'],
 ['Groq','https://api.groq.com/openai/v1','openai/gpt-oss-120b']
]
if(process.argv.includes('--groq'))configs.shift()
for await(const line of input){
 const [name,base,model]=configs.shift()
 let calls=0
 try{
  const ask=modelRequest({base,key:line.trim(),model})
  const [task]=await analyzeNotice('History essay due tomorrow at noon, 1 hour 30 minutes',(...args)=>{calls++;return ask(...args)},new Date('2031-04-23T08:00:00'))
  if(task?.effort!==90||task.date!=='2031-04-24'||task.dueTime!=='12:00'||!task.steps.length)throw Error()
  console.log(name,model,'verified',calls,'requests',task.effort,'minutes',task.steps.length,'steps')
 }catch(e){console.log(name,model,'failed',calls,/^HTTP \d+$/.test(e.message)?e.message:'inference or validation');process.exitCode=1}
 if(!configs.length){input.close();process.stdin.pause();break}
}

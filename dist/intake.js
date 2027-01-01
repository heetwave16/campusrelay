import {sync as fetchProvider,connectorRequirements,providerJson,milestoneDay} from './providers.js'
import {parseCalendar,parseEml,extractNotice,prepareImport,extractCourseCode,safeUrl,scrub} from './core.js'

export async function digest(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function csvRows(text){
 const rows=[],row=[]
 let cell='',quoted=false
 for(let i=0;i<=text.length;i++){
  const ch=text[i]??'\n'
  if(ch==='"'){
   if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted
  }else if(!quoted&&(ch===','||ch==='\n')){
   row.push(cell.trim());cell=''
   if(ch==='\n')rows.push(row.splice(0))
  }else cell+=ch
 }
 if(quoted)throw Error('Unclosed CSV field')
 const headers=rows.shift().map(s=>s.toLowerCase())
 return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])))
}
export async function readExport(kind,raw,filename=''){
 const text=scrub(raw).trim()
 if(!text||text.length>2000000)throw Error('Provide text or a file under 2 MB.')
 let out=[],skipped=0
 if(/BEGIN:VCALENDAR|BEGIN:VEVENT/.test(text))return parseCalendar(text)
 if(['Gmail','Outlook'].includes(kind)){
  for(const msg of text.split(/^From [^\n]+\n/m).filter(s=>s.trim()).slice(0,200)){
   if(/^Subject:/im.test(msg))out.push(...parseEml(msg).out)
   else out.push(extractNotice(msg))
  }
 }else{
  let rows
  if(/^[\[{]/.test(text)){
   const doc=JSON.parse(text)
   rows=Array.isArray(doc)?doc:doc.messages||doc.courseWork||doc.files||doc.items||[doc.event||doc]
  }else if(/\.csv$/i.test(filename)||/^(title|assignment|course|name|student),/i.test(text))rows=csvRows(text)
  else rows=text.split(/\n\s*\n/)
  if(!Array.isArray(rows))throw Error('Expected a list of records')
  for(const x of rows.slice(0,200)){
   if(!x){skipped++;continue}
   const title=typeof x==='string'?x:x.text||x.title||x.assignment||x.name||x.course||x.student
   if(!title){skipped++;continue}
   const due=x.dueDate
   const date=due?.year?[due.year,String(due.month).padStart(2,'0'),String(due.day).padStart(2,'0')].join('-'):x.date||x.due||x['due date']||due||''
   const detail=[title,x.course,date,x.description,x.grade||x.score, x.student?JSON.stringify(x):''].filter(Boolean).join('\n')
   const item=extractNotice(detail,+x.ts?new Date(+x.ts*1000):new Date())
   if(kind==='Classroom')item.category='Academic'
   if(x.id||x.ts)item.providerId=kind+':'+(x.id||x.ts)
   out.push(item)
  }
 }
 for(const e of out){
  e.source=kind+' export'
  e.providerId ||= kind+':'+await digest(e.title+'|'+e.detail)
 }
 return {out,skipped}
}
// Preserve legacy identifiers in storage. Repository and assigned-item
// endpoints refer to the same issue database ID. Milestone IDs are separate.
export function providerIdentity(id){
 return id?.replace(/^GitHub:(?:Issue|Pull request):(\d+)$/,'GitHub:$1')
}
export async function githubFeed(name,token='',request=fetch){
 const target=name.trim()
 if(!/^[\w-]+(?:\/[\w.-]+)?$/.test(target)||/\/(?:\.|\.\.)$/.test(target))throw Error('Enter username or owner/repo')
 const repo=target.includes('/')
 const get=async path=>{
  const r=await request('https://api.github.com/'+path,{headers:token?{Authorization:'Bearer '+token}:{},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error('GitHub HTTP '+r.status+' · check access or API limits')
  const data=await providerJson(r)
  const items=repo?data:data?.items
  if(!Array.isArray(items))throw Error('Invalid GitHub response')
  return {items:items.slice(0,50),truncated:items.length>=50||!!data.incomplete_results}
 }
 const paths=repo?['issues','milestones'].map(k=>'repos/'+target+'/'+k+'?state=open&per_page=50'):
  ['search/issues?q='+encodeURIComponent('is:open involves:'+target)+'&per_page=50']
 const results=await Promise.allSettled(paths.map(get))
 if(results.every(r=>r.status==='rejected'))throw results[0].reason
 const out=[],warnings=[]
 let skipped=0,truncated=false
 for(const [i,result] of results.entries()){
  if(result.status==='rejected'){
   const status=result.reason?.message?.match(/HTTP [0-9]{3}/)?.[0]
   warnings.push('GitHub '+(i?'milestones':'issues')+' unavailable'+(status?' ('+status+')':'')+'. Retry to check missing records.')
   continue
  }
  truncated||=result.value.truncated
  for(const x of result.value.items){
   if(!Number.isSafeInteger(x?.id)||x.id<1||typeof x.title!=='string'||!x.title.trim()){skipped++;continue}
   const tag=i?'Milestone':x.pull_request?'Pull request':'Issue'
   const due=i?x.due_on:x.milestone?.due_on
   const date=milestoneDay(due)
   if(date===null){skipped++;continue}
   const title=scrub(x.title).slice(0,180)
   const code=extractCourseCode(title+' '+target)
   out.push({providerId:'GitHub:'+tag+':'+x.id,category:date||code?'Academic':'Opportunity',source:'GitHub · '+target,title,date,detail:scrub(x.body||'').slice(0,2500),tags:[tag,target.slice(0,45)],courseCode:code,url:safeUrl(x.html_url)})
  }
 }
 return {out,skipped,truncated,warning:warnings.join(' ')}
}
export async function browserFeed(kind,target,token){
 if(kind==='GitHub'&&(target.trim()||!token))return githubFeed(target,token)
 if(kind.endsWith('Calendar')&&target){
  const url=safeUrl(target.replace(/^webcal:/i,'https:'))
  if(!url.startsWith('https://'))throw Error('Enter an HTTPS calendar feed')
  const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('Calendar HTTP '+res.status)
  return readExport(kind,await readCalendarResponse(res))
 }
 if(!token)throw Error('Use a local file or supply a short-lived access token.')
 return fetchProvider(kind,{[connectorRequirements[kind][0]]:token,SLACK_CHANNEL:target,USER_TIMEZONE:Intl.DateTimeFormat().resolvedOptions().timeZone},(url,opts)=>fetch(url,{...opts,credentials:'omit',referrerPolicy:'no-referrer'}))
}

// Count decoded response bytes too. Compressed and chunked feeds may omit a useful length.
export async function readCalendarResponse(response){
 const limit=2000000
 if(Number(response.headers.get('content-length'))>limit){
  await response.body?.cancel()
  throw Error('Calendar exceeds 2 MB')
 }
 if(!response.body)return ''
 const reader=response.body.getReader(),decoder=new TextDecoder()
 let size=0,text=''
 try{
  while(true){
   const {done,value}=await reader.read()
   if(done)return text+decoder.decode()
   size+=value.byteLength
   if(size>limit){await reader.cancel();throw Error('Calendar exceeds 2 MB')}
   text+=decoder.decode(value,{stream:true})
  }
 }finally{reader.releaseLock()}
}

// Shared adapters. Only provider-owned HTTPS endpoints receive credentials.
// Every response is a bounded preview. Nothing is persisted here.
import {extractNotice,extractCourseCode,iso,clock,safeUrl,prepareImport,validateEntry} from './core.js'

const google = Object.freeze(['GOOGLE_ACCESS_TOKEN'])
const microsoft = Object.freeze(['MICROSOFT_ACCESS_TOKEN'])
export const connectorRequirements = Object.freeze({
  Gmail:google, Calendar:google, Classroom:google, Drive:google,
  Slack:Object.freeze(['SLACK_TOKEN','SLACK_CHANNEL']),
  Outlook:microsoft, OutlookCalendar:microsoft, GitHub:Object.freeze(['GITHUB_TOKEN'])
})
const DAY=86400000
const topics='deadline assignment internship hackathon timetable exam workshop scholarship lecture coursework seminar submission'
const campusTopic=new RegExp(topics.split(' ').join('|'),'i')
// Per-request formatter avoids process-wide TZ changes across concurrent syncs.
function dateReader(zone){
  if(!zone)return d=>({date:iso(d),time:clock(d.getHours()*60+d.getMinutes())})
  let format
  try{
    if(typeof zone!=='string'||zone.length>100||!/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(zone))throw Error()
    format=new Intl.DateTimeFormat('en-GB',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    })
  }catch{throw Error('Configure USER_TIMEZONE with a valid IANA time zone such as Asia/Kolkata.')}
  return instant=>{
    const {year,month,day,hour,minute}=Object.fromEntries(format.formatToParts(instant).map(p=>[p.type,p.value]))
    return {date:year+'-'+month+'-'+day,time:hour+':'+minute}
  }
}
const trim=(s,max)=>typeof s==='string'?s.trim().slice(0,max):''
const isId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,200}$/.test(id)
class ProviderError extends Error {
  constructor(message,status){super(message);this.status=status}
}
const badResponse=()=>new ProviderError('Provider returned an unexpected response. Check the connection.')
const array=value=>{
  if(!Array.isArray(value))throw badResponse()
  return value
}

// Bound both declared and decoded bytes before parsing untrusted JSON.
// GitHub milestone dates represent the target calendar day, even when
// serialized as a UTC timestamp. Never move that day with the device zone.
export function milestoneDay(value){
 if(value==null||value==='')return ''
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)||!Number.isFinite(Date.parse(value)))return null
 const day=value.slice(0,10)
 return new Date(day).toISOString().slice(0,10)===day?day:null
}

export async function providerJson(res){
  const limit=4*1024*1024
  const tooLarge=()=>new ProviderError('Provider response too large for a preview.')
  if(Number(res.headers?.get('content-length'))>limit){
    await res.body?.cancel()
    throw tooLarge()
  }
  if(!res.body)return res.json()
  let size=0
  const bounded=res.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
      size+=chunk.byteLength
      if(size>limit)throw tooLarge()
      controller.enqueue(chunk)
    }
  }))
  return new Response(bounded).json()
}

function calendarEntry(event,ms,local){
  if(!event?.start||!event.end||event.status==='cancelled'||event.isCancelled)return
  const allDay=ms?event.isAllDay:Boolean(event.start.date)
  const read=part=>{
    if(part.date&&!ms)return new Date(part.date+'T00:00:00Z')
    const stamp=part.dateTime
    if(typeof stamp!=='string')return new Date(NaN)
    // Graph returns wall time in UTC unless the client requests another zone.
    if(/(?:Z|[+-]\d\d:\d\d)$/i.test(stamp))return new Date(stamp)
    if(ms&&part.timeZone==='UTC')return new Date(stamp+'Z')
    return new Date(NaN)
  }
  const a=read(event.start),b=read(event.end)
  if(!(a<b))return
  let date,start='',end=''
  if(allDay){
    // An all-day event names a calendar date, not an instant in the student's zone.
    date=ms?event.start.dateTime.slice(0,10):event.start.date
    const until=ms?event.end.dateTime.slice(0,10):event.end.date
    if(Date.parse(until)-Date.parse(date)!==DAY||new Date(until).toISOString().slice(0,10)!==until)return
  }else{
    const first=local(a),last=local(b)
    date=first.date
    if(date!==last.date)return
    start=first.time;end=last.time
    if(end<=start)return
  }
  return {title:(ms?event.subject:event.summary)||'Busy',source:ms?'Outlook Calendar':'Google Calendar',
    category:'Schedule',date,start,end,url:ms?event.webLink:event.htmlLink,
    detail:ms?event.location?.displayName:event.location}
}

function coursework(course,item,local){
  if(!item?.title||!item.id||item.state&&item.state!=='PUBLISHED')return
  let date='',time=''
  if(item.dueDate!=null){
    const {year,month,day}=item.dueDate
    const due=new Date(Date.UTC(year,month-1,day))
    if(due.getUTCFullYear()!==year||due.getUTCDate()!==day||due.getUTCMonth()+1!==month)return
    date=due.toISOString().slice(0,10)
    // Absent time is date-only. An empty protobuf TimeOfDay means UTC midnight.
    if(item.dueTime!=null){
      if(typeof item.dueTime!=='object'||Array.isArray(item.dueTime))return
      const {hours=0,minutes=0}=item.dueTime
      if(!Number.isInteger(hours)||hours<0||hours>23||!Number.isInteger(minutes)||minutes<0||minutes>59)return
      due.setUTCHours(hours,minutes)
      const deadline=local(due)
      date=deadline.date;time=deadline.time
    }
  }else if(item.dueTime!=null)return
  // A deadline is a point in time, not a class. Do not invent a duration.
  return {title:item.title,category:'Academic',source:'Google Classroom · '+course.name,
    courseCode:extractCourseCode(trim(course.name,160)),tags:[trim(course.name,45)],date,dueTime:time,url:item.alternateLink,
    detail:(time?'Due '+date+' at '+time+' (local time)\n':'')+(item.description||'')}
}

export async function sync(kind,env,request=fetch,now=new Date()){
  if(!Object.hasOwn(connectorRequirements,kind))throw Error('Unknown source')
  const keys=connectorRequirements[kind]
  for(const key of keys)if(!env[key]?.trim())throw Error('Set '+key+' in the private server environment.')
  const local=dateReader(env.USER_TIMEZONE)
  // Text extraction only needs the sender date, anchoring at noon avoids DST gaps.
  const extract=(body,received)=>extractNotice(body,new Date(local(Number.isFinite(+received)?received:now).date+'T12:00:00'))
  const token=env[keys[0]].trim()
  const expiry=AbortSignal.timeout(25500)
  const out=[],seen=new Set()
  let skipped=0,truncated=false
  const emit=(id,record)=>{
    if(!record){skipped++;return}
    const providerId=id?kind+':'+id:''
    if(providerId&&seen.has(providerId)){skipped++;return}
    const cleaned=prepareImport({
      ...record,providerId,title:trim(record.title,180),detail:trim(record.detail,3000),
      courseCode:record.courseCode||extractCourseCode(trim(record.title,180)),
      date:record.date||'',start:record.start||'',end:record.end||'',
      source:trim(record.source,160),url:safeUrl(record.url),tags:record.tags||[]
    })
    if(validateEntry(cleaned)){skipped++;return}
    if(providerId)seen.add(providerId)
    out.push(cleaned)
  }
  async function api(base,params,headers={}){
    const url=new URL(base)
    if(params)url.search=new URLSearchParams(params)
    try{
      const res=await request(url,{
        method:'GET',headers:{...headers,Authorization:'Bearer '+token},
        redirect:'error',signal:AbortSignal.any([expiry,AbortSignal.timeout(9000)])
      })
      if(res.status===429){
        const wait=Number(res.headers?.get('retry-after'))
        throw new ProviderError('Provider rate limit reached. '+(wait>0&&Number.isSafeInteger(wait)?'Try again in '+wait+' seconds.':'Try again later.'))
      }
      if(!res.ok)throw new ProviderError('Provider returned HTTP '+Number(res.status)+'. Check read permissions and credential expiry.',res.status)
      const body=await providerJson(res)
      if(!body||typeof body!=='object')throw badResponse()
      if(body.ok===false){
        if(url.hostname==='slack.com'){
          if(['channel_not_found','not_in_channel'].includes(body.error))
            throw new ProviderError('Provider could not read this Slack channel. Verify the channel ID and that the connected user belongs to it.')
          if(body.error==='missing_scope')
            throw new ProviderError('Provider requires the Slack channels:history user scope. Add it, then reconnect Slack.')
          if(['invalid_auth','token_revoked','token_expired','not_authed'].includes(body.error))
            throw new ProviderError('Provider authorization expired or was revoked. Reconnect Slack.',401)
        }
        throw new ProviderError('Provider declined the request. Check channel access and read permissions.')
      }
      if(/rel="next"/.test(res.headers?.get('link')||''))truncated=true
      return body
    }catch(error){
      if(error instanceof ProviderError)throw error
      if(expiry.aborted||['TimeoutError','AbortError'].includes(error?.name))throw new ProviderError('Provider request timed out. Retry in a moment.')
      throw new ProviderError('Provider unavailable. Check your connection and try again.')
    }
  }

  // Google list endpoints may return a short or empty page with a next token.
  async function googleList(base,params,key,limit){
    const rows=[]
    let pageToken
    for(let page=0;page<4;page++){
      const data=await api(base,pageToken?{...params,pageToken}:params)
      rows.push(...array(data[key]??[]).slice(0,limit+1-rows.length))
      if(data.incompleteSearch)truncated=true
      pageToken=data.nextPageToken
      if(!pageToken||rows.length>=limit)break
    }
    if(pageToken||rows.length>limit)truncated=true
    return rows.slice(0,limit)
  }
  async function graphList(path,params,limit){
    const start=new URL('https://graph.microsoft.com/v1.0/me/'+path)
    start.search=new URLSearchParams(params)
    let next=start
    const rows=[]
    for(let page=0;page<4;page++){
      const data=await api(next,undefined,{Prefer:'IdType="ImmutableId", outlook.timezone="UTC"'})
      rows.push(...array(data.value).slice(0,limit+1-rows.length))
      if(rows.length>limit)truncated=true
      if(!data['@odata.nextLink'])break
      if(rows.length>=limit||page===3){truncated=true;break}
      // Follow the opaque server cursor only on the same Graph endpoint.
      try{next=new URL(data['@odata.nextLink'])}catch{throw badResponse()}
      if(!next||next.origin!==start.origin||next.pathname.toLowerCase()!==start.pathname.toLowerCase()||next.username||next.password)throw badResponse()
    }
    return rows.slice(0,limit)
  }
  async function chunks(list,size,op){
    const result=[]
    // A listed message or course can disappear before its detail request.
    // Preserve list positions so results stay attached to the correct course.
    const read=async item=>{
      if(!isId(item?.id))return
      try{return await op(item)}
      catch(error){
        if(!(error instanceof ProviderError)||![404,410].includes(error.status))throw error
        truncated=true
      }
    }
    for(let i=0;i<list.length;i+=size)result.push(...await Promise.all(list.slice(i,i+size).map(read)))
    return result
  }

  const since=new Date(+now-3*DAY).toISOString()
  const until=new Date(+now+14*DAY).toISOString()
  if(kind==='Calendar'||kind==='OutlookCalendar'){
    const ms=kind==='OutlookCalendar'
    const events=ms?await graphList('calendar/calendarView',{
      startDateTime:now.toISOString(),endDateTime:until,$top:100,
      $select:'id,subject,start,end,location,webLink,isCancelled,isAllDay'
    },200):await googleList('https://www.googleapis.com/calendar/v3/calendars/primary/events',{
      timeMin:now.toISOString(),timeMax:until,singleEvents:true,orderBy:'startTime',maxResults:200,
      fields:'nextPageToken,items(id,summary,start,end,status,location,htmlLink)'
    },'items',200)
    for(const item of events)emit(item?.id,calendarEntry(item,ms,local))
  }else if(kind==='Gmail'){
    const base='https://gmail.googleapis.com/gmail/v1/users/me/messages'
    const ids=await googleList(base,{q:'newer_than:3d {'+topics+'}',maxResults:12},'messages',12)
    const mail=await chunks(ids,4,x=>{
      return api(base+'/'+x.id,{format:'metadata',metadataHeaders:'Subject',fields:'id,internalDate,snippet,payload(headers)'})
    })
    for(const item of mail){
      const headers=item?.payload?.headers??[]
      if(!isId(item?.id)||!Array.isArray(headers)){skipped++;continue}
      const subject=headers.find(h=>typeof h?.name==='string'&&h.name.toLowerCase()==='subject')?.value||'Campus email'
      emit(item.id,{...extract(subject+'\n'+(item.snippet||''),new Date(+item.internalDate||+now)),
        source:'Gmail',url:'https://mail.google.com/mail/u/0/#all/'+item.id})
    }
  }else if(kind==='Slack'){
    const channel=env.SLACK_CHANNEL.trim()
    if(!/^[CGD][A-Z0-9]{1,63}$/.test(channel))throw Error('Configure SLACK_CHANNEL with a channel ID.')
    // Many Slack apps are limited to a single 15-item history request per minute.
    const data=await api('https://slack.com/api/conversations.history',{channel,oldest:String((+now-3*DAY)/1000),limit:15})
    const messages=array(data.messages)
    truncated=Boolean(data.has_more||data.response_metadata?.next_cursor||messages.length>15)
    for(const m of messages.slice(0,15)){
      if(!m?.text||!/^\d{9,11}\.\d{1,6}$/.test(m.ts)||m.subtype==='message_deleted'){skipped++;continue}
      emit(channel+':'+m.ts,{...extract(m.text,new Date(Number(m.ts)*1000)),
        source:'Slack · '+channel,url:'https://slack.com/archives/'+channel+'/p'+m.ts.replace('.','')})
    }
  }else if(kind==='Drive'){
    const files=await googleList('https://www.googleapis.com/drive/v3/files',{
      q:"trashed = false and mimeType != 'application/vnd.google-apps.folder'",orderBy:'modifiedTime desc',pageSize:50,
      fields:'nextPageToken,incompleteSearch,files(id,name,webViewLink,modifiedTime,mimeType)'
    },'files',50)
    for(const f of files)emit(f?.id,f?.id&&f.webViewLink&&{title:f.name,source:'Google Drive',
      category:'Resource',url:f.webViewLink,detail:f.modifiedTime?'Modified '+f.modifiedTime:''})
  }else if(kind==='Classroom'){
    const base='https://classroom.googleapis.com/v1/courses'
    const courses=await googleList(base,{studentId:'me',courseStates:'ACTIVE',pageSize:10,fields:'nextPageToken,courses(id,name)'},'courses',10)
    const assignments=await chunks(courses,3,c=>{
      if(!trim(c.name,160))return
      return googleList(base+'/'+c.id+'/courseWork',{pageSize:20,orderBy:'updateTime desc',
        fields:'nextPageToken,courseWork(id,title,state,description,dueDate,dueTime,alternateLink)'},'courseWork',20)
    })
    assignments.forEach((list,i)=>{
      if(!list){skipped++;return}
      const course=courses[i]
      for(const item of list)emit(course.id+':'+item?.id,coursework(course,item,local))
    })
  }else if(kind==='Outlook'){
    const messages=await graphList('mailFolders/inbox/messages',{
      $top:50,$select:'id,subject,bodyPreview,receivedDateTime,webLink',
      $filter:'receivedDateTime ge '+since,$orderby:'receivedDateTime desc'
    },50)
    for(const m of messages){
      const body=(m?.subject||'')+'\n'+(m?.bodyPreview||'')
      if(!campusTopic.test(body))continue
      if(!m?.id||!Number.isFinite(Date.parse(m.receivedDateTime))){skipped++;continue}
      emit(m.id,{...extract(body,new Date(m.receivedDateTime)),source:'Outlook',url:m.webLink})
    }
  }else if(kind==='GitHub'){
    const list=array(await api('https://api.github.com/issues',{
      filter:'assigned',state:'open',sort:'updated',direction:'desc',per_page:50
    },{'User-Agent':'CampusRelay',Accept:'application/vnd.github.text+json'}))
    if(list.length>50)truncated=true
    for(const item of list.slice(0,50)){
      if(!item?.id||!item.html_url){skipped++;continue}
      const repo=item.repository?.full_name
      const date=milestoneDay(item.milestone?.due_on)
      if(date===null){skipped++;continue}
      emit(item.id,{date,source:'GitHub'+(repo?' · '+repo:''),category:'Academic',title:item.title,
        detail:item.body_text||'',url:item.html_url,tags:[item.pull_request?'Pull request':'Issue']})
    }
  }
  return {out,skipped,truncated}
}

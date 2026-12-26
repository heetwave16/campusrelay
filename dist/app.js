import {store,prefs,persist,visible,day} from './board.js'
import {courseList,prepareImport,calendarText,extractNotice,validateEntry,cleanEntry,slots,shift,personalBrief,parseCalendar,minutes,clock,safeUrl} from './core.js'
import {CATEGORIES} from './data.js'
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const dateText=(date,opts={day:'numeric',month:'short'})=>date?new Date(date+'T12:00:00').toLocaleDateString('en-GB',opts):'No date'
const relative=d=>d===day?'Today':d===shift(day,1)?'Tomorrow':dateText(d)
const btn=(action,label,id='',cls='line')=>'<button type="button" class="'+cls+'" data-do="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>'
const link=(url,label)=>safeUrl(url)?'<a class="line" rel="noopener noreferrer" target="_blank" href="'+esc(safeUrl(url))+'">'+esc(label)+' ↗</a>':''
const get=id=>store.entries.find(e=>e.id===id)
const pages=['Daily brief','Inbox','My plan','Opportunities','Resources','Ask agents','Sources','Courses']
let subject='',page=0,date=day,filter='All',q='',toastTimer,batch=[],draft=null
const modal=$('modal')
modal.addEventListener?.('close',()=>{
 if(!modal.open){batch=[];draft=null;$('inside').innerHTML='';$('modal-title').textContent=''}
})
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3800)}
function show(title,html){$('modal-title').textContent=title;$('inside').innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0}
function change(){store.version++;persist()}
function row(e,agenda=false){
 const saved=store.plan.includes(e.id),local=e.id.startsWith('local-')
 return '<article class="item '+(agenda?'timeline':'')+'">'+(agenda?'<span class="time">'+(e.start||'All day')+'</span>':'<button class="boxcheck '+(e.done?'checked':'')+'" aria-label="'+esc((e.done?'Reopen ':'Complete ')+e.title)+'" data-do="done" data-id="'+esc(e.id)+'">'+(e.done?'✓':'')+'</button>')+'<div class="grow"><div class="between"><span class="tag '+e.category+'">'+e.category+'</span><span class="when">'+(e.date?relative(e.date)+(e.start?' · '+e.start+(e.end?'–'+e.end:''):''):'')+'</span></div><h3>'+btn('detail',e.title,e.id,'title')+'</h3><small>'+esc(e.source)+(local?(e.shared?' · AI enabled':' · Private'):'')+'</small><div class="foot">'+(e.date&&!e.done?btn('toggle',saved?'Remove from plan':'Add to plan',e.id,saved?'line':'soft'):'')+link(e.url,'Source')+btn('detail','Details',e.id,'jump')+'</div></div></article>'
}
const rows=(arr,empty='Nothing here yet.',agenda=false)=>arr.map(e=>row(e,agenda)).join('')||'<p class="empty">'+esc(empty)+'</p>'
const panel=(title,body,action='')=>'<section class="panel"><div class="between"><h2>'+esc(title)+'</h2>'+action+'</div>'+body+'</section>'
const brief=()=>personalBrief(visible(),store.plan,day,prefs.interests)
function conflictsHTML(b){return b.clashes.map(p=>'<section class="alert"><b>'+relative(p.date)+' · '+(minutes(p.overlapEnd)-minutes(p.overlapStart))+' min overlap</b><p>'+esc(p.firstTitle)+' and '+esc(p.secondTitle)+' overlap from '+p.overlapStart+' to '+p.overlapEnd+'.</p>'+btn('resolve','Review options',p.first+'|'+p.second,'jump')+'</section>').join('')}
function planner(b){
 const days=Array.from({length:7},(_,i)=>shift(date,-((new Date(date+'T12:00').getDay()+6)%7)+i))
 const list=visible().filter(e=>store.plan.includes(e.id)&&e.date===date&&!e.done).sort((a,b)=>a.start.localeCompare(b.start))
 return panel(dateText(date,{month:'long',year:'numeric'}),'<div class="days">'+days.map(d=>'<button data-do="day" data-id="'+d+'" class="'+(date===d?'active':'')+'">'+dateText(d,{weekday:'short'})+'<b>'+Number(d.slice(-2))+'</b></button>').join('')+'</div>'+rows(list,'No commitments for this day.',true)+'<div class="foot">'+btn('today','Today')+btn('schedule','Schedule',date,'soft')+(store.plan.length?btn('export','Export calendar'):'')+'</div>','<div class="weekNav"><button class="iconbtn" data-do="week" data-id="-7" aria-label="Previous week">‹</button><button class="iconbtn" data-do="week" data-id="7" aria-label="Next week">›</button>'+'</div>')
}
function focus(b){
 let n=new Date(),from=Math.max(540,Math.ceil((n.getHours()*60+n.getMinutes())/15)*15)
 let pick=slots(b.timeline,day,45,from)[0]||slots(b.timeline,shift(day,1),45)[0]
 if(!pick)return ''
 let task=b.ranked.find(e=>e.category==='Academic'&&e.date>=pick.date&&(!e.start||e.date!==pick.date||e.start>=pick.end))
 return '<section class="panel focus"><div class="kicker">Suggested study block · 45 min</div><h2>'+pick.start+' – '+pick.end+'</h2><small>'+relative(pick.date)+' · Check your other commitments</small><p>'+esc(task?'Prepare for '+task.title:'Pick a study topic for this window.')+'</p>'+btn('focus','Review study block',[pick.date,pick.start,pick.end,task?.id||''].join('|'),'soft')+'</section>'
}
function inbox(){
 let list=visible().filter(e=>(filter==='All'&&!e.done||filter==='Completed'&&e.done||filter==='Recent'&&e.added&&Date.now()-e.added<259200000||filter===e.category&&!e.done)&&q.toLowerCase().split(/\s+/).every(t=>[e.title,e.source,e.detail,...e.tags].join(' ').toLowerCase().includes(t)))
 if(!visible().length)return emptyState(1,'Your inbox is ready','Bring in notices from an account or file.',btn('page','Open sources','6','soft'))
 return rows(list,'No matches. Try another filter or import a notice.')
}
import {peerURL} from './peer-config.js'
const iconPaths=[
'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
'M3 13l4-9h10l4 9v7H3zM3 13h5l2 3h4l2-3h5',
'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2',
'M12 21c0-5 4-9 9-9-5 0-9-4-9-9 0 5-4 9-9 9 5 0 9 4 9 9zM19 2v5m-2.5-2.5h5',
'M5 3h14v18l-7-5-7 5z',
'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 13h6',
'M6 13h12v2a6 6 0 0 1-12 0zM8 3v5m8-5v5M5 9h14M12 21v2',
'M12 6C9 4 6 4 2 4v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v14'
]
function icon(i){return '<svg aria-hidden="true" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[i]+'"/></svg>'}
const campusArt='<svg viewBox="0 0 330 220" class="campusArt" aria-hidden="true"><circle cx="218" cy="91" r="64" fill="#caec95"/><g fill="#16483e" stroke="#8ac3aa" stroke-width="1.4" stroke-linejoin="round"><path d="M20 194h310M44 185h286M84 173V87h225v86zM71 87l30-28h180l38 28zM179 62V32l16-26 16 26v30zM176 32h38M180 51h30"/><circle cx="195" cy="41" r="5"/><path d="M119 102l76-55 76 55zM138 95l57-40 57 40zM125 103h140v8H125zm5 8v61h130v-61M113 173h165v6H113zm-8 6h179v6H105zM172 172v-37a23 23 0 0 1 46 0v37zM195 134v38m-23-38h46M138 111v61h12v-61m90 0v61h12v-61m-93 0v61m72-61v61"/><circle cx="195" cy="78" r="7"/><path d="M98 106h12v20H98zM98 141h12v20H98zm184-35h12v20h-12zm0 35h12v20h-12zM61 172c-43 0 0-74 0-74s43 74 0 74zm0-39v52m255-15c-42 0 0-86 0-86s42 86 0 86zm0-42v57M53 38q7-2 11 4 3-6 10-5M85 21q8-2 12 4 4-6 11-6M15 211h85m28 0h121m15-8h66"/></g></svg>'
function startPanel(){
 return '<section class="welcome"><div><span class="kicker">Getting started</span><h2>Bring your campus updates together.</h2><p>Choose a source or paste a notice. Review each item before it enters your inbox.</p><div class="foot">'+btn('page','Explore sources','6','solid')+btn('import','Paste a notice','','line')+'</div></div>'+campusArt+'</section>'
}
function emptyState(i,title,info,action=''){
 return '<div class="emptyState"><span class="badgeIcon">'+icon(i)+'</span><h3>'+esc(title)+'</h3><p>'+esc(info)+'</p>'+action+'</div>'
}
const providers=[
 ['Gmail','Search recent campus mail','GOOGLE_ACCESS_TOKEN','gmail.readonly'],
 ['Calendar','Google Calendar events','GOOGLE_ACCESS_TOKEN','calendar.events.readonly'],
 ['Classroom','Courses and coursework','GOOGLE_ACCESS_TOKEN','classroom.courses.readonly and classroom.coursework.me.readonly'],
 ['Drive','Recent file metadata','GOOGLE_ACCESS_TOKEN','drive.metadata.readonly'],
 ['Slack','Recent channel messages','SLACK_TOKEN and SLACK_CHANNEL','History permission for the selected channel'],
 ['Outlook','Recent Outlook mail','MICROSOFT_ACCESS_TOKEN','Mail.Read'],
 ['OutlookCalendar','Outlook calendar events','MICROSOFT_ACCESS_TOKEN','Calendars.Read'],
 ['GitHub','Open issues assigned to you','GITHUB_TOKEN','Read access to issues']
]
const providerNames={Gmail:'Gmail',Calendar:'Google Calendar',Classroom:'Google Classroom',Drive:'Google Drive',Slack:'Slack',Outlook:'Outlook',OutlookCalendar:'Outlook Calendar',GitHub:'GitHub'}
let providerState=[],syncing='',statusSerial=0
const localService=()=>typeof location!=='undefined'&&(location.protocol==='https:'||['127.0.0.1','localhost'].includes(location.hostname))
function sourceGrid(waiting=false){
 return providers.map(([id,description])=>{
 const state=providerState.find(x=>x.id===id)
 const action=waiting?'<small>Checking…</small>':state?.configured?btn('sync',syncing===id?'Fetching…':'Fetch',id,'soft'):state?.oauth?'<a class="line" href="/auth/'+id+'">Connect</a>':btn('setup','Setup',id)
 return '<article class="source"><div class="between"><span class="badgeIcon">'+icon(id.includes('Calendar')?2:id==='Slack'?5:id==='Classroom'?7:id==='Drive'?4:1)+'</span>'+action+'</div><h3>'+esc(state?.label||providerNames[id])+'</h3><small>'+description+'</small><p class="connection '+(state?.configured?'ready':'')+'">'+(waiting?'Checking setup':state?.configured?'Configured':state?.oauth?'Sign-in required':'Setup required')+'</p>'+(state?.configured&&id==='Slack'?'<input id="slackChannel" autocomplete="off" placeholder="Channel ID" maxlength="32" aria-label="Slack channel ID">':'')+(state?.configured&&state.oauth?btn('disconnect','Disconnect',id,'jump'):'')+'</article>'
 }).join('')
}
async function checkSources(){
 const serial=++statusSerial
 const el=$('providerGrid'),status=$('syncStatus')
 providerState=[]
 el.innerHTML=sourceGrid(true)
 try{
 if(!localService())throw Error()
 const response=await fetch('/sync/status',{headers:{'X-CampusRelay':'review'},signal:AbortSignal.timeout(6500)})
 if(!response.ok)throw Error()
 const result=await response.json()
 if(!Array.isArray(result.providers))throw Error()
 if(serial!==statusSerial)return
 providerState=result.providers
 status.textContent='Select Fetch to check access and review the latest records. Nothing is imported automatically.'
 }catch{
 if(serial!==statusSerial)return
 status.textContent=localService()?'Could not reach the private service. Check that it is running, then refresh.':'Open the hosted app or run the private server to connect accounts. You can still import files here.'
 }
 el.innerHTML=sourceGrid()
}
function setup(id){
 const item=providers.find(p=>p[0]===id)
 if(!item)return
 show('Set up '+providerNames[id],'<p>This site has no sign-in configured for this source. Ask the host to enable it or use a private server on your own computer. Keep credentials out of notices and chat.</p><ol><li>Grant read access for '+esc(item[3])+'.</li><li>Set <code>'+esc(item[2])+'</code> in the server environment.</li><li>Start <code>node server.mjs</code> from the campusrelay folder. Visit <code>http://127.0.0.1:8787</code> and open Sources.</li></ol><p>Browser data is stored separately for each site. Export your notices before switching.</p>'+btn('close','Got it','','solid'))
}
function sourcesPage(){
 return panel('Account connections','<p role="status" id="syncStatus">Checking local connections…</p><div id="providerGrid" class="providerGrid"></div>',btn('refresh','Refresh'))+
 '<div class="columns">'+panel('Import notices','<p>Choose an iCalendar file, Slack JSON export or downloaded notices. Review up to 200 items from files under 2 MB. Recurring or unsupported events may be skipped.</p><div class="foot">'+btn('file','Choose file','','soft')+'<input hidden type="file" id="file" accept=".ics,.json">'+btn('import','Paste a message')+'</div>')+
 panel('Export your data','<p>Downloads include private records. Keep them in a safe place. Exported notices do not include your preferences or plan membership.</p><div class="foot">'+btn('backup','Download notices')+btn('export','Export calendar')+'</div>')+'</div>'
}
function render(){
 const navOffset=$('nav').scrollLeft
 const b=brief(),list=visible(),count=list.filter(e=>!e.done).length
 $('nav').innerHTML=[0,1,2,7,3,4,5,6].map(i=>([0,3,5].includes(i)?'<div class="navGroup">'+({0:'Workspace',3:'Discover',5:'Tools'})[i]+'</div>':'')+'<button data-do="page" data-id="'+i+'" '+(page===i?'class="active" aria-current="page"':'')+'>'+icon(i)+pages[i]+(i===1&&count?'<span class="counter">'+count+'</span>':'')+'</button>').join('')
 $('nav').scrollLeft=navOffset
 $('where').textContent=pages[page]
 const title=['Your daily brief','Campus inbox','Plan your week','Opportunities','Learning resources','Agent workspace','Connected sources','Your courses'][page]
 const subtitle=[list.length?'Upcoming work ranked by urgency, conflicts and interests.':'', 'Search notices, review imports or reopen completed work.', 'Only timed items are checked for overlaps. Times follow this device.', 'Your saved opportunities ranked by interest. Check eligibility at the source.', 'Collect course readings, references and useful links.', 'Run a local check or ask your connected model below.', 'Read-only imports. Every new item starts private.', 'Group classes, assignments and resources by course name or tag.'][page]
 let body='<div class="lead"><div class="kicker">'+esc(dateText(day,{weekday:'long',day:'numeric',month:'long'}))+'</div><h1>'+title+'</h1>'+(subtitle?'<p>'+subtitle+'</p>':'')+'</div>'
 if(page===0){
 const recent=list.filter(e=>e.added&&Date.now()-e.added<259200000&&!e.done).sort((a,b)=>b.added-a.added)
 const matches=b.ranked.filter(e=>e.category==='Opportunity').slice(0,2)
 const priorities=b.ranked.filter(e=>e.date&&e.category!=='Resource').slice(0,4)
 const intro=startPanel()+panel('Set up your workspace','<div class="shortcuts">'+[[7,'Track a course','Group notices under a subject.'],[5,'Ask agents','Review your AI access options.'],[6,'Import a calendar','Bring in your existing schedule.']].map(([i,t,s])=>'<button data-do="page" data-id="'+i+'"><span class="badgeIcon">'+icon(i)+'</span><span><strong>'+t+'</strong><small>'+s+'</small></span><span aria-hidden="true">›</span></button>').join('')+'</div>')
 const attention=conflictsHTML(b)+panel('Needs attention',priorities.length?rows(priorities):emptyState(1,'No pending deadlines','Add a dated notice to see it here.'),btn('page','All notices','1','jump'))+panel('Last 72 hours',rows(recent.slice(0,4),'No new notices in the last three days.'),btn('page','Sources','6','jump'))
 body+='<div class="columns"><div>'+(list.length?attention:intro)+'</div><div>'+planner(b)+focus(b)+(matches.length?panel('For your interests',rows(matches),btn('settings','Edit','','jump')):'')+'</div></div>'
 }
 if(page===1)body+=panel('All sources','<input class="field" id="query" type="search" aria-label="Search inbox" placeholder="Search notices, topics or sources" value="'+esc(q)+'"><div class="tabs">'+['All','Recent',...CATEGORIES,'Completed'].map(x=>btn('filter',x,x,x===filter?'active':'')).join('')+'</div><div id="listing">'+inbox()+'</div>')
 if(page===2)body+='<div class="columns"><div>'+conflictsHTML(b)+planner(b)+focus(b)+'</div><div>'+panel('Coming up',b.timeline.length?rows(b.timeline):emptyState(2,'No upcoming commitments','Use Add to plan on a dated notice or schedule a new one.',btn('schedule','Schedule an item',date,'soft')))+'</div></div>'
 if(page===3||page===4){
 const category=page===3?'Opportunity':'Resource',items=b.ranked.filter(e=>e.category===category)
 let board=''
 if(page===3&&typeof peerURL!=='undefined'&&safeUrl(peerURL))board=link(new URL(peerURL).origin,'Opportunity board')
 body+=panel(page===3?'Your matches':'Resource shelf','<div class="foot">'+board+btn('category',page===3?'Add opportunity':'Add resource',category,'soft')+'</div>'+(items.length?rows(items):emptyState(page,page===3?'No active opportunities':'No saved resources',page===3?'Import announcements or save an opportunity with a deadline.':'Add a link and tag the course to find it later.',btn('page','Open sources','6'))),btn('settings','Interests','','jump'))
 }
 if(page===7){
 const courses=courseList(list,prefs.courses||[])
 const chosen=courses.find(c=>c.name===subject)||courses[0]
 body+=panel('Course tracker','<form id="courseAdd" class="foot"><input required maxlength="45" aria-label="Course name or tag" name="course" placeholder="Course name or code"><button class="solid">Track course</button></form><div class="tabs">'+courses.map(c=>btn('course',c.name+' · '+c.items.length,c.name,c===chosen?'active':'')).join('')+'</div>')
 if(chosen)body+=panel(chosen.name,rows(chosen.items,'Add a notice with this course tag to see it here.'),'<div class="foot">'+btn('tagNotice','Add notice',chosen.name,'soft')+((prefs.courses||[]).includes(chosen.name)?btn('untrack','Unpin',chosen.name):'')+'</div>')
 else body+=emptyState(7,'Track your first course','Matching notices will appear here as you import them.')
 }
 if(page===5)body+=panel('Quick answers on this device','<p>These checks include private items and run without contacting a model provider.</p><div class="foot">'+['Conflicts','Next deadlines','Free time','Opportunities'].map(x=>btn('answer',x,x,'soft')).join('')+'</div><div id="answer" aria-live="polite"></div>')
 if(page===6)body+=sourcesPage()
 $('assistant').hidden=page!==5&&page!==0
 $('screen').innerHTML=body
 if(page===6)checkSources()
 if(page===7)$('courseAdd').onsubmit=ev=>{ev.preventDefault();let name=new FormData(ev.target).get('course').trim();if(!name)return;subject=name;prefs.courses=[...new Set([...(prefs.courses||[]),name])];change()}
 if(page===1)$('query').oninput=e=>{q=e.target.value;$('listing').innerHTML=inbox()}
 if(page===6)$('file').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 e.target.value=''
 try{
 if(f.size>2e6)throw Error()
 const text=await f.text()
 if(/\.ics$/i.test(f.name)){
 const result=parseCalendar(text);review(result.out,result.skipped)
 }else{
 const records=JSON.parse(text)
 if(!Array.isArray(records))throw Error()
 review(records.slice(0,200).map(x=>typeof x?.text==='string'?{...extractNotice(x.text,new Date(+x.ts*1000||Date.now())),source:'Slack export'}:x),Math.max(0,records.length-200))
 }
 }catch{toast('Could not read file. Use an ICS or JSON array up to 2 MB.')}
 }
}
function edit(e={},isEdit=false){
 draft=isEdit?e.id:null
 const field=(name,label,type='text')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(e[name])+'"></label>'
 show(isEdit?'Edit notice':'Add a notice','<form id="edit">'+(!isEdit?'<label>Paste a message<textarea id="raw" rows="3" maxlength="3000" placeholder="Paste a notice from your class, club or department"></textarea></label>'+btn('extract','Extract details','','soft')+'<small>Review relative dates and supply missing end times.</small>':'')+field('title','Title')+'<label>Category<select name="category">'+CATEGORIES.map(c=>'<option '+(c===e.category?'selected':'')+'>'+c+'</option>').join('')+'</select></label>'+field('source','Source')+field('url','Source link','url')+field('date','Date','date')+'<div class="group">'+field('start','Start','time')+field('end','End','time')+'</div><label>Details<textarea name="detail" rows="3">'+esc(e.detail)+'</textarea></label>'+field('tags','Tags, comma separated')+'<label><input type="checkbox" name="shared" '+(e.shared?'checked':'')+'> Allow my AI provider to read this record</label><label><input type="checkbox" name="planned" '+(store.plan.includes(e.id)||e.planned?'checked':'')+'> Include in my plan</label><p id="error" role="alert"></p><button class="solid">Save notice</button></form>')
 $('edit').onsubmit=ev=>{ev.preventDefault();let obj=Object.fromEntries(new FormData(ev.target));obj.tags=obj.tags.split(',').map(x=>x.trim()).filter(Boolean);let err=validateEntry(obj)||(obj.planned&&!obj.date?'Choose a date for your plan.':'');if(err){$('error').textContent=err;return}
 let rec=draft?get(draft):store.add(obj).entry;if(!rec){$('error').textContent='Unable to store this notice. Check your browser permissions and try again.';return}Object.assign(rec,cleanEntry(obj,rec.id),{shared:!!obj.shared,added:rec.added||Date.now()});if(obj.planned)store.save(rec.id,store.version);else store.remove(rec.id);modal.close();change();toast('Saved to inbox')}
}
function review(list,skipped=0,truncated=false,live=false){
 const fingerprint=e=>JSON.stringify([e.title,e.date,e.start,e.source])
 const seen=new Set(store.entries.map(fingerprint)),ids=new Set()
 batch=[]
 for(let item of list){
 try{
 const r=prepareImport(item)
 if(validateEntry(r)||batch.length>=200){skipped++;continue}
 const record=cleanEntry(r,'')
 if(!live)delete record.providerId
 const key=fingerprint(record)
 let previous
 if(record.providerId){
 previous=store.entries.find(x=>x.providerId===record.providerId)
 if(ids.has(record.providerId)||previous&&JSON.stringify(cleanEntry(previous,''))===JSON.stringify(record)){skipped++;continue}
 ids.add(record.providerId)
 }else if(seen.has(key)){skipped++;continue}
 seen.add(key);batch.push({record,previous,warning:r.warning})
 }catch{skipped++}
 }
 const updates=batch.filter(x=>x.previous).length
 const info=e=>esc([e.source,e.date,e.start,e.end].filter(Boolean).join(' · '))
 show('Review imports','<p>'+ (batch.length-updates)+' new · '+updates+' changed · '+skipped+' skipped or unchanged. '+(truncated?'The provider returned a limited set. ':'')+'Imported items are private.</p>'+(updates?'<p>Check each update to replace the saved details, including local edits. AI access will reset to private.</p>':'')+
 batch.map(({record:e,previous,warning},i)=>'<div class="review"><label><input type="checkbox" '+(previous?'':'checked')+' name="batch" value="'+i+'"> '+(previous?'Update · ':'')+esc(e.title)+'<small>'+info(e)+'</small></label>'+(warning?'<p>'+esc(warning)+'</p>':'')+'<details><summary>Review details</summary>'+(previous?'<p>Previously saved · '+esc(previous.title)+' · '+info(previous)+'</p><p class="details">'+esc(previous.detail)+'</p>':'')+'<p class="details">'+esc(e.detail)+'</p>'+link(e.url,'Original source')+'</details></div>').join('')+(batch.length?'<div class="foot">'+btn('select','Select new','new')+btn('select','Clear selection')+'</div><div class="sticky">'+btn('accept','Import selected','','solid')+'</div>':btn('close','Done')))
}
function download(name,text,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
document.addEventListener('click',async event=>{
 const target=event.target.closest('[data-do]');if(!target)return
 if(target.closest?.('#agent-app'))return
 const {do:action,id}=target.dataset,e=get(id)
 switch(action){
 case 'page': page=+id;render();window.scrollTo(0,0);break
 case 'answer':{const b=brief();$('answer').innerHTML=id==='Conflicts'?conflictsHTML(b)||'<p>No overlaps among upcoming timed commitments.</p>':id==='Free time'?focus(b)||'<p>No 45-minute window today or tomorrow before 20:00.</p>':rows(b.ranked.filter(e=>id==='Next deadlines'?e.category==='Academic'&&e.date>=day:e.category==='Opportunity').sort((a,b)=>id==='Next deadlines'?(a.date+a.start).localeCompare(b.date+b.start):0).slice(0,5),'No matching items.');break}
 case 'course':subject=id;render();break
 case 'tagNotice':edit({tags:[id]});break
 case 'untrack':prefs.courses=prefs.courses.filter(c=>c!==id);subject='';change();break
 case 'day':date=id;render();break
 case 'week':date=shift(date,+id);render();break
 case 'today':date=day;render();break
 case 'filter':filter=id;render();break
 case 'done':e.done=!e.done;change();toast(e.done?'Completed · Reopen in Inbox › Completed':'Reopened');break
 case 'toggle':if(store.plan.includes(id))store.remove(id);else store.save(id,store.version);modal.close();persist();toast(brief().clashes.length?'Plan updated · Check schedule overlaps':'Plan updated');break
 case 'resolve':{let [a,b]=id.split('|').map(get);show('Choose what to keep','<p>Removing a commitment changes your local plan only. It won’t cancel an event or change the original timetable.</p>'+row(a)+row(b));break}
 case 'focus':{let [date,start,end,key]=id.split('|');edit({title:'Study · '+(get(key)?.title||'Focus session'),date,start,end,category:'Schedule',source:'Personal planner',planned:true});break}
 case 'import':edit();break
 case 'extract':{if(!$('raw').value.trim()){$('error').textContent='Paste a message first.';return}let r=extractNotice($('raw').value);for(let [k,v] of Object.entries(r))if(k!=='tags'&&(k!=='source'||v)&&$('edit').elements.namedItem(k))$('edit').elements.namedItem(k).value=v;$('error').textContent=r.start&&!r.end?'Only a start time was found. Add an end time or clear both times.':'Review the suggestions and check the source.';break}
 case 'detail':show(e.title,'<p>'+esc(e.source)+' · '+relative(e.date)+' '+esc(e.start)+' '+esc(e.end)+'</p><p class="details">'+esc(e.detail)+'</p><div class="foot">'+link(e.url,'Original source')+(e.id.startsWith('local-')?btn('edit','Edit',id)+btn('delete','Delete',id,'line danger'):'')+(e.date?btn('toggle',store.plan.includes(id)?'Remove from plan':'Add to plan',id):'')+'</div>');break
 case 'edit':edit(e,true);break
 case 'delete':show('Delete this notice?','<p>'+esc(e.title)+' will also be removed from your plan.</p>'+btn('confirmDelete','Delete notice',id,'line danger'));break
 case 'confirmDelete':store.remove(id);store.entries=store.entries.filter(x=>x!==e);modal.close();change();break
 case 'close':batch=[];modal.close();break
 case 'settings':show('Preferences','<label>Interests, separated by commas<input id="interests" value="'+esc(prefs.interests.join(', '))+'"></label><p>These keywords prioritize opportunities and resources on this device.</p>'+btn('prefs','Save preferences','','solid'));break
 case 'prefs':prefs.interests=$('interests').value.split(',').map(s=>s.trim()).filter(Boolean).slice(0,20);modal.close();change();break
 case 'select':for(const input of document.querySelectorAll('input[name=batch]'))input.checked=id==='new'&&!batch[+input.value].previous;break
 case 'accept':{
 let n=0
 for(const input of document.querySelectorAll('input[name=batch]:checked')){
 const {record,previous}=batch[+input.value]
 if(previous){Object.assign(previous,cleanEntry(record,previous.id),{shared:false,added:Date.now()});if(!record.date)store.remove(previous.id);n++}
 else{const result=store.add(record);if(result.ok){result.entry.added=Date.now();n++}}
 }
 if(!n){$('inside').querySelector('p').textContent='Select at least one new or changed item.';break}
 modal.close();batch=[];page=1;filter='Recent';q='';change();toast(n+' imported');break
 }
 case 'export':{let list=visible().filter(x=>store.plan.includes(x.id)&&!x.done);if(!list.length)return toast('Add a dated item first');download('CampusRelay.ics',calendarText(list),'text/calendar');break}
 case 'backup':if(!visible().length)return toast('Your inbox is empty. Add or import a notice first.');download('CampusRelay-notices.json',JSON.stringify(store.entries.filter(e=>e.id.startsWith('local-')),null,2),'application/json');break
 case 'search':page=1;filter='All';q='';render();window.scrollTo(0,0);$('query').focus?.();break
 case 'category':edit({category:id});break
 case 'schedule':edit({category:'Schedule',date:id,source:'Personal planner',planned:true});break
 case 'file':$('file').click();break
 case 'refresh':checkSources();break
 case 'setup':setup(id);break
 case 'disconnect':show('Disconnect '+providerNames[id]+'?','<p>This removes saved authorization for the account. Other sources using this authorization may disconnect too. Imported records stay in your inbox.</p>'+btn('removeAuth','Disconnect',id,'line danger')+btn('close','Cancel'));break
 case 'removeAuth':
 case 'sync':{
 if(syncing||!localService()||!providers.some(x=>x[0]===id))break
 const disconnect=action==='removeAuth'
 if(disconnect)modal.close()
 const status=$('syncStatus')
 const headers={'X-CampusRelay':'review','X-CampusRelay-Timezone':Intl.DateTimeFormat().resolvedOptions().timeZone}
 if(!disconnect&&id==='Slack'){
 const channel=$('slackChannel')?.value?.trim()
 if(channel&&!/^[A-Z0-9]{5,32}$/i.test(channel))return toast('Enter a Slack channel ID, without a channel name or URL.')
 if(channel)headers['X-CampusRelay-Channel']=channel.toUpperCase()
 }
 syncing=id;target.disabled=true
 status.textContent=(disconnect?'Disconnecting ':'Fetching ')+providerNames[id]+'…'
 target.textContent=disconnect?'Disconnecting…':'Fetching…'
 try{
 const res=await fetch('/sync/'+(disconnect?'disconnect/':'')+id,{method:disconnect?'POST':'GET',headers,signal:AbortSignal.timeout(45000)})
 const result=await res.json()
 if(!res.ok){status.textContent=result.error||'Check access and try again.';toast(status.textContent);break}
 if(disconnect){syncing='';if(page===6)checkSources();toast('Disconnected');break}
 if(!Array.isArray(result.out))throw Error()
 if(page!==6||modal.open||status!==$('syncStatus')){toast('Fetch ended. Return to Sources to fetch again.');break}
 status.textContent='Fetched for review'
 review(result.out,result.skipped,result.truncated,true)
 }catch{status.textContent='Request failed. Check your connection and permissions, then try again.';toast(status.textContent)}
 finally{syncing='';target.disabled=false;target.textContent=disconnect?'Disconnect':'Fetch'}
 break
 }
 }
})
document.addEventListener('keydown',ev=>{
 if((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k'&&!modal.open&&!ev.target.closest?.('#agent-app,dialog')){
 ev.preventDefault();page=1;filter='All';q='';render();window.scrollTo(0,0);$('query').focus()
 }
})
document.addEventListener('campuschange',render)
if(typeof location!=='undefined'&&location.search){
 const params=new URLSearchParams(location.search)
 const name=params.get('connected')||params.get('authError')
 if(providers.some(p=>p[0]===name)){
 page=6
 toast(params.has('authError')?'Sign-in failed. Check authorization and try again.':'Sign-in returned. Check source status before fetching.')
 history.replaceState(null,'',location.pathname+location.hash)
 }
}
render()


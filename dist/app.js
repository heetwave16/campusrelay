import {hasDuration,estimate} from './notice.js'
import {cutoffFor} from './adaptive.js'
import {mountSpace,isStudy} from './space.js'
import {nextMinute,iso} from './core.js'
import {browserFeed,readExport,readCalendarResponse,providerIdentity} from './intake.js'
import {store,prefs,persist,resetWorkspace,exportWorkspace,reviewWorkspace,applyWorkspace,backupLimit,visible,day,workspaceState,priorMode,undoWorkspaceMode,setWorkspaceMode,loadDemoScenario} from './board.js'
import {courseList,prepareImport,calendarText,calendarItems,extractNotice,validateEntry,cleanEntry,slots,shift,personalBrief,parseCalendar,parseEml,minutes,clock,safeUrl,findStudySlots} from './core.js'
import {CATEGORIES} from './data.js'
import {peerURL} from './peer-config.js'
import {McpClient} from './runtime/mcp.js'

const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`
const dateText=(date,opts={day:'numeric',month:'short'})=>date?new Date(date+'T12:00:00').toLocaleDateString('en-GB',opts):'No date'
const relative=d=>d===day?'Today':d===shift(day,1)?'Tomorrow':dateText(d)
const btn=(action,label,id='',cls='line')=>'<button type="button" class="'+cls+'" data-do="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>'
const link=(url,label)=>safeUrl(url)?'<a class="line" rel="noopener noreferrer" target="_blank" href="'+esc(safeUrl(url))+'">'+esc(label)+' ↗</a>':''
const get=id=>store.entries.find(e=>e.id===id)
const activePeerURL=()=>(typeof globalThis!=='undefined'&&globalThis.__campusLinks?.opportunity_board)||peerURL||''
const pages=['Daily brief','Inbox','My plan','Opportunities','Resources','Ask agents','Sources','Courses']
let space,workspaceReview
let subject='',page=(()=>{try{const p=Number(sessionStorage.getItem('campusrelay-page'));return Number.isInteger(p)&&p>=0&&p<=7?p:0}catch{return 0}})(),date=day,filter='All',q='',toastTimer,batch=[],draft=null
const saveTabPage=()=>{try{sessionStorage.setItem('campusrelay-page',String(page))}catch{}}
let mcpServerTools=[]
const modal=$('modal')
modal.addEventListener?.('close',()=>{
 if(!modal.open){batch=[];draft=null;workspaceReview=null;$('inside').innerHTML='';$('modal-title').textContent=''}
})
if(typeof globalThis!=='undefined'){
 globalThis.__campusUi={
  setPage(next){page=Math.max(0,Math.min(pages.length-1,Number(next)||0));render();openWorkspace();}
 }
}
// Reuse the same navigation and delegated actions inside a native modal on small screens.
if(window.matchMedia){
 const drawer=$('navDrawer'),rail=document.querySelector('.rail')
 const compact=window.matchMedia('(max-width: 1024px)')
 function placeRail(){
  if(compact.matches)drawer.append(rail)
  else{
   if(drawer.open)drawer.close()
   drawer.after(rail)
  }
 }
 placeRail()
 compact.addEventListener('change',placeRail)
 $('openNav').onclick=()=>drawer.showModal()
 drawer.addEventListener('click',event=>{
  if(event.target===drawer||event.target.closest('button'))drawer.close()
 })
}
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3800)}
function show(title,html){$('modal-title').textContent=title;$('inside').innerHTML=html;if(!modal.open)modal.showModal();else reveal($('inside'),6,0);modal.scrollTop=0}
function change(){store.version++;persist()}
function row(e,agenda=false){
 const saved=store.plan.includes(e.id),local=e.id.startsWith('local-')
 return '<article data-record="'+esc(e.id)+'" class="item '+(agenda?'timeline':'')+'">'+(agenda?'<span class="time">'+(e.start||'All day')+'</span>':'<button class="boxcheck '+(e.done?'checked':'')+'" aria-label="'+esc((e.done?'Reopen ':'Complete ')+e.title)+'" data-do="done" data-id="'+esc(e.id)+'">'+(e.done?'✓':'')+'</button>')+'<div class="grow"><div class="between"><span class="tag '+e.category+'">'+e.category+'</span><span class="when">'+(e.date?relative(e.date)+(e.start?' · '+e.start+(e.end?'–'+e.end:''):e.dueTime?' · '+e.dueTime:''):'')+'</span></div><h3>'+btn('detail',e.title,e.id,'title')+'</h3><small>'+esc(e.source)+(e.room?' · '+esc(e.room):'')+(local?(e.shared?' · AI enabled':' · Private'):'')+'</small><div class="foot">'+(e.date&&!e.done?btn('toggle',saved?'Remove from plan':'Add to plan',e.id,saved?'line':'soft'):'')+link(e.url,'Source')+btn('detail','Details',e.id,'jump')+'</div></div></article>'
}
function compactAgendaRows(list,dateValue){
 if(!list.length)return `<div class="free">${icon(10)}No plans for ${dateValue===day?'today':dateText(dateValue)}</div>`
 return '<div class="compactTimeline">'+list.map(e=>`<button type="button" class="compactRow" data-do="detail" data-id="${esc(e.id)}"><span class="time">${esc(e.start?`${e.start}–${e.end}`:'All day')}</span><span class="compactTitle">${esc(e.title)}</span><span class="tag ${e.category}">${e.category}</span></button>`).join('')+'</div>'
}
const rows=(arr,empty='Nothing here yet.',agenda=false)=>arr.map(e=>row(e,agenda)).join('')||'<p class="empty">'+esc(empty)+'</p>'
const panel=(title,body,action='',cls='')=>'<section class="panel'+(cls?' '+cls:'')+'"><div class="between"><h2>'+esc(title)+'</h2>'+action+'</div>'+body+'</section>'
const brief=()=>personalBrief(visible(),store.plan,day,prefs.interests)
function conflictsHTML(b){
 if(!b.clashes.length)return ''
 const banner=`<div class="conflictSummary">${plural(b.clashes.length,'overlap')} detected in your plan</div>`
 return banner+b.clashes.map(p=>'<section class="alert"><b>'+relative(p.date)+' · '+(minutes(p.overlapEnd)-minutes(p.overlapStart))+' min overlap</b><p>'+esc(p.firstTitle)+' and '+esc(p.secondTitle)+' overlap from '+p.overlapStart+' to '+p.overlapEnd+'.</p>'+btn('resolve','Review options',p.first+'|'+p.second,'jump')+'</section>').join('')
}
function planner(compact=false){
 const days=Array.from({length:7},(_,i)=>shift(date,-((new Date(date+'T12:00').getDay()+6)%7)+i))
 const list=visible().filter(e=>store.plan.includes(e.id)&&e.date===date&&!e.done).sort((a,b)=>a.start.localeCompare(b.start))
 const controls=`<div class="weekNav">${btn('today','Today')}<button class="iconbtn" data-do="week" data-id="-7" aria-label="Previous week">${icon(8)}</button><button class="iconbtn" data-do="week" data-id="7" aria-label="Next week">${icon(9)}</button></div>`
 const week=days.map(d=>`<button data-do="day" data-id="${d}" aria-pressed="${date===d}" aria-label="${dateText(d,{weekday:'short',day:'numeric',month:'long'})}" class="${date===d?'active':''}">${dateText(d,{weekday:'short'})} <b>${Number(d.slice(-2))}</b></button>`).join('')
 const agenda=compact?compactAgendaRows(list,date):(list.length?rows(list,'',true):`<div class="free">${icon(10)}No plans for ${date===day?'today':dateText(date)}</div>`)
 return panel(dateText(date,{month:'long',year:'numeric'}),`<div class="days">${week}</div>${agenda}<div class="foot schedule"><button class="soft" data-do="schedule" data-id="${date}">${icon(11)} Schedule an item</button>${store.plan.length?btn('export','Export calendar'):''}</div>`,controls)
}
// Only the calendar changes on date navigation. Keep the rail, feed and search DOM in place.
function selectDate(next,trigger){
 const previous=date
 date=next
 const calendar=trigger.closest('.panel')
 if(!calendar?.querySelector)return render()
 const sameWeek=!!calendar.querySelector(`[data-do="day"][data-id="${date}"]`)
 const restore=trigger===document.activeElement
 const isCompact=!!trigger.closest('#pulse')
 calendar.outerHTML=planner(isCompact)
 const strip=document.querySelector('#screen .days')
 const panelEl=strip.parentElement
 if(restore){
  const {do:action,id}=trigger.dataset
  panelEl.querySelector(`[data-do="${action}"][data-id="${id}"]`)?.focus({preventScroll:true})
 }
 space?.drawDay(date)
 if(date===previous)return
 const offset=date>previous?18:-18
 if(sameWeek) reveal(strip.querySelector('.active'),0,0,0.85)
 else reveal(strip,offset,0)
 reveal(panelEl.querySelector('.free,.timeline,.compactTimeline'),0,5)
}

const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)')
function reveal(el,x=0,y=10,scale=1,delay=0){
 if(!el?.animate||motionPreference?.matches)return
 el.animate([
  {opacity:0,transform:`translate(${x}px,${y}px) scale(${scale})`},
  {opacity:1,transform:'translate(0,0) scale(1)'}
 ],{duration:320,delay,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'})
}
const artObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
 for(const entry of entries)entry.target.classList.toggle('inView',entry.isIntersecting)
})
let lastPage
function animateView(){
 const screen=$('screen')
 artObserver?.disconnect()
 if(artObserver)screen.querySelectorAll('.flight,.orbits').forEach(el=>artObserver.observe(el))
 if(page!==lastPage){
  const initial=lastPage===undefined
  lastPage=page
  if(initial)return
  if(!screen.querySelector||motionPreference?.matches)return
  const parts=page===0?['.masthead','.cover','.deck','#pulse']:['.lead',':scope > .panel, :scope > .columns']
  parts.forEach((selector,i)=>reveal(screen.querySelector(selector),0,12,1,i*48))
  reveal(document.querySelector('#nav .active svg'),0,0,.78)
 }else if(page===1||page===7){
  reveal(screen.querySelector?.(page===1?'#listing':':scope > .panel:nth-of-type(2)'),0,5)
 }
}
function suggestedSlot(b){
 let n=new Date(),from=Math.max(540,nextMinute(n))
 return slots(b.timeline,day,45,from)[0]||slots(b.timeline,shift(day,1),45)[0]
}
function orbitPrint(){
 return `<svg class="orbits" aria-hidden="true" viewBox="0 0 160 160" fill="none" stroke="currentColor" stroke-width="1.3">
     ${Array.from({length:18},(_,i)=>`<ellipse cx="80" cy="80" rx="31" ry="76" style="--angle:${10*i}deg" transform="rotate(${10*i} 80 80)"/>`).join('')}
     <circle cx="80" cy="80" r="19" fill="var(--accent)" stroke="none"/>
   </svg>`
}
function focus(b,pick=suggestedSlot(b)){
 if(!pick)return ''
 let task=b.ranked.find(e=>e.category==='Academic'&&e.date>=pick.date&&(e.date!==pick.date||cutoffFor(e)>=pick.end)&&!store.entries.some(r=>r.studyFor===e.id&&store.plan.includes(r.id)))
 const highlight=workspaceState.mode==='exam_crunch'?' spotlightFocus':''
 return `<section class="panel focus${highlight}">
   <div class="studyLabel">${icon(12)} Suggested study block</div>
   <h2>${pick.start} – ${pick.end}</h2>
   <small>${relative(pick.date)} · 45 min</small>
   ${task?`<p>Prepare for ${esc(task.title)}</p>`:''}
   <button class="jump" data-do="focus" data-id="${esc([pick.date,pick.start,pick.end,task?.id||''].join('|'))}">Review block ${icon(13)}</button>
   ${orbitPrint()}</section>`
}
function inbox(){
 let list=visible().filter(e=>!isStudy(e)&&(filter==='All'&&!e.done||filter==='Completed'&&e.done||filter==='Recent'&&e.added&&Date.now()-e.added<259200000||filter===e.category&&!e.done)&&q.toLowerCase().split(/\s+/).every(t=>[e.title,e.source,e.detail,...e.tags].join(' ').toLowerCase().includes(t)))
 if(!visible().length)return emptyState(1,'Your inbox is ready','Bring in notices from a calendar file, email, GitHub feed, or paste a message.',btn('page','Open sources','6','soft'))
 return rows(list,'No matches. Try another filter or import a notice.')
}
// Each glyph has an ink contour and, where useful, a second accent stroke.
const glyphs=[
 ['M4 4.5A1.5 1.5 0 0 1 5.5 3h11A1.5 1.5 0 0 1 18 4.5V19a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2ZM18 8h3.5v11.5A1.5 1.5 0 0 1 20 21M7.5 13h7m-7 3.5H12','M7.5 7h7v2.5h-7z'],
 ['M2.5 13.5 5 5.7A2 2 0 0 1 7 4.3h10a2 2 0 0 1 2 1.4l2.5 7.8v5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2zM3 13.5h5l1.8 3h4.4l1.8-3h5','M8.5 8.5h7'],
 ['M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7.5 3v4m9-4v4M3 10h18','m9 15.2 2 2 4.2-4.3'],
 ['M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0Z','m16.5 7.5-2.8 6.2-6.2 2.8 2.8-6.2Z'],
 ['M3 7.5h6l2-3h7q2 0 2 2V10M3 7.5v11A1.5 1.5 0 0 0 4.5 20h13.7q1.5 0 1.8-1.6l1.6-8.1H7L5.2 20','M10 14h6'],
 ['M7 8h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3ZM12 8V5M2 13v3m20-3v3','M9 13v2m6-2v2M13.5 3.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z'],
 ['M7 8V4m10 4V4M5 8h14v3a7 7 0 0 1-14 0ZM12 18v3','M9 12h6'],
 ['M2 8.8 12 4l10 4.8-10 4.8ZM5.5 10.6v5.6q6.5 5.3 13 0v-5.6','M22 9v7m0 2v1'],
 ['M15 6l-6 6 6 6'],['M9 6l6 6-6 6'],
 ['M2 17h20M6 20.5h12M6 14a6 6 0 0 1 12 0','M12 2.5v2.2M4 6l1.6 1.6M20 6l-1.6 1.6M1.5 13H3m18 0h1.5'],
 ['M5 12h14M12 5v14'],['M9.5 2.5h5M12 3v2.5m6 2 1.7-1.7M20 13.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z','M12 9v4.5l2.7 1.7'],
 ['M4 12h16m-6-6 6 6-6 6'],['M5 19 19 5M6 5h13v13'],
 ['M4 5h16q1 0 1 1v12q0 1-1 1H4q-1 0-1-1V6q0-1 1-1Z','m3.5 6 8.5 7 8.5-7'],
 ['M5 5h14q2 0 2 2v9q0 2-2 2h-8l-5 3v-3H5q-2 0-2-2V7q0-2 2-2Z','M8 10h8m-8 4h5'],
 ['M7 9v6m10-6v1q0 2-5 2t-5 3M10 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM10 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z','M20 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z']
]
function icon(i){
 const [line,accent]=glyphs[i]
 return `<svg class="glyph" aria-hidden="true" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${line}"/>${accent?`<path class="detailStroke" d="${accent}"/>`:''}</svg>`
}
const loopPath='M6 157C69 163 159 91 119 76C78 61 94 157 176 101Q201 84 237 51'
function flightPrint(tour=false){
 return `<svg class="flight" viewBox="0 0 300 180" aria-hidden="true" fill="none">
   ${tour?`<defs><mask id="inkTrail" maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="180">
     <path class="pen" d="${loopPath}" stroke="white" stroke-width="6" pathLength="100" stroke-dasharray="100 100"/>
   </mask></defs>`:''}
   <path class="route" ${tour?'mask="url(#inkTrail)"':''} d="${loopPath}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="4 6"/>
   <g class="pilot" transform="translate(262 32) rotate(-12)">
     <g class="note">
       <path d="M-31 -6 33 -19 1 23 -7 6Z" fill="#ff643b" stroke="#b3280c" stroke-linejoin="round"/>
       <path d="M-7 6 -16 20 -15 2 33 -19Z" fill="#fffdf7" stroke="#b3280c" stroke-linejoin="round"/>
       <path d="M-7 6 -16 20 -3 14Z" fill="#922106"/>
       <path d="M-7 6 33 -19 1 23Z" fill="var(--accent)"/>
     </g>
   </g>
 </svg>`
}
function focusModeBar(){
 const modes=[
  ['default','Standard'],
  ['exam_crunch','Exam Crunch'],
  ['conflict_triage','Conflict Triage'],
  ['opportunity_discovery','Opportunity Discovery']
 ]
 return `<div class="focusModeBar" role="region" aria-label="Workspace focus mode">
   <span class="kicker" style="margin:0">Focus mode</span>
   <div class="tabs">${modes.map(([id,label])=>btn('focusMode',label,id,workspaceState.mode===id?'active':'')).join('')}</div>
   ${priorMode?btn('undoMode','Undo'):''}
   ${workspaceState.reason?`<small class="modeReason">${esc(workspaceState.reason)}</small>`:''}
 </div>`
}
function startPanel(title,b,pick,empty){
 const count=b.timeline.filter(e=>e.date===day).length
 const status=count?`${plural(count,'plan')} today`:'No plans today'
 const overlapNote=b.clashes.length?`<a href="#pulse" data-do="jumpToday">${icon(2)}${plural(b.clashes.length,'overlap')}</a>`:''
 const now=new Date()
 const hour=now.getHours()
 const next=b.timeline.find(e=>e.date!==day||!e.end||minutes(e.end)>hour*60+now.getMinutes())
 const notice=next||b.ranked.find(e=>!store.plan.includes(e.id))
 const when=notice?.date?[relative(notice.date),notice.start&&`${notice.start}–${notice.end}`].filter(Boolean).join(' · '):''
 const edition=hour<12?'Morning':hour<17?'Afternoon':'Evening'
 return `<header class="masthead">
   <div>
     <div class="edition"><time id="brief-date" datetime="${day}">${dateText(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</time></div>
     <h1>${title}</h1>
   </div>
   <div class="summary">
     <a href="#pulse" data-do="jumpToday">${icon(2)}${status}</a>
     ${overlapNote}
     ${pick?`<a href="#study" data-do="jumpStudy">${icon(12)}Study block ${pick.date===day?'':'tomorrow '}${pick.start}–${pick.end}</a>`:''}
   </div>
 </header>
 <section class="cover${notice?' featured':''}">
   ${flightPrint()}
   <div class="coverCopy">
     <div class="kicker">${next?'On your plan':notice?'From your inbox':empty?'Getting started':edition+' edition'}</div>
     ${notice?`<h2>${esc(notice.title)}</h2>
       <p>${esc([when,notice.source].filter(Boolean).join(' · '))}</p>
       <div class="foot">${btn('detail','View details',notice.id,'solid')}
         ${next?btn('openPlan','See in my plan',notice.date):btn('page','Open inbox',1)}</div>`:
       `<h2>Campus updates,<br><em>one clear plan.</em></h2>
       <p>Paste a deadline. Get a seven-day study plan that adapts when classes move or you miss a session.</p>
       <div class="foot"><button class="solid" data-do="quick-start">Add a deadline ${icon(13)}</button>${btn('loadDemo','Load Demo Scenario','','line')}<small>7 synthetic notices</small></div>`}
   </div>
 </section>`
}
function setupPanel(){
 const actions=[
  [7,'Track a course','Organize notices by subject.'],
  [2,'Import a calendar','Add events from an iCalendar file.'],
  [5,'Ask agents','Check deadlines and find free time.']
 ]
 const links=actions.map(([i,title,detail])=>`<button data-do="${i===2?'file':'page'}" data-id="${i}"><span class="badgeIcon">${icon(i)}</span><span><strong>${title}</strong><small>${detail}</small></span>${icon(14)}</button>`).join('')
 return panel('Set up your workspace',`<div class="shortcuts">${links}</div><div class="foot" style="margin-top:16px">${btn('import','Paste a notice','','line')}<small>The demo adds 7 synthetic notices and one conflict</small></div><input hidden type="file" id="file" accept=".ics">`)
}
function emptyState(i,title,info,action=''){
 return '<div class="emptyState"><span class="badgeIcon">'+icon(i)+'</span><h3>'+esc(title)+'</h3><p>'+esc(info)+'</p>'+action+'</div>'
}
const providers=[
 ['Gmail','Search recent campus mail','GOOGLE_ACCESS_TOKEN','gmail.readonly'],
 ['Calendar','Primary calendar events in the next 14 days','GOOGLE_ACCESS_TOKEN','calendar.events.readonly'],
 ['Classroom','Courses and coursework','GOOGLE_ACCESS_TOKEN','classroom.courses.readonly and classroom.coursework.me.readonly'],
 ['Drive','Recent file metadata','GOOGLE_ACCESS_TOKEN','drive.metadata.readonly'],
 ['Slack','Recent channel messages','SLACK_TOKEN and SLACK_CHANNEL','History permission for the selected channel'],
 ['Outlook','Recent Outlook mail','MICROSOFT_ACCESS_TOKEN','Mail.Read'],
 ['OutlookCalendar','Outlook calendar events','MICROSOFT_ACCESS_TOKEN','Calendars.Read'],
 ['GitHub','Open issues assigned to you','GITHUB_TOKEN','Read access to issues']
]
const providerNames={Gmail:'Gmail',Calendar:'Google Calendar',Classroom:'Google Classroom',Drive:'Google Drive',Slack:'Slack',Outlook:'Outlook',OutlookCalendar:'Outlook Calendar',GitHub:'GitHub'}
let providerState=[],syncing='',statusSerial=0
const localService=()=>typeof location!=='undefined'&&location.protocol==='http:'&&(['127.0.0.1','localhost'].includes(location.hostname))
let currentBatch=null,reviewVersion
function openSource(id){
 const calendar=id.endsWith('Calendar'),git=id==='GitHub',slack=id==='Slack'
 const hint=calendar?'Calendar feed URL or .ics file':git?'Public username or owner/repo':slack?'Channel ID for live API · JSON export or webhook payload for offline replay':id==='Classroom'?'JSON or CSV gradebook':id==='Drive'?'Syllabus .txt or .md':'Email thread, .eml or .mbox'
 show(providerNames[id],`<div class="sourceDrawer"><p>${hint}</p>
 <label class="drop" id="dropSource">Drop a file here or choose one<input type="file" id="nativeFile"></label>
 <label>Local text or export<textarea rows="4" id="nativeText"></textarea></label>
 ${btn('nativeRead','Review local import',id,'solid')}
 <h3>Live sync</h3>
 ${git||slack||calendar?'<label>'+ (git?'Username or repository · leave blank with a token for your issues':slack?'Channel ID':'Feed URL · leave blank for API')+'<input id="nativeTarget" autocomplete="off"></label>':''}
 <label>Short-lived ${git?'GitHub token · optional':'access token · API only'}<input id="nativeToken" type="password" autocomplete="off"></label>
 <small>Read permissions · ${esc(providers.find(p=>p[0]===id)[3])}. Tokens are cleared after use. Imported records stay on this device.</small>
 ${btn('nativeFetch','Fetch and review',id,'soft')}<p role="status" id="nativeStatus"></p></div>`)
 const drop=$('dropSource')
 drop.ondragover=e=>e.preventDefault()
 drop.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length){$('nativeFile').files=e.dataTransfer.files;drop.classList.add('ready')}}
}
globalThis.__campusUi.openSource=openSource
async function nativeReview(id,live){
 const status=$('nativeStatus'),file=$('nativeFile').files[0],target=$('nativeTarget')?.value.trim()||''
 if(status.dataset.busy==='true')return
 const token=$('nativeToken').value.trim().replace(/^Bearer\s+/i,'')
 $('nativeToken').value=''
 status.dataset.busy='true'
 const buttons=modal.querySelectorAll('[data-do=nativeRead],[data-do=nativeFetch]')
 buttons.forEach(b=>b.disabled=true)
 status.textContent=live?'Fetching '+providerNames[id]+' for review…':'Reading on this device…'
 try{
  if(!live&&file?.size>2000000)throw Error('File exceeds 2 MB')
  const result=live?await browserFeed(id,target,token):await readExport(id,file?await file.text():$('nativeText').value,file?.name)
  if(!modal.open||status!==$('nativeStatus'))return
  review(result.out,result.skipped,result.truncated,true,result.warning,result.cancellations)
  currentBatch={id,mode:live?'Live API':'Local file',calendar:id.endsWith('Calendar')}
 }catch(err){
  status.textContent=err instanceof SyntaxError?'Invalid JSON. Check your export.':err instanceof TypeError||/reach|network|fetch/i.test(err.message)?'Browser access blocked or offline. Download an export and use local import, or use the local bridge.':err.message
 }finally{
  status.dataset.busy='false'
  if(status===$('nativeStatus')&&!modal.querySelector('[role=alert]'))buttons.forEach(b=>b.disabled=false)
 }
}

const sourcePath=path=>localService()?'/'+path:'/api/source?route='+path
function sourceGrid(waiting=false){
 return providers.map(([id,description])=>{
 const state=providerState.find(x=>x.id===id)
 const count=store.entries.filter(e=>e.connector===id).length
 const action=waiting?'<small>Checking…</small>':state?.configured?btn('sync',syncing===id?'Fetching…':'Fetch',id,'solid'):state?.oauth?'<a class="solid" href="'+sourcePath('auth/'+id)+'" aria-label="Connect '+esc(providerNames[id])+'">Connect</a>':''
 const channel=state?.configured&&id==='Slack'?'<input id="slackChannel" autocomplete="off" placeholder="Channel ID" maxlength="32" aria-label="Slack channel ID">':''
 const label=state?.configured?(state.oauth?'Connected':'Configured locally'):state?.oauth?'Ready to connect':'No account connected'
 return '<article class="source"><div class="between"><span class="badgeIcon">'+icon(id.includes('Calendar')?2:id==='Slack'?16:id==='Classroom'?7:id==='Drive'?4:id==='GitHub'?17:15)+'</span>'+action+'</div><h3>'+esc(providerNames[id])+'</h3><small>'+description+'</small><p class="connection '+(state?.configured?'ready':'')+'">'+label+(count?' · '+count+' imported':'')+'</p>'+channel+btn('native',action?'Import options':'Open',id,action?'jump':'solid')+(state?.configured&&state.oauth?btn('disconnect','Disconnect',id,'jump'):'')+'</article>'
 }).join('')
}
async function checkSources(){
 const serial=++statusSerial
 const el=$('providerGrid'),status=$('syncStatus')
 providerState=[]
 el.innerHTML=sourceGrid(true)
 try{
 if(!localService()&&location.protocol!=='https:'){status.textContent='Open a source to import a file or use a temporary token.';el.innerHTML=sourceGrid();return}
 const response=await fetch(sourcePath('sync/status'),{headers:{'X-CampusRelay':'review'},signal:AbortSignal.timeout(4500)})
 if(!response.ok)throw Error()
 const result=await response.json()
 if(!Array.isArray(result.providers))throw Error()
 if(serial!==statusSerial)return
 providerState=result.providers
 status.textContent=providerState.some(p=>p.oauth||p.configured)?'Connect an account, then select Fetch to review records before importing.':'Account sign-in is not configured. Open a source for import options.'
 }catch{
 if(serial!==statusSerial)return
 status.textContent='Account sign-in is unavailable. Open a source for import options.'
 }
 el.innerHTML=sourceGrid()
}
function setup(id){
 const item=providers.find(p=>p[0]===id)
 if(!item)return
 show('Set up '+providerNames[id]+' (Optional Bridge)','<p>CampusRelay runs 100% in the browser on static HTTPS hosts without OAuth. To optionally use '+esc(providerNames[id])+' via a private local/hosted bridge:</p><ol><li>Grant read access for '+esc(item[3])+'.</li><li>Set <code>'+esc(item[2])+'</code> in the private bridge environment.</li><li>Start <code>node server.mjs</code> and open Sources.</li></ol>'+btn('close','Got it','','solid'))
}
function sourcesPage(){
 const mcpResultHtml=mcpServerTools.length
  ? `<div class="mcpToolsList"><small>Discovered MCP tools: ${mcpServerTools.map(t=>esc(t.name)).join(', ')}</small></div>`
  : ''
 return panel('Connect your accounts','<p role="status" id="syncStatus">Checking account connections…</p><div id="providerGrid" class="providerGrid"></div>',btn('refresh','Refresh'))+
 '<div class="columns">'+
  '<div id="cloud-account" hidden></div>'+
  panel('Local imports','<p>Import .ics calendars, Slack JSON exports, .eml emails, or paste notices directly in your browser. Files under 2 MB are parsed locally with review before saving.</p><div class="foot">'+btn('file','Choose .ics / .json / .eml','','soft')+'<input hidden type="file" id="file" accept=".ics,.json,.eml,.txt">'+btn('import','Paste a message')+'</div><div class="sourceInlineForm"><input id="icsUrl" type="url" placeholder="https://calendar.example/schedule.ics" aria-label="Public .ics calendar URL">'+btn('fetchIcsUrl','Sync .ics URL','','line')+'</div>')+
  panel('Connect Custom MCP Server','<p>Fetch open public GitHub repository issues (no token required) or connect an approved CORS-enabled third-party MCP server after consent.</p><div class="sourceInlineForm"><input id="ghRepo" placeholder="GitHub username or owner/repo" aria-label="Public GitHub repository">'+btn('fetchGitHubRepo','Sync GitHub issues','','soft')+'</div><div class="sourceInlineForm"><input id="mcpUrl" type="url" placeholder="https://tools.example/mcp" aria-label="Third-party MCP server URL">'+btn('connectMcp','Connect MCP (asks consent)','','line')+'</div>'+mcpResultHtml)+
 '</div>'+
 '<div class="columns">'+
  panel('Demo & data export','<p>Load seven synthetic notices dated relative to today, or save a complete backup including private notices, completion history and study preferences. Keep this unencrypted file private. Restore into an empty workspace.</p><div class="foot">'+btn('loadDemo','Load Demo Scenario','','soft')+btn('workspaceBackup','Back up workspace')+btn('workspaceFile','Restore backup')+'<input hidden type="file" id="workspace-file" accept=".json">'+btn('backup','Download notices')+btn('export','Export calendar')+btn('exportWithDeadlines','Export with linked deadlines')+'</div>')+
 '</div>'
}
function render(){
 const navOffset=$('nav').scrollLeft
 const b=brief(),list=visible(),count=list.filter(e=>!e.done&&!isStudy(e)).length
 $('nav').innerHTML=[0,1,2,7,3,4,5,6].map(i=>([0,3,5].includes(i)?'<div class="navGroup">'+({0:'Workspace',3:'Discover',5:'Tools'})[i]+'</div>':'')+'<button data-do="page" data-id="'+i+'" '+(page===i?'class="active" aria-current="page"':'')+'>'+icon(i)+pages[i]+(i===1&&count?'<span class="counter">'+count+'</span>':'')+'</button>').join('')
 $('nav').scrollLeft=navOffset
 $('where').textContent=pages[page]
 const title=['Your daily brief','Campus inbox','Plan your week','Opportunities','Learning resources','Agent workspace','Connected sources','Your courses'][page]
 const subtitle=['', 'Search notices, review imports or reopen completed work.', 'Only timed items are checked for overlaps. Times follow this device.', 'Your saved opportunities ranked by interest and matched against free slots.', 'Collect course readings, references and useful links.', 'Run a local check or ask your connected model below.', 'Browser-native imports, public feeds, and optional hosted extensions. Every new item starts private.', 'Group classes, assignments and resources by course name or tag.'][page]
 let body=page===0?'':`<header class="lead">
   <div class="edition"><time datetime="${day}">${dateText(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</time></div>
   <h1>${title}</h1>${subtitle?`<p>${subtitle}</p>`:''}${flightPrint()}
 </header>`
 if(page===0){
 const mode=workspaceState.mode
 const shownIds=new Set()
 const priorities=b.ranked.filter(e=>e.date&&e.category!=='Resource'&&(mode!=='exam_crunch'||e.category==='Academic')).slice(0,mode==='exam_crunch'?6:4)
 for(const item of priorities)shownIds.add(item.id)
 const recent=list.filter(e=>e.added&&Date.now()-e.added<259200000&&!e.done&&!shownIds.has(e.id)).sort((a,b)=>b.added-a.added)
 for(const item of recent.slice(0,4))shownIds.add(item.id)
 const matches=b.ranked.filter(e=>e.category==='Opportunity'&&(mode==='opportunity_discovery'||!shownIds.has(e.id))).slice(0,mode==='opportunity_discovery'?6:2)


 const recentSection=(mode==='default'&&recent.length)?panel('Last 72 hours',rows(recent.slice(0,4),'No new notices in the last three days.'),btn('page','Sources','6','jump')):''
 const prioritiesSection=panel(mode==='exam_crunch'?'Exam & deadline crunch':'Needs attention',priorities.length?rows(priorities):emptyState(1,'No pending deadlines','Add a dated notice to see it here.'),btn('page','All notices','1','jump'),mode==='exam_crunch'?'spotlightPanel':'')
 const opportunitiesSection=matches.length?panel(mode==='opportunity_discovery'?'Spotlighted opportunities':'For your interests',rows(matches),btn('settings','Edit','','jump'),mode==='opportunity_discovery'?'spotlightPanel':''):''

 const attention=mode==='conflict_triage'
  ?(conflictsHTML(b)||panel('No overlaps','Your scheduled plan currently has 0 overlaps.',btn('page','Open planner','2','jump')))+(priorities.length?prioritiesSection:'')
  :mode==='opportunity_discovery'
  ?(opportunitiesSection||emptyState(3,'No opportunities yet','Import or ask the Opportunity Board peer for open issues.',btn('page','Ask agents','5','soft')))+conflictsHTML(b)
  :conflictsHTML(b)+prioritiesSection+recentSection

 const pick=list.length?suggestedSlot(b):null
 body=startPanel(title,b,pick,!list.length)+(list.length||priorMode?focusModeBar():'')+`
   <div class="workspace">
     <section class="deck" aria-label="Workspace">
       ${list.length?attention:setupPanel()}
       ${mode==='opportunity_discovery'?'':opportunitiesSection}
     </section>
     <aside id="pulse" aria-label="Daily schedule" tabindex="-1">
       ${planner(true)}
       ${pick?`<div id="study" tabindex="-1">${focus(b,pick)}</div>`:''}
     </aside>
   </div>`
 }
 if(page===1)body+=panel('All sources','<input class="field" id="query" type="search" aria-label="Search inbox" placeholder="Search notices, topics or sources" value="'+esc(q)+'"><div class="tabs">'+['All','Recent',...CATEGORIES,'Completed'].map(x=>btn('filter',x,x,x===filter?'active':'')).join('')+'</div><div id="listing">'+inbox()+'</div>')
 if(page===2)body+='<div class="columns"><div>'+conflictsHTML(b)+planner(false)+focus(b)+'</div><div>'+panel('Coming up',b.timeline.length?rows(b.timeline):emptyState(2,'No upcoming commitments','Use Add to plan on a dated notice or schedule a new one.',btn('schedule','Schedule an item',date,'soft')))+'</div></div>'
 if(page===3||page===4){
 const category=page===3?'Opportunity':'Resource',items=b.ranked.filter(e=>e.category===category)
 const gaps=page===3?findStudySlots(visible(),store.plan,day,60,shift(day,3),3):[]
 const slotSummary=page===3&&gaps.length?`<p class="slotMatchNote">Local free windows ready for sprints: ${gaps.slice(0,3).map(g=>`${relative(g.date)} ${g.start}–${g.end}`).join(' · ')}</p>`:''
 let board=''
 const pUrl=activePeerURL()
 if(page===3&&safeUrl(pUrl))board=link(new URL('./',pUrl).href,'Opportunity board')
 body+=panel(page===3?'Your matches':'Resource shelf',slotSummary+'<div class="foot">'+board+btn('category',page===3?'Add opportunity':'Add resource',category,'soft')+'</div>'+(items.length?rows(items):emptyState(page,page===3?'No active opportunities':'No saved resources',page===3?'Import announcements or ask the peer Opportunity Board in Ask agents.':'Add a link and tag the course to find it later.',btn('page','Open sources','6'))),btn('settings','Interests','','jump'))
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
 $('assistant').hidden=page!==5&&!space?.opened()
 $('screen').innerHTML=body
 space?.paint(page,date)
 animateView()
 if(page===6){
  checkSources()
  if(typeof document.createElement==='function'&&location.protocol!=='file:'){
   const target=$('cloud-account')
   import('./cloud.js').then(m=>m.mountCloud(target)).catch(()=>{if(target?.isConnected)target.textContent='Cloud connection unavailable.'})
  }
 }
 if(page===7)$('courseAdd').onsubmit=ev=>{ev.preventDefault();let name=new FormData(ev.target).get('course').trim();if(!name)return;subject=name;prefs.courses=[...new Set([...(prefs.courses||[]),name])];change()}
 if(page===6)$('workspace-file').onchange=async event=>{
  const file=event.target.files[0]
  event.target.value=''
  if(!file)return
  if(file.size>backupLimit)return toast('Choose a workspace backup under 8 MiB.')
  try{
   const preview=reviewWorkspace(await file.text())
   if(page!==6||modal.open)return
   workspaceReview=preview
   show('Restore workspace?', '<p>'+plural(preview.records,'record')+' · '+preview.scheduled+' in My plan · '+preview.completed+' completed</p><p>Restores study hours, estimates, interests and courses. All notices become private. Account and AI settings stay unchanged.</p><div class="foot">'+btn('close','Cancel')+btn('workspaceRestore','Restore privately','','solid')+'</div>')
  }catch{toast('Invalid workspace backup. Use Local imports for notice exports.')}
 }
 if(page===1)$('query').oninput=e=>{q=e.target.value;$('listing').innerHTML=inbox()}
 if(page===6||(page===0&&!list.length))$('file').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 e.target.value=''
 try{
 if(f.size>2e6)throw Error()
 const text=await f.text()
 if(/\.ics$/i.test(f.name)){
 const result=parseCalendar(text);review(result.out,result.skipped,false,false,undefined,result.cancellations)
 }else if(/\.eml$/i.test(f.name)){
 const result=parseEml(text);review(result.out,result.skipped)
 }else{
 const records=JSON.parse(text)
 const arr=Array.isArray(records)?records:Array.isArray(records?.messages)?records.messages:null
 if(!arr)throw Error()
 review(arr.slice(0,200).map(x=>typeof x?.text==='string'?{...extractNotice(x.text,new Date(+x.ts*1000||Date.now())),source:'Slack export'}:x),Math.max(0,arr.length-200))
 }
 }catch{toast('Could not read file. Use an ICS, EML, or JSON array up to 2 MB.')}
 }
}
function edit(e={},isEdit=false){
 draft=isEdit?e.id:null
 const versionAtOpen=store.version
 const field=(name,label,type='text')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(e[name])+'"></label>'
 show(isEdit?'Edit notice':'Add a notice','<form id="edit">'+(!isEdit?'<label>Paste a message<textarea id="raw" rows="3" maxlength="3000" placeholder="Paste a notice from your class, club or department"></textarea></label>'+btn('extract','Extract details','','soft')+'<small>Review relative dates and supply missing end times.</small>':'')+field('title','Title')+'<label>Category<select name="category">'+CATEGORIES.map(c=>'<option '+(c===e.category?'selected':'')+'>'+c+'</option>').join('')+'</select></label>'+field('source','Source')+field('url','Source link','url')+field('date','Date','date')+field('dueTime','Academic deadline time (optional)','time')+
 '<label>Academic work in minutes (optional)<input type="number" name="effort" min="1" max="1800" step="1" value="'+esc(e.category==='Academic'?e.effort:'')+'"></label>'+'<div class="group">'+field('start','Start','time')+field('end','End','time')+'</div>'+field('room','Room / location (optional)')+field('courseCode','Course code (optional)')+'<label>Details<textarea name="detail" rows="3">'+esc(e.detail)+'</textarea></label>'+field('tags','Tags, comma separated')+'<label><input type="checkbox" name="shared" '+(e.shared?'checked':'')+'> Allow my AI provider to read this record</label><label><input type="checkbox" name="planned" '+(store.plan.includes(e.id)||e.planned?'checked':'')+'> Include in my plan</label><p id="error" role="alert"></p><button class="solid">Save notice</button></form>')
 $('edit').onsubmit=ev=>{ev.preventDefault();if(versionAtOpen!==store.version){$('error').textContent='Workspace changed. Close and review again.';return}let obj=Object.fromEntries(new FormData(ev.target));
 if(obj.category==='Academic'&&obj.effort){
  obj.effort=Number(obj.effort)
  if(obj.effort===e.effort){obj.steps=e.steps;obj.priority=e.priority}
 }else delete obj.effort
 obj.tags=obj.tags.split(',').map(x=>x.trim()).filter(Boolean);if(obj.courseCode&&!obj.tags.includes(obj.courseCode))obj.tags.push(obj.courseCode);let err=validateEntry(obj)||(obj.planned&&!obj.date?'Choose a date for your plan.':'');if(err){$('error').textContent=err;return}
 let rec=draft?get(draft):store.add(obj).entry;if(!rec){$('error').textContent='Unable to store this notice. Check your browser permissions and try again.';return}if(draft&&rec.studyFor&&(obj.shared&&!rec.shared||obj.start!==rec.start||obj.end!==rec.end))delete rec.studyFor
 if(!obj.effort){delete rec.effort;delete rec.steps;delete rec.priority}
 Object.assign(rec,cleanEntry(obj,rec.id),{shared:!!obj.shared,added:rec.added||Date.now()});if(obj.planned)store.save(rec.id,store.version);else store.remove(rec.id);modal.close();document.dispatchEvent(new Event('campussaved'));change();toast('Saved to inbox')}
}
function review(list,skipped=0,truncated=false,live=false,warning='',cancellations=[]){
 reviewVersion=store.version
 currentBatch=null
 reviewVersion=store.version
 const fingerprint=e=>JSON.stringify([e.title,e.date,e.start,e.end,e.dueTime,e.source])
 const seen=new Set(store.entries.map(fingerprint)),ids=new Set()
 const existing=new Map(store.entries.filter(e=>e.providerId).map(e=>[providerIdentity(e.providerId),e]))
 batch=[]
 for(let item of list){
 try{
 const r=prepareImport(item)
 if(validateEntry(r)||batch.length>=200){skipped++;continue}
 const record=cleanEntry({...r,connector:undefined},'')
 if(!live&&!record.providerId?.startsWith('ical:'))delete record.providerId
 const key=fingerprint(record)
 let previous
 if(record.providerId){
 const identity=providerIdentity(record.providerId)
 previous=existing.get(identity)
 if(previous)record.providerId=previous.providerId
 if(ids.has(identity)||previous&&JSON.stringify(cleanEntry({...previous,connector:undefined},''))===JSON.stringify(record)){skipped++;continue}
 ids.add(identity)
 }else if(seen.has(key)){skipped++;continue}
 seen.add(key);batch.push({record,previous,warning:r.warning})
 }catch{skipped++}
 }
 // A missing row never implies cancellation. Only explicit series exceptions
 // can offer to release a slot, and every change starts unchecked.
 for(const id of new Set(cancellations)){
  const previous=existing.get(id)
  if(!id.startsWith('ical:')||!previous?.date||previous.category!=='Schedule'||previous.done||ids.has(id))continue
  if(batch.length>=200){skipped++;continue}
  const record={...previous,date:'',start:'',end:'',dueTime:'',
   title:('Cancelled · '+previous.title).slice(0,180)}
  batch.push({previous,record,warning:'Remove '+previous.date+' '+previous.start+' from My plan and keep an undated private inbox copy.'})
 }
 const updates=batch.filter(x=>x.previous).length
 const info=e=>esc([e.source,e.date,e.start||e.dueTime,e.end].filter(Boolean).join(' · '))
 show('Review imports','<p>'+ (batch.length-updates)+' new · '+updates+' changed · '+skipped+' skipped or unchanged. '+(truncated?'The provider returned a limited set. ':'')+(warning?esc(warning)+' ':'')+'Imported items are private.</p>'+(updates?'<p>Check each update to replace the saved details, including local edits. AI access will reset to private.</p>':'')+
 batch.map(({record:e,previous,warning},i)=>'<div class="review"><label><input type="checkbox" '+(previous?'':'checked')+' name="batch" value="'+i+'"> '+(previous?'Update · ':'')+esc(e.title)+'<small>'+info(e)+'</small></label>'+(warning?'<p>'+esc(warning)+'</p>':'')+'<details><summary>Review details</summary>'+(previous?'<p>Previously saved · '+esc(previous.title)+' · '+info(previous)+'</p><p class="details">'+esc(previous.detail)+'</p>':'')+'<p class="details">'+esc(e.detail)+'</p>'+link(e.url,'Original source')+'</details></div>').join('')+(batch.length?'<div class="foot">'+btn('select','Select new','new')+btn('select','Clear selection')+'</div><div class="sticky">'+btn('accept','Import selected','','solid')+'</div>':btn('close','Done')))
}
function download(name,text,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
document.addEventListener('click',async event=>{
 const target=event.target.closest('[data-do]');if(!target)return
 if(target.closest?.('#agent-app'))return
 const {do:action,id}=target.dataset,e=get(id)
 switch(action){
 case 'quick-start':
  $('quick-text')?.scrollIntoView({block:'center'})
  $('quick-text')?.focus({preventScroll:true})
  break
 case 'jumpStudy':
  event.preventDefault()
  if(document.querySelector('.brief-more'))document.querySelector('.brief-more').open=true
  $('study')?.scrollIntoView({block:'center'})
  break
 case 'jumpToday':{
  event.preventDefault()
  const today=$('pulse').querySelector('[data-do="today"]')
  if(today&&date!==day)selectDate(day,today)
  if(document.querySelector('.brief-more'))document.querySelector('.brief-more').open=true
  $('pulse').scrollTop=0
  $('pulse').scrollIntoView?.({block:'start'})
  break
 }
 case 'openPlan':date=id;page=2;saveTabPage();render();openWorkspace();break
 case 'page': page=+id;saveTabPage();render();openWorkspace();break
 case 'undoMode':undoWorkspaceMode();break
 case 'focusMode':setWorkspaceMode(id,'Switched via workspace bar');break
 case 'loadDemo':{
  const added=loadDemoScenario(day)
  toast(added?`Loaded ${plural(added,'demo notice')} with dates relative to today`:'Demo scenario already loaded')
  break
 }
 case 'answer':{const b=brief();$('answer').innerHTML=id==='Conflicts'?conflictsHTML(b)||'<p>No overlaps among upcoming timed commitments.</p>':id==='Free time'?focus(b)||'<p>No 45-minute window today or tomorrow before 20:00.</p>':rows(b.ranked.filter(e=>id==='Next deadlines'?e.category==='Academic'&&e.date>=day:e.category==='Opportunity').sort((a,b)=>id==='Next deadlines'?(a.date+a.start).localeCompare(b.date+b.start):0).slice(0,5),'No matching items.');break}
 case 'course':subject=id;render();break
 case 'tagNotice':edit({tags:[id],courseCode:id});break
 case 'untrack':prefs.courses=prefs.courses.filter(c=>c!==id);subject='';change();break
 case 'day':selectDate(id,target);break
 case 'week':selectDate(shift(date,+id),target);break
 case 'today':selectDate(day,target);break
 case 'filter':filter=id;render();break
 case 'done':e.done=!e.done;change();toast(e.done?'Completed · Reopen in Inbox › Completed':'Reopened');break
 case 'toggle':if(store.plan.includes(id))store.remove(id);else store.save(id,store.version);modal.close();persist();toast(brief().clashes.length?`Plan updated · ${plural(brief().clashes.length,'overlap')} to review`:'Plan updated');break
 case 'resolve':{
  const [aId,bId]=id.split('|')
  const a=get(aId),bItem=get(bId)
  show('Resolve schedule overlap','<p>Choose how to resolve this overlap locally (changes your local plan only):</p>'+row(a)+row(bItem)+'<div class="foot">'+btn('resolveNextFree',`Move "${bItem?.title?.slice(0,24)||'second'}" to next free slot`,bId,'solid')+btn('resolveAsync',`Mark "${bItem?.title?.slice(0,24)||'second'}" async`,bId,'line')+'</div>')
  break
 }
 case 'resolveNextFree':{
  if(!e)break
  const dur=e.start&&e.end?minutes(e.end)-minutes(e.start):60
  const first=e.date>=day?e.date:day,now=new Date()
  const candidates=findStudySlots(visible(),store.plan,first,dur,shift(first,7),7,Math.max(first===day?now.getHours()*60+now.getMinutes():540,first===e.date?minutes(e.end):540))
  const slot=candidates.find(s=>!(s.date===e.date&&s.start===e.start))
  if(!slot){toast('No open slot found in the next 7 days');break}
  e.date=slot.date;e.start=slot.start;e.end=slot.end
  modal.close();change();toast(`Rescheduled to ${relative(slot.date)} ${slot.start}–${slot.end}`)
  break
 }
 case 'resolveAsync':{
  if(!e)break
  const prev=`${e.date} ${e.start}–${e.end}`
  e.start='';e.end=''
  if(!e.tags.includes('Async'))e.tags=[...e.tags.slice(0,7),'Async']
  e.detail=`${e.detail?e.detail+'\n':''}[Marked async from ${prev}]`.slice(0,3000)
  modal.close();change();toast('Marked as async')
  break
 }
 case 'focus':{
  const [d,start,end,key]=id.split('|')
  show('Review study block','<p>'+esc(get(key)?.title||'Focus session')+'</p><p>'+esc(d+' · '+start+'–'+end)+'</p><label>Duration<select id="duration">'+[15,30,45,60,90].map(m=>'<option value="'+m+'" '+(m===45?'selected':'')+'>'+m+' minutes</option>').join('')+'</select></label><div class="foot">'+btn('lock','Accept block',id,'solid')+btn('lockExport','Accept and export',id)+'</div>')
  break
 }
 case 'lock':case 'lockExport':{
  const [d,start,,key]=id.split('|'),due=get(key),end=clock(minutes(start)+Number($('duration').value))
  if(d<iso(new Date())||d===iso(new Date())&&minutes(start)<nextMinute()||end>'20:00'||(due?.date===d&&end>cutoffFor(due))||visible().some(r=>store.plan.includes(r.id)&&!r.done&&r.date===d&&r.start&&r.end&&r.start<end&&start<r.end)){toast('That duration no longer fits. Choose a shorter block.');break}
  const result=store.add({title:('Study · '+(due?.title||'Focus session')).slice(0,180),date:d,start,end,category:'Schedule',source:'Personal planner',detail:'',tags:['Study block']})
  if(!result.ok){toast(result.reason);break}
  store.save(result.entry.id,store.version);modal.close();change()
  if(action==='lockExport')download('CampusRelay.ics',calendarText(visible().filter(r=>store.plan.includes(r.id)&&!r.done)),'text/calendar')
  break
 }
 case 'import':edit();break
 case 'extract':{if(!$('raw').value.trim()){$('error').textContent='Paste a message first.';return}let r=prepareImport(extractNotice($('raw').value))
 r.effort=r.category==='Academic'&&hasDuration($('raw').value)?estimate($('raw').value):''
 r.dueTime||=''
 for(let [k,v] of Object.entries(r))if(k!=='tags'&&(k!=='source'||v)&&$('edit').elements.namedItem(k))$('edit').elements.namedItem(k).value=v;$('error').textContent=r.start&&!r.end?'Only a start time was found. Add an end time or clear both times.':'Review the suggestions and check the source.';break}
 case 'detail':show(e.title,'<p>'+esc(e.source)+(e.room?' · '+esc(e.room):'')+' · '+relative(e.date)+' '+esc(e.start)+' '+esc(e.end)+'</p><p class="details">'+esc(e.detail)+'</p><div class="foot">'+link(e.url,'Original source')+(e.id.startsWith('local-')?btn('edit','Edit',id)+btn('delete','Delete',id,'line danger'):'')+(e.date?btn('toggle',store.plan.includes(id)?'Remove from plan':'Add to plan',id):'')+'</div>');break
 case 'edit':edit(e,true);break
 case 'delete':{
  const count=store.entries.filter(x=>x.studyFor===id&&!x.shared).length
  show('Delete this notice?','<p>Remove '+esc(e.title)+(count?' and '+plural(count,'linked private study block'):'')+' from your inbox and plan?</p>'+btn('confirmDelete','Delete notice',id,'line danger'))
  break
 }
 case 'confirmDelete':{
  const removed=new Set(store.entries.filter(x=>x===e||x.studyFor===id&&!x.shared).map(x=>x.id))
  store.entries=store.entries.filter(x=>!removed.has(x.id))
  store.plan=store.plan.filter(key=>!removed.has(key))
  modal.close();change();break
 }
 case 'reviewReset':
  show('Reset this workspace?','<p>Permanently delete '+plural(store.entries.length,'notice')+', all study blocks, course pins and planner preferences from this browser. Saved AI keys and account connections are separate.</p><p>Back up your workspace in Sources first to preserve your plan and preferences.</p><div class="foot">'+btn('close','Cancel')+btn('resetWorkspace','Delete workspace data',String(store.version),'line danger')+'</div>')
  break
 case 'resetWorkspace':{
  const result=resetWorkspace(Number(id))
  if(!result.ok){show('Reset incomplete','<p role="alert">'+esc(result.reason)+'</p>');break}
  modal.close();toast('Workspace reset');break
 }
 case 'close':batch=[];modal.close();break
 case 'settings':show('Preferences','<p>Choose a daily study window of at least 45 minutes. Times use your device clock.</p><div class="group"><label>Study from<input type="time" id="study-start" value="'+esc(prefs.studyStart)+'"></label><label>Until<input type="time" id="study-end" value="'+esc(prefs.studyEnd)+'"></label></div><p role="alert" id="hours-error"></p><label>Interests, separated by commas<input id="interests" value="'+esc(prefs.interests.join(', '))+'"></label><p>These keywords prioritize opportunities and resources on this device. Only non-sensitive interest tags may pass to the peer Opportunity Board.</p>'+'<div class="foot">'+btn('prefs','Save preferences','','solid')+btn('reviewReset','Reset workspace','','line danger')+'</div>');break
 case 'prefs':{
  const start=$('study-start').value,end=$('study-end').value
  if(!start||!end||minutes(end)-minutes(start)<45){$('hours-error').textContent='Choose at least 45 minutes within one day.';break}
  prefs.studyStart=start;prefs.studyEnd=end
  prefs.interests=$('interests').value.split(',').map(s=>s.trim()).filter(Boolean).slice(0,20);modal.close();change();break}
 case 'select':for(const input of document.querySelectorAll('input[name=batch]'))input.checked=id==='new'&&!batch[+input.value].previous;break
 case 'accept':{
 if(reviewVersion!==store.version){$('inside').querySelector('p').textContent='Workspace changed. Reopen the source to review again.';break}
 const before=structuredClone({entries:store.entries,plan:store.plan,version:store.version})
 let n=0
 for(const input of document.querySelectorAll('input[name=batch]:checked')){
 const {record,previous}=batch[+input.value]
 if(previous){Object.assign(previous,cleanEntry(record,previous.id),{shared:false,added:Date.now()});if(!record.date)store.remove(previous.id);n++}
 else{const result=store.add(record);if(!result.ok){Object.assign(store,before);reviewVersion=-1;break}result.entry.added=Date.now();n++}
 const saved=previous||store.entries.at(-1)
 saved.shared=false
 if(currentBatch){saved.connector=currentBatch.id;saved.syncMode=currentBatch.mode}
 if(saved.date&&saved.category==='Schedule'&&(currentBatch?.calendar||record.source==='Calendar import')&&!store.plan.includes(saved.id))store.save(saved.id,store.version)
 }
 if(reviewVersion===-1){$('inside').querySelector('p').textContent='Nothing imported. Reopen the source and check your selection.';break}
 if(!n){$('inside').querySelector('p').textContent='Select at least one new or changed item.';break}
 store.version++
 if(!persist(()=>{
   Object.assign(store,before)
   for(const row of batch)if(row.previous)row.previous=store.entries.find(e=>e.id===row.previous.id)
 })){
  $('inside').querySelector('p').textContent='Nothing imported. Check storage or changes in another tab before retrying.'
  break
 }
 modal.close();batch=[];page=1;filter='Recent';q='';render();toast(n+' imported');break
 }
 case 'exportWithDeadlines':
 case 'export':{const list=calendarItems(store,action==='exportWithDeadlines');if(!list.length)return toast('Add a dated item first');download('CampusRelay.ics',calendarText(list),'text/calendar');break}
 case 'workspaceBackup':
  try{download('CampusRelay-workspace.json',exportWorkspace(),'application/json')}
  catch{toast('Could not create a full backup. Check records and the 8 MiB limit.')}
  break
 case 'workspaceFile':
  if(store.entries.length)return toast('Use an empty workspace to restore a backup. Existing records are protected.')
  $('workspace-file').click()
  break
 case 'workspaceRestore':{
  const result=applyWorkspace(workspaceReview)
  if(!result.ok){show('Restore incomplete','<p role="alert">'+esc(result.reason)+'</p>');break}
  modal.close();toast('Workspace restored privately.');break
 }
 case 'backup':if(!visible().length)return toast('Your inbox is empty. Add or import a notice first.');download('CampusRelay-notices.json',JSON.stringify(store.entries.filter(e=>e.id.startsWith('local-')),null,2),'application/json');break
 case 'search':if(space){space.command();break}page=1;filter='All';q='';render();openWorkspace();$('query').focus?.({preventScroll:true});break
 case 'category':edit({category:id});break
 case 'schedule':edit({category:'Schedule',date:id,source:'Personal planner',planned:true});break
 case 'file':$('file').click();break
 case 'fetchIcsUrl':{
  const urlVal=safeUrl($('icsUrl')?.value?.trim())
  if(!urlVal.startsWith('https://')){toast('Enter a valid HTTPS .ics URL');break}
  try{
   const resp=await fetch(urlVal,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000)})
   if(!resp.ok)throw Error('HTTP '+resp.status)
   const text=await readCalendarResponse(resp)
   const parsed=parseCalendar(text)
   review(parsed.out.map(item=>({...item,url:item.url||'',source:`ICS feed · ${new URL(urlVal).hostname}`})),parsed.skipped,false,false,undefined,parsed.cancellations)
   currentBatch={id:'Calendar',mode:'Calendar feed',calendar:true}
  }catch(err){toast('Could not fetch .ics URL (check CORS/network): '+err.message)}
  break
 }
 case 'fetchGitHubRepo':{
  const repo=$('ghRepo')?.value?.trim()
  try{
   const feed=await browserFeed('GitHub',repo,'')
   review(feed.out,feed.skipped,feed.truncated,true,feed.warning)
   currentBatch={id:'GitHub',mode:'Live API'}
  }catch(err){toast('GitHub sync failed: '+err.message)}
  break
 }
 case 'connectMcp':{
  const mcpUrlVal=safeUrl($('mcpUrl')?.value?.trim())
  if(!mcpUrlVal.startsWith('https://')||new URL(mcpUrlVal).search||new URL(mcpUrlVal).hash){toast('Enter a valid https:// MCP server URL');break}
  const origin=mcpUrlVal
  show('Approve third-party MCP discovery?',`<p>Per Open Agentic Web Spec §3.1, confirm before contacting external MCP origin:</p><p><code>${esc(origin)}</code></p><p>Purpose: discover available tools via JSON-RPC <code>tools/list</code> (no personal data or BYOK keys are sent).</p><div class="foot">${btn('confirmMcp','Allow discovery',mcpUrlVal,'solid')}${btn('close','Decline')}</div>`)
  break
 }
 case 'confirmMcp':{
  modal.close()
  try{
   const client=new McpClient({url:id,trace:globalThis.__nsweb?.engine?.trace})
   mcpServerTools=await client.listTools()
   toast(`Discovered ${plural(mcpServerTools.length,'MCP tool')} from ${new URL(id).host}`)
   render()
  }catch(err){toast('MCP discovery failed (check CORS): '+err.message)}
  break
 }
 case 'native':openSource(id);break
 case 'nativeRead':case 'nativeFetch':await nativeReview(id,action==='nativeFetch');break
 case 'refresh':checkSources();break
 case 'setup':setup(id);break
 case 'disconnect':show('Disconnect '+providerNames[id]+'?','<p>This stops reads for this source in this browser session. Imported records stay in your inbox. To revoke account access, use your provider’s settings.</p>'+btn('removeAuth','Disconnect',id,'line danger')+btn('close','Cancel'));break
 case 'removeAuth':
 case 'sync':{
 if(syncing||!providerState.some(p=>p.id===id&&p.configured)||!providers.some(x=>x[0]===id))break
 const grant=providerState.find(p=>p.id===id)?.grant
 const disconnect=action==='removeAuth'
 if(disconnect)modal.close()
 const status=$('syncStatus')
 const headers={'X-CampusRelay':'review','X-CampusRelay-Timezone':Intl.DateTimeFormat().resolvedOptions().timeZone}
 if(grant)headers['X-CampusRelay-Grant']=grant
 if(!disconnect&&id==='Slack'){
 const channel=$('slackChannel')?.value?.trim()
 if(channel&&!/^[A-Z0-9]{5,32}$/i.test(channel))return toast('Enter a Slack channel ID, without a channel name or URL.')
 if(channel)headers['X-CampusRelay-Channel']=channel.toUpperCase()
 }
 syncing=id;target.disabled=true
 status.textContent=(disconnect?'Disconnecting ':'Fetching ')+providerNames[id]+'…'
 target.textContent=disconnect?'Disconnecting…':'Fetching…'
 try{
 const res=await fetch(sourcePath('sync/'+(disconnect?'disconnect/':'')+id),{method:disconnect?'POST':'GET',headers,signal:AbortSignal.timeout(45000)})
 const result=await res.json()
 if(!res.ok){
  const message=result.error||'Check access and try again.'
  if((res.status===401||res.status===409)&&page===6&&status===$('syncStatus')){
   await checkSources()
   const details=$('providerGrid')?.querySelector('a[href="/auth/'+id+'"]')?.closest('details')
   if(details)details.open=true
  }
  status.textContent=message
  toast(message)
  break
 }
 if(disconnect){syncing='';if(page===6)checkSources();toast('Disconnected');break}
 if(!Array.isArray(result.out))throw Error()
 if(!localService()){
  const check=await fetch(sourcePath('sync/status'),{headers,cache:'no-store',signal:AbortSignal.timeout(4500)})
  if(!check.ok||!grant||!(await check.json()).providers.some(p=>p.id===id&&p.grant===grant)){
   if(page===6)await checkSources()
   toast('Account changed. Fetch again to review current records.')
   break
  }
 }
 if(page!==6||modal.open||status!==$('syncStatus')){toast('Fetch ended. Return to Sources to fetch again.');break}
 status.textContent='Fetched for review'
 review(result.out,result.skipped,result.truncated,true,result.warning,result.cancellations)
 currentBatch={id,mode:localService()?'Local bridge':'Connected account',calendar:id.endsWith('Calendar')}
 }catch{status.textContent='Request failed. Check your connection and permissions, then try again.';toast(status.textContent)}
 finally{syncing='';target.disabled=false;target.textContent=disconnect?'Disconnect':'Fetch'}
 break
 }
 }
})
document.addEventListener('campusremote',()=>{
 // An open review refers to the previous revision. Preserve entered text for copying.
 if(modal.open){
  const warning=document.createElement('p')
  warning.role='alert'
  warning.textContent='Updated in another tab. Copy any draft text, then close and review the latest version.'
  $('inside').prepend(warning)
  for(const b of $('inside').querySelectorAll('button'))b.disabled=true
 }else toast('Updated from another tab')
})
let displayedDay=day
document.addEventListener('campuschange',()=>{
 if(date===displayedDay)date=day
 displayedDay=day
 render()
})
function openWorkspace(){
 if(space)space.enter(page)
}
function prepareFlight(svg){
 const path=svg.querySelector('.route'),plane=svg.querySelector('.pilot')
 const length=path.getTotalLength()
 const frames=Array.from({length:161},(_,i)=>{
  const t=i/160,d=length*t,p=path.getPointAtLength(d),q=path.getPointAtLength(d+1)
  const angle=i===160?-12:Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI+24
  return `translate(${p.x+25}px,${p.y-19}px) rotate(${angle}deg) scale(${Math.min(1,.55+Math.abs(t-.48)*2)})`
 })
 return progress=>plane.style.transform=frames[Math.round(progress*160)]
}
function setupTour(){
 const intro=$('intro')
 if(!intro?.querySelector)return
 const find=selector=>intro.querySelector(selector)
 find('.airmail').innerHTML=flightPrint()
 find('.studyPrint').innerHTML=orbitPrint()
 for(const el of intro.querySelectorAll('[data-print-icon]'))el.innerHTML=icon(+el.dataset.printIcon)
 for(const linkEl of document.querySelectorAll('a[href="#workspace"]')){
  linkEl.addEventListener('click',event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
   event.preventDefault()
   openWorkspace()
  })
 }
 const story=find('.story'),stage=find('.stage')
 if(!story?.getBoundingClientRect)return
 const chapters=[...story.querySelectorAll('.chapter')], links=[...intro.querySelectorAll('.introBar nav a')]
 const stops=chapters.map((chapter,i)=>{
  const marker=document.createElement('div')
  marker.className='storyStop'
  marker.style.top=`${[.15,.445,.91][i]*220}svh`
  story.prepend(marker)
  return marker
 })
 const narratives=chapters.map(section=>section.querySelector('.narrative'))
 const cards=[...story.querySelectorAll('.postcard')],message=find('.message'),ticket=find('.timeSlip')
 const grid=find('.printDay'),seminar=find('.period + .period strong'),warning=find('.warning'),resolved=find('.resolved')
 const originalPeriod=seminar.parentElement
 const orbit=find('.studyPrint'),paper=find('.mailArt'),night=find('.night')
 const skyline=find('.skyline'),birds=find('.swifts'),sun=find('.sun'),airmail=find('.airmail')
 const fly=prepareFlight(find('.airmail svg'))
 const compact=window.matchMedia('(max-width:767px), (max-height:540px)')
 const clamp=n=>Math.max(0,Math.min(1,n))
 function ramp(n,a,b){const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}
 let pinned=false,frame=0,tiltX=0,tiltY=0,lastAct=-1
 function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
 function configure(){
  pinned=!compact.matches&&!motionPreference.matches
  intro.classList.toggle('pinned',pinned)
  chapters.forEach((section,i)=>{
   const name=links[i].hash.slice(1)
   const anchor=pinned?stops[i]:section
   const other=pinned?section:stops[i]
   other.removeAttribute('id');anchor.id=name
   narratives[i].inert=false
  })
  const seminarHost=pinned?paper:originalPeriod
  const ticketHost=pinned?cards[0]:find('.studyArt')
  seminarHost.append(seminar)
  ticketHost.append(ticket)
  for(const el of [...cards,...narratives,message,ticket,grid,seminar,warning,resolved,orbit,night,paper,skyline,sun,birds,airmail])el.removeAttribute('style')
  lastAct=-1
  draw()
 }
 function draw(){
  frame=0
  if(!intro.isConnected)return
  const rect=story.getBoundingClientRect(),vh=window.innerHeight
  if(rect.bottom<=0&&lastAct===-1)return
  const y=window.scrollY,hero=clamp(y/Math.max(1,rect.top+y))
  const p=clamp(-rect.top/Math.max(1,rect.height-stage.offsetHeight))
  let act=-1,fraction=0
  if(pinned){
   if(rect.top<vh*.48&&rect.bottom>0){
    act=p<.30?0:p<.72?1:2
    fraction=clamp((p-[0,.30,.72][act])/[.30,.42,.28][act])
   }
  }else{
   chapters.forEach((section,i)=>{
    const box=section.getBoundingClientRect()
    if(box.top<=vh*.5&&box.bottom>vh*.5){act=i;fraction=clamp((vh*.5-box.top)/box.height)}
   })
  }
  if(lastAct!==act){
   links.forEach((linkEl,i)=>i===act?linkEl.setAttribute('aria-current','location'):linkEl.removeAttribute('aria-current'))
   lastAct=act
  }
  if(act>=0)links[act].style.setProperty('--read',.12+.88*fraction)
  intro.classList.toggle('darkNav',act===2)
  if(motionPreference.matches){fly(1);return}
  if(rect.top>=-vh){
   fly(ramp(hero,0,.54))
   skyline.style.transform=`translateY(${hero*10}%)`
   sun.style.transform=`translateY(${7-hero*14}%)`
   birds.style.transform=`translate(${hero*4}%,${-hero*6}%)`
   airmail.style.transform=`translate(${hero*7}vw,${hero*29}vh)`
   airmail.style.opacity=1-ramp(hero,.58,.85)
  }
  if(!pinned){
   const bounds=grid.getBoundingClientRect()
   const move=ramp((vh-bounds.top)/vh,.51,.8)
   seminar.style.transform=`translateY(${move*54}%)`
   warning.style.opacity=1-move
   resolved.style.opacity=move
   return
  }
  const gather=ramp(-rect.top/vh,-.68,.13), plan=ramp(p,.20,.40), resolve=ramp(p,.48,.61), study=ramp(p,.645,.81)
  const visibility=[1-ramp(p,.22,.30),ramp(p,.30,.38)*(1-ramp(p,.64,.72)),ramp(p,.72,.80)]
  narratives.forEach((text,i)=>{
   if(text.inert!==(visibility[i]<.3))text.inert=visibility[i]<.3
   text.style.opacity=visibility[i]
   text.style.transform=`translateY(${(1-visibility[i])*(i===0||i===1&&p>.5?-35:35)}px)`
  })
  night.style.opacity=ramp(p,.66,.78)
  orbit.style.opacity=study
  orbit.style.transform=`rotate(${(p-.8)*370}deg) scale(${.52+.48*study})`
  grid.style.opacity=seminar.style.opacity=plan*(1-study)
  grid.style.transform=`translateY(${(1-plan)*16}%) scale(${.88+.12*plan-.12*study})`
  seminar.style.transform=`translateY(${resolve*54}%) rotate(${(1-resolve)*4}deg)`
  warning.style.opacity=1-resolve;resolved.style.opacity=resolve
  grid.classList.toggle('conflict',p>.38&&p<.54)
  const loose=1-gather
  cards[1].style.transform=`translate(${6+loose*31-plan*23}%,${-71-loose*72+plan*46}%) rotate(${5+loose*24-plan*5}deg) scale(${1-plan*.38})`
  cards[2].style.transform=`translate(${-3-loose*31+plan*21}%,${70+loose*55-plan*46}%) rotate(${3-loose*26-plan*3}deg) scale(${1-plan*.38})`
  cards[1].style.opacity=cards[2].style.opacity=1-ramp(plan,.1,.78)
  const event=plan*(1-study)
  cards[0].style.transform=`perspective(1000px) translate(${event*11-study*16-loose*25}%,${loose*22-event*40+study*30}%) rotate(${loose*15-3*(1-plan)-study*5}deg) rotateX(${tiltX*study}deg) rotateY(${tiltY*study}deg) scale(${1-event*.22})`
  message.style.opacity=1-ramp(study,0,.45)
  ticket.style.opacity=ramp(study,.45,1)
 }
 story.addEventListener('pointermove',event=>{
  if(!pinned||lastAct!==2||event.pointerType!=='mouse')return
  tiltX=8*(.5-event.clientY/innerHeight);tiltY=12*(event.clientX/innerWidth-.65);schedule()
 })
 story.addEventListener('pointerleave',()=>{tiltX=tiltY=0;schedule()})
 window.addEventListener('scroll',schedule,{passive:true})
 window.addEventListener('resize',schedule)
 compact.addEventListener('change',configure)
 motionPreference.addEventListener('change',configure)
 configure()
}
setupTour()
if(typeof location!=='undefined'&&location.search){
 const params=new URLSearchParams(location.search)
 if(params.has('code'))page=6
 const name=params.get('connected')||params.get('authError')
 if(providers.some(p=>p[0]===name)){
 page=6
 toast(params.has('authError')?'Sign-in failed. Check authorization and try again.':'Sign-in returned. Check source status before fetching.')
 history.replaceState(null,'',location.pathname+location.hash)
 }
}
if(document.createElement && window.location){
 space=mountSpace({
  navigate(i,d){page=i;if(d)date=d;saveTabPage();render();openWorkspace()},
  current:()=>page,brief,review,edit,toast,change,esc,
  filter(text){filter='All';q=text;page=1;render();openWorkspace()},
  refresh:render
 })
 space.route(page)
}else render()

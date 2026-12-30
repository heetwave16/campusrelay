import {issueMatches,duration,taskKind,readNotice,prepareNotice,stageNotice,acceptNotice,freeGap} from './notice.js'
import {planNotice,noticeTimeout,noticeBreaker,modelRequest,academicPayload,failureReason} from './judgment.js'
import {planWeek,approveWeek,devpostLink} from './adaptive.js'
import {day,store,prefs,persist} from './board.js'
import {iso,shift,minutes,clock,extractNotice,prepareImport,findStudySlots,parseCalendar,parseEml,nextMinute} from './core.js'
import {readExport} from './intake.js'

const views=['brief','inbox','plan','opportunities','resources','agents','sources','courses']
const samples=[
 ['Lab change','CS 301 • Systems lab moved to tomorrow 11:15–12:15 in Lab 402. Bring your laptop.'],
 ['Deadline','Physics project due in 4 days at 4 pm, 3 hours'],
 ['Club sprint','Python club hackathon tomorrow 16:00–17:00. Pair up with a first-time contributor.']
]
export const isStudy=e=>e.tags?.includes('Study block')&&e.source==='Personal planner'
const $=id=>document.getElementById(id)
const engine=()=>window.__nsweb?.engine
const future=(d,t)=>d>iso(new Date())||d===iso(new Date())&&minutes(t)>=nextMinute()
const intersects=(a,b)=>a.date===b.date&&a.start&&b.start&&a.end>b.start&&a.start<b.end
const busy=()=>store.entries.filter(e=>store.plan.includes(e.id)&&!e.done)
const gaps=(d=day,len=45,from=540)=>findStudySlots(store.entries,store.plan,d,len,shift(d,7),7,from)
export async function parseDrop(text,name=''){
 if(text.length>2000000)throw Error('Choose a file under 2 MB.')
 if(/BEGIN:VEVENT|BEGIN:VCALENDAR/.test(text))return parseCalendar(text)
 if(/\.eml$/i.test(name)||/^Subject:/im.test(text))return parseEml(text)
 if(/\.json$/i.test(name)||/^\s*(?:\{\s*"|\[\s*\{)/.test(text))return readExport('Slack',text,name)
 const e=prepareImport(extractNotice(text))
 e.source||='Pasted notice'
 return {out:e.title?[e]:[],skipped:0}
}

export function mountSpace(ui){
 const {esc,navigate,toast}=ui
 const intro=$('intro'),workspace=$('workspace'),assistant=$('assistant'),screen=$('screen')
 let active=false,pending=null,issues=[],draft='',generation=0,items=[],dayShown,drawer=false
 const timers=new Map()
 const add=(el,html)=>el.insertAdjacentHTML('beforeend',html)
 const action=(id,title,cls='line')=>'<button type="button" class="'+cls+'" data-relay="'+esc(id)+'">'+esc(title)+'</button>'
 const leads=()=>screen.querySelector('.lead')||screen.firstElementChild
 const put=html=>leads()?.insertAdjacentHTML('afterend',html)
 function enter(i){
  active=true
  intro.remove()
  document.documentElement.classList.remove('opening-workspace')
  workspace.hidden=false
  if(location.hash!=='#workspace/'+views[i])history.pushState(null,'','#workspace/'+views[i])
  window.scrollTo({top:0,behavior:'instant'})
  workspace.focus({preventScroll:true})
 }
 function route(fallback=0){
  const hash=location.hash
  if(hash.startsWith('#workspace')||!hash&&(fallback===6||location.search.includes('dev=1'))){
   const i=views.indexOf(hash.split('/')[1])
   navigate(i<0?0+fallback:i)
  }else{
   active=false
   closeDrawer()
   if(!intro.isConnected)workspace.before(intro)
   workspace.hidden=true
   ui.refresh()
   window.dispatchEvent(new Event('resize'))
   document.documentElement.classList.remove('opening-workspace')
   if(hash==='#overview')window.scrollTo(0,0)
  }
 }
 window.addEventListener('hashchange',()=>route())
 function closeDrawer(){
  drawer=false
  assistant.classList.remove('relay-drawer')
  assistant.hidden=ui.current()!==5
  document.body.classList.remove('with-pilot')
 }
 function pilot(){
  if(!active)navigate(0)
  if(ui.current()===5){assistant.scrollIntoView();return}
  drawer=true
  assistant.hidden=false
  assistant.classList.add('relay-drawer')
  document.body.classList.add('with-pilot')
  assistant.scrollTop=0
 }
 $('copilot').onclick=()=>drawer?closeDrawer():pilot()
 $('close-copilot').onclick=closeDrawer
 function pulse(el){
  if(!el)return
  el.classList.remove('relay-pulse')
  requestAnimationFrame(()=>el.classList.add('relay-pulse'))
 }
 function log(label,detail){
  const list=$('telemetry').querySelector('ol')
  const row=document.createElement('li')
  row.textContent=label+' · '+detail
  list.prepend(row)
  if(list.children.length>10)list.lastChild.remove()
  $('telemetry').querySelector('summary').textContent='Activity   /   '+row.textContent
 }
 // Keep record identifiers on this origin and out of the exported trace.
 window.__campusUi.spotlight=(name,id)=>{
  if(!active||pending||!name)return
  const i=/plan|schedule|study|conflict/.test(name)?2:/course/.test(name)?7:/connector|feed/.test(name)?6:/board|opportun/.test(name)?3:/notice|search_campus|deadline/.test(name)?1:0
  if(drawer&&ui.current()!==i)navigate(i)
  const record=id&&Array.from(screen.querySelectorAll('[data-record]')).find(el=>el.dataset.record===id)
  if(record){pulse(record);record.scrollIntoView({block:'nearest'})}
 }
 function wire(){
  const names={campus_coordinator:'Coordinator',schedule_agent:'Timetable specialist',opportunity_agent:'Opportunity specialist',academic_agent:'Academic specialist'}
  engine().trace.addEventListener('event',({detail:e})=>{
   const kind=e.kind
   if(kind==='consent'||kind==='sly_data_filter')log('Permission',e.decision||'Context filtered')
   if(kind==='consent'&&e.peerOrigin&&e.purpose)log('Board',e.decision==='allowed'?e.peerOrigin+' · '+e.purpose+' · No calendar sent':'Declined · Nothing sent')
   if(!['workspace_action','agent','remote_fetch','model_call','tool','tool_call','remote_call'].includes(kind)||e.phase==='update')return
   const label=e.action||e.tool||names[e.agent]||e.agent||(kind.startsWith('remote')?'Opportunity Board peer':'Model')
   log(label,e.phase==='start'?'running':(e.status||'complete')+' · '+Math.round(e.durationMs||0)+' ms')
   if(kind==='workspace_action'){
    const pick=/plan|schedule|study|conflict/.test(label)?'.day-map':/course/.test(label)?'#courseAdd':/connector/.test(label)?'#providerGrid':'[data-record]'
    pulse(screen.querySelector(pick)||leads())
   }
  })
 }
 if(engine())wire()
 else document.addEventListener('relay-ready',()=>{wire();updateWeek(true)},{once:true})

 const cmd=document.createElement('dialog')
 cmd.className='relay-command'
 cmd.setAttribute('aria-label','Search or ask')
 cmd.innerHTML='<input type="search" id="intent" placeholder="Search notices or ask CampusRelay…" autocomplete="off" aria-label="Command"><div class="foot">'+action('ask','✦ Ask agents ↵','solid')+action('filter','Filter inbox')+action('dismiss','Close')+'</div><div id="matches"></div>'
 document.body.append(cmd)
 function command(){
  if(!active)navigate(0)
  cmd.showModal()
  $('intent').value=''
  $('intent').focus()
  suggest()
 }
 function suggest(){
  const q=$('intent').value.trim().toLowerCase()
  $('matches').innerHTML=q?store.entries.filter(e=>e.title.toLowerCase().includes(q)).slice(0,5).map(e=>action('notice:'+e.id,e.title)).join(''):
   ['Plan my week','Clear my next clash','Find a 45m Python sprint tomorrow','Show upcoming deadlines'].map(s=>action('idea:'+s,s)).join('')
 }
 $('intent').oninput=suggest
 $('intent').onkeydown=e=>{if(e.key==='Enter')cmd.querySelector('[data-relay=ask]').click()}
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]'))closeDrawer()
  if(!(e.metaKey||e.ctrlKey)||document.querySelector('dialog[open]'))return
  if(e.key.toLowerCase()==='k'){e.preventDefault();command()}
  if(e.key.toLowerCase()==='j'){e.preventDefault();$('copilot').click()}
 })
 async function ask(text){
  const clash=/clash|overlap|conflict/i.test(text)
  const study=/sprint|study|block|focus/i.test(text)
  const started=performance.now()
  const target=/github|issues|opportunit/i.test(text)?3:clash||study?2:/course/i.test(text)?7:/resource/i.test(text)?4:/import|source/i.test(text)?6:0
  navigate(target)
  pilot()
  if(!engine()?.byokKey&&/plan (my|the) week|replan|reschedule my study/i.test(text)){
   closeDrawer()
   if(!week.length){toast('Add an academic deadline within seven days.');return $('quick-text')?.focus()}
   $('adaptive-week')?.scrollIntoView({block:'center'})
   pulse($('adaptive-week'))
   return
  }
  if(engine()?.byokKey){
   if(!await engine().askFromWorkspace(text))toast('Finish the current turn before starting another.')
   return
  }
  log('Local coordinator','Routed in '+Math.ceil(performance.now()-started)+' ms')
  if(clash){
   const pair=ui.brief().clashes.find(p=>!/(mon|tues|wednes|thurs|fri|satur|sun)day/i.test(text)||text.toLowerCase().includes(new Date(p.date+'T12:00').toLocaleDateString('en-US',{weekday:'long'}).toLowerCase()))
   if(pair)return resolveClash(pair.second)
   return toast('No matching overlap in your plan.')
  }
  if(study)return sprint(/python/i.test(text)?'Python sprint':'Study session',gaps(/tomorrow/i.test(text)?shift(day,1):day)[0])
  if(target===3)return scout()
  if(/deadline/i.test(text)){pulse(screen.querySelector('[data-record]'));toast('Local deadlines are in your daily brief.');return}
  $('ai-pill').click()
 }

 function card(){
  const p=pending.item
  return '<article class="ghost-card"><small>PROPOSED · '+esc(p.date)+(p.shared?' · Shared with AI':' · Private')+'</small><strong>'+esc(p.title)+'</strong><p>'+esc(p.previousSlot?p.previousSlot.date+' '+p.previousSlot.start+' → ':'')+esc(p.start?p.start+' – '+p.end:'Asynchronous')+'</p>'+(p.sprintUntil?'<p>Keep the opportunity link and suggest replacement times through '+esc(p.sprintUntil)+'.</p>':'')+'<div class="foot">'+action('yes','Approve & Apply ✓','solid')+action('no','Decline ✕')+'</div></article>'
 }
 function decide(ok){
  if(!pending)return
  const task=pending
  pending=null
  document.querySelectorAll('.ghost-card').forEach(el=>el.remove())
  const allowed=ok&&task.version===store.version&&task.item.date>=iso(new Date())&&(!task.item.start||future(task.item.date,task.item.start)&&!busy().some(e=>e.id!==task.item.id&&intersects(task.item,e)))
  if(ok&&!allowed)toast('The plan changed. Choose a new time.')
  const status=allowed?'approved':'declined'
  log(task.action,status)
  engine()?.trace.note('consent',{action:task.action,decision:status})
  task.finish(allowed)
 }
 function propose(item,name='schedule_study_block'){
  if(pending){toast('Review the pending change first.');return Promise.resolve(false)}
  return new Promise(finish=>{
   pending={item,action:name,version:store.version,finish}
   navigate(2,item.date)
   $('trace-proposal').innerHTML=card()
   screen.querySelector('.ghost-card')?.scrollIntoView({block:'center'})
   log(name,'awaiting approval')
  })
 }
 window.__campusUi.propose=(item,name)=>{
  const fromChat=ui.current()===5
  const outcome=propose({shared:true,...item},name||(item.previousSlot?'resolve_schedule_conflict':'schedule_study_block'))
  if(fromChat)pilot()
  return outcome
 }
 document.addEventListener('relay-cancel',()=>decide(false))
 window.addEventListener('hashchange',()=>{if(!active)decide(false)})
 function commit(action,apply){
  const version=store.version
  return serializePlan(()=>{
   if(version!==store.version)return toast('Your plan changed. Review the new time.')
   const before=snapshot(),previousUndo=undo
   let ok=apply()
   if(ok){store.version++;remember(before);ok=savePlan(before,version,previousUndo)}
   engine()?.trace.note('action_receipt',{action,effect:'write',status:ok?'succeeded':'failed',confirmedByUser:true})
   toast(ok?'Plan updated':'Could not update the plan.')
  })
 }
 async function resolveClash(id){
  const e=busy().find(r=>r.id===id)
  if(!e)return
  const slot=gaps(e.date,minutes(e.end)-minutes(e.start),minutes(e.end))[0]
  if(!slot)return toast('No matching gap this week.')
  if(await propose({...e,...slot,previousSlot:{date:e.date,start:e.start}},'resolve_schedule_conflict'))
   commit('resolve_schedule_conflict',()=>{Object.assign(e,slot);return true})
 }
 async function sprint(title,slot,url='',until=''){
  if(url&&JSON.stringify(slot)!==JSON.stringify(freeGap(store,prefs))){showIssues();return toast('Gap changed. Review the new time.')}
  if(!slot||!future(slot.date,slot.start))return toast('No available slot. Check your plan for a new gap.')
  const entry={...slot,title:('Study · '+title).slice(0,180),category:'Schedule',source:'Personal planner',detail:'',tags:['Study block']}
  if(url){
   if(until&&(!devpostLink(url)||slot.date>until))return toast('That review window has closed. Search again.')
   if(busy().some(e=>e.url===url&&e.sprintUntil))return toast('This opportunity already has a session in My plan.')
   Object.assign(entry,{url,sprintUntil:until||shift(day,6),detail:until?'Check the organizer’s rules, eligibility and deadline before entering.':'Open the issue on GitHub to check its current status.'})
  }
  if(await propose(entry,'lock_study_block'))commit('lock_study_block',()=>{
   const r=store.add(entry)
   if(r.ok&&url)Object.assign(r.entry,{sprintUntil:entry.sprintUntil,shared:false})
   return r.ok&&store.save(r.entry.id,store.version).ok
  })
 }
 function tick(){
  const n=new Date(),now=n.getHours()*60+n.getMinutes()
  const line=$('minute-line')
  if(line)line.style.left=(now/14.4)+'%'
  for(const el of screen.querySelectorAll('[data-timer]')){
   const id=el.dataset.timer,t=timers.get(id)
   const left=t?.until?Math.max(0,Math.ceil((t.until-Date.now())/1000)):t?.left??2700
   el.textContent=clock(left)
   if(!left&&t?.until){timers.set(id,{left:0});log('Focus','Time is up');drawDay(dayShown)}
  }
 }
 setInterval(tick,1000)
 function drawDay(date){
  dayShown=date
  const strip=screen.querySelector('.days')
  if(!strip)return
  screen.querySelector('.day-map')?.remove()
  const entries=busy().filter(e=>e.date===date&&e.start&&e.end).sort((a,b)=>a.start.localeCompare(b.start))
  for(const row of screen.querySelectorAll('.compactRow,.timeline[data-record]')){
   row.hidden=entries.some(e=>e.id===(row.dataset.record||row.dataset.id))
  }
  const zones=ui.brief().clashes.filter(c=>c.date===date)
  const rail=(start,end)=>'left:'+minutes(start)/14.4+'%;width:'+(minutes(end)-minutes(start))/14.4+'%'
  const bars=entries.map((e,i)=>'<i style="'+rail(e.start,e.end)+';top:'+(i*9+4)+'px"></i>').join('')
  const blocks=entries.map(e=>{
   const t=timers.get(e.id)
   return '<section data-record="'+esc(e.id)+'"><time>'+esc(e.start+' – '+e.end)+'</time><button class="event-title" data-do="detail" data-id="'+esc(e.id)+'">'+esc(e.title)+'</button>'+(!e.shared?'<small>🔒 Private</small>':'')+
    (isStudy(e)?'<div class="foot"><strong data-timer="'+esc(e.id)+'"></strong>'+action('timer:'+e.id,t?.until?'Pause':t?.left?'Resume':t?'Restart':'Start')+action('complete:'+e.id,'Complete')+'</div>':'')+'</section>'
  }).join('')
  strip.insertAdjacentHTML('afterend','<div class="day-map"><div class="hours">'+[0,4,8,12,16,20,24].map(h=>'<span>'+h+'</span>').join('')+'</div><div class="tracks" style="height:'+Math.max(26,entries.length*9+8)+'px">'+bars+zones.map(c=>'<em style="'+rail(c.overlapStart,c.overlapEnd)+'"></em>').join('')+(date===iso(new Date())?'<u id="minute-line"></u>':'')+'</div>'+zones.map(c=>'<div class="clash-zone">'+esc(c.overlapStart+' – '+c.overlapEnd)+' '+action('resolve:'+c.second,'✦ Auto-Resolve Clash')+'</div>').join('')+(pending?.item.date===date?card():'')+blocks+'</div>')
  tick()
 }
 let proposal,records=[],undo,controller,trail=[],mode='',expanded=false
 const timings=new Map(),breakers=new Map(),edited=new Map()
 let manualText=null
 const draftKey='campusrelay-notice-draft'
 let recovery='',recoveryFailed=false
 try{
  const text=sessionStorage.getItem(draftKey)
  if(text&&text.length<=6000)draft=recovery=text
 }catch{}
 function forgetDraft(){
  if(!recovery)return
  recovery=''
  recoveryFailed=false
  try{sessionStorage.removeItem(draftKey)}catch{toast('Could not remove the temporary draft. Close this tab to clear it.')}
 }
 function savePlan(before,version,previousUndo,restoreText){
  return persist(()=>{
   store.entries=before.entries
   store.plan=before.plan
   store.version=version
   Object.assign(prefs,before.prefs)
   undo=previousUndo
   restoreText?.()
  })
 }
 // A second tab can hold the write lock. Keep the page open until the
 // operation finishes, and never replay an approval after a lock timeout.
 async function serializePlan(fn,button){
  if(!navigator.locks)return fn()
  const warn=event=>{event.preventDefault();event.returnValue=true}
  const label=button?.textContent
  if(button){button.disabled=true;button.textContent='Saving…'}
  window.addEventListener('beforeunload',warn)
  toast('Saving privately…')
  let acquired=false
  try{
   await navigator.locks.request('campusrelay-plan',{signal:AbortSignal.timeout(5000)},()=>{
    acquired=true
    return fn()
   })
  }catch(error){
   if(acquired)throw error
   toast('Could not save. Check the other tab and try again.')
  }finally{
   window.removeEventListener('beforeunload',warn)
   if(button?.isConnected){button.disabled=false;button.textContent=label}
  }
 }
 const snapshot=()=>({entries:structuredClone(store.entries),plan:[...store.plan],prefs:structuredClone(prefs)})
 function remember(before){
  undo={before,version:store.version,settings:JSON.stringify(prefs)}
 }
 function undoLast(){
  if(!undo||undo.version!==store.version||undo.settings!==JSON.stringify(prefs))return toast('The plan changed. Undo expired.')
  const before=snapshot(),version=store.version,previousUndo=undo
  const {entries,plan,prefs:old}=undo.before
  store.entries=entries
  store.plan=plan
  Object.assign(prefs,old)
  undo=null
  store.version++
  toast(savePlan(before,version,previousUndo)?'Restored the previous plan':'Could not save undo. Plan unchanged.')
 }
 function drawProposal(){
  const out=$('notice-result')
  if(!out)return
  proposal=stageNotice(store,prefs,records)
  if(proposal.error){
   out.setAttribute('role','status')
   out.textContent=proposal.error
   if(recovery)out.insertAdjacentHTML('beforeend',action('discard-notice','Discard'))
   return
  }
  const changes=proposal.rows.filter(r=>r.state!=='saved')
  const blocked=changes.filter(r=>r.state==='blocked')
  const kept=proposal.rows.length-changes.length
  const summary=changes.length+' session'+(changes.length===1?'':'s')+' to review'+(kept?' · '+kept+' unchanged':'')
  out.innerHTML='<small>'+esc(trail.join(' → '))+' → Checked calendar locally</small><strong>'+summary+'</strong>'+
   records.filter(r=>r.update).map(r=>'<p>'+esc(r.title)+' · Deadline '+esc(r.previous)+' → '+esc(r.date+' '+(r.dueTime||''))+'</p>').join('')+
   changes.map(r=>'<div class="proposal-row"><b>'+esc(r.step||r.title+(r.count>1?' · '+(r.index+1)+'/'+r.count:''))+'</b> '+
   (r.previous?'<s>'+esc(when(r.previous.date,r.previous.start))+'</s> → ':'')+
   (r.start?'<span>'+esc(when(r.date,r.start)+'–'+r.end)+'</span>':'No slot')+
   (r.previous||!r.start?'<small>'+esc(r.reason)+'</small>':'')+'</div>').join('')+
   (blocked.length?'<p role="alert">'+(blocked.length*45)+' minutes of study time still needed. Extend your study hours or ask for a later deadline. Reduce work only if the estimate is too high. Nothing saved.</p>'+action('prefs','Edit study hours')+action('discard-notice','Discard'):
    '<div class="foot">'+action('accept-notice','Approve & save privately','solid')+action('discard-notice','Discard')+'</div>')
 }
 function drawRecords(){
  const out=$('quick-preview')
  if(!records.length){out.textContent=mode+' · No deadline or timed event found. Include a task and date, or use manual review.';return}
  out.innerHTML='<small>'+esc(mode)+'</small>'+records.map((e,i)=>{
   const conflict=busy().find(x=>intersects(x,e))
   const field=(key,type,label)=>'<label>'+label+'<input data-i="'+i+'" type="'+type+'" data-field="'+key+'" value="'+esc(e[key])+'"></label>'
   return '<div class="notice-item"><b>'+esc(e.title)+'</b>'+
    (e.candidates?'<label>Matching task <select data-i="'+i+'" data-field="match"><option value="">Choose an action</option>'+e.candidates.map(t=>'<option value="'+esc(t.id)+'">Update '+esc(t.title+' · '+t.date+' '+(t.dueTime||''))+'</option>').join('')+(e.moved?'':'<option value="new">Create separately</option>')+'</select></label>':e.update?'<small>Update deadline from '+esc(e.previous)+'</small>':e.unmatched?'<strong>No active task to update.</strong>':'')+
    (conflict?'<strong>Clash with '+esc(conflict.title)+'</strong>':'')+
    '<div class="notice-fields">'+field('date','date','Date')+
    (e.category==='Schedule'?field('start','time','Start')+field('end','time','End'):
     field('dueTime','time','Due time')+field('effort','number','Work (minutes)'))+
    '</div>'+(e.category==='Academic'&&taskKind(e.title)?'<label class="learn"><input type="checkbox" data-field="remember" data-i="'+i+'"> Remember minutes for future '+esc(taskKind(e.title))+' tasks'+(e.remembered?' · Using saved estimate':'')+'</label>':'')+
    (e.reason?'<small>Model suggestion · '+esc(e.reason)+'</small>':'')+'</div>'
  }).join('')+'<div id="notice-result"></div>'
  out.oninput=event=>{
   const {field,i}=event.target.dataset
   if(!field)return
   if(!edited.has(i))edited.set(i,new Set())
   const touched=edited.get(i)
   touched.add(field)
   if(field==='match'){
    for(const key of ['createNew','update','effort'])touched.add(key)
    const record=records[i],choice=event.target.value
    record.createNew=choice==='new'
    record.update=record.candidates.find(t=>t.id===choice)?.id
    const original=store.entries.find(t=>t.id===record.update)
    if(!record.originalTime&&!record.needsTime&&!touched.has('dueTime')){
     record.dueTime=original?.dueTime||''
     out.querySelector('[data-field=dueTime][data-i="'+i+'"]').value=record.dueTime
    }
    if(!duration(record.detail)){
     record.effort=original?.effort||record.originalEffort
     out.querySelector('[data-field=effort][data-i="'+i+'"]').value=record.effort
    }
    drawProposal()
    return
   }
   if(['start','end','date'].includes(field))event.target.closest('.notice-item')?.querySelector('strong')?.remove()
   records[i][field]=field==='effort'?event.target.valueAsNumber:field==='remember'?event.target.checked:event.target.value
   drawProposal()
  }
  for(const select of out.querySelectorAll('[data-field=match]')){
   const r=records[select.dataset.i]
   select.value=r.createNew?'new':r.update||''
  }
  for(const box of out.querySelectorAll('[data-field=remember]'))box.checked=!!records[box.dataset.i].remember
  drawProposal()
 }
 async function useModel(){
  if($('notice-ai').disabled)return
  const agent=engine()
  if(!agent?.byokKey||agent.byokKey==='demo'||!agent.modelOverride)return $('ai-pill')?.click()
  const payload=academicPayload(draft)
  if($('quick-preview').dataset.plain!=='true'||draft.includes(agent.byokKey)||!payload)return toast('Select only academic work, up to 6,000 characters. Remove credentials.')
  const base=agent.userRouter.baseUrl
  const host=new URL(base).host
  const model=agent.modelOverride,provider=host+'/'+model
  if(breakers.get(provider)?.blocked()){
   mode='Local planner (non-AI) · Model paused after repeated failures. Try in 30 seconds. Nothing sent this time.'
   drawRecords()
   return
  }
  if(!confirm('Send this academic text to '+host+' for estimates and steps? Your saved calendar stays here. Remove private details first. Up to three steps. Each can retry once after a timeout or service outage (six requests maximum). Keep a temporary copy in this tab for refresh recovery until you edit, discard or save it.\n\n'+payload))return
  const token=++generation
  controller?.abort()
  controller=new AbortController()
  recovery=draft
  try{sessionStorage.setItem(draftKey,draft);recoveryFailed=false}catch{recoveryFailed=true}
  const out=$('quick-preview'),calls=[]
  log('Model request','Academic notice to '+host+' · Saved calendar excluded')
  proposal=null
  out.innerHTML='<div class="notice-progress"><div><strong role="status">Reading your notice…</strong> <span aria-live="off">0 s</span></div>'+
   '<p>Only the approved text goes to '+esc(host)+'. Your calendar stays here. Nothing saved to your plan.</p>'+
   (recoveryFailed?'<p>Refresh recovery unavailable. Keep this tab open.</p>':'')+action('cancel-ai','Cancel AI and plan locally')+'</div>'
  const step=out.querySelector('.notice-progress strong'),clock=out.querySelector('.notice-progress span')
  $('notice-ai').disabled=true
  const samples=timings.get(provider)||[],started=performance.now()
  let clean=true
  if(!breakers.has(provider))breakers.set(provider,noticeBreaker())
  const tick=setInterval(()=>{
   if(token!==generation||!clock.isConnected)return clearInterval(tick)
   const seconds=Math.floor((performance.now()-started)/1000)
   clock.textContent=seconds+' s'+(seconds>=8?' · You can switch to local planning now':'')
  },1000)
  const response=await planNotice(payload,modelRequest({base,key:agent.byokKey,model}),new Date(),event=>{
   if(token!==generation||!out.isConnected)return
   if(event.retry||event.repair)clean=false
   if(event.tool||event.repair||event.retry){
    calls.push(event.tool||(event.retry?'Retrying '+event.stage+' once ('+event.retry+')':'Correcting an invalid answer'))
    step.textContent=event.retry?'Service interrupted. Retrying once…':event.repair?'Checking an incomplete answer again…':
     event.tool==='identify_work'?'Checking tasks and estimating study time…':'Checking the response…'
    log('Notice planner',calls.at(-1))
   }
  },controller.signal,{timeoutMs:noticeTimeout(samples),breaker:breakers.get(provider)}).finally(()=>clearInterval(tick))
  if(token!==generation||!out.isConnected)return
  if(response.fallback){
   mode=failureReason(response.error)+' · Local planner (non-AI) · '+(response.error?.message==='Cooling down'?'Nothing sent this time':'Request attempted to '+host)
   if(response.identified)mode+=' · Kept identified tasks'
   trail=[...calls,response.identified?'Kept identified tasks':'Local extraction','Estimated effort locally']
  }else{
   if(clean)timings.set(provider,[...samples,performance.now()-started].slice(-30))
   mode='AI · '+model+' · Notice sent to '+host+' · 45 min sessions, rounded up'
   trail=calls
  }
  if(recoveryFailed)mode+=' · Refresh recovery unavailable. Keep this tab open.'
  log('Notice planner',response.fallback?failureReason(response.error)+' · Local planner':'Ready for review')
  const next=prepareNotice(store,response.records,prefs)
  // The provider never receives local field edits. Preserve them in the review.
  for(const [i,keys] of edited){
   if(!next[i]||next[i].title!==records[i]?.title)continue
   if(keys.has('match')&&!next[i].originalTime&&!next[i].needsTime)next[i].dueTime=records[i].dueTime
   for(const key of keys)if(key!=='match')next[i][key]=records[i][key]
  }
  records=next
  $('notice-ai').disabled=false
  drawRecords()
 }
 async function preview(name=''){
  const token=++generation,start=performance.now()
  if($('notice-ai'))$('notice-ai').hidden=true
  if($('quick-preview'))$('quick-preview').dataset.plain='false'
  controller?.abort()
  records=[]
  edited.clear()
  proposal=null
  items=[]
  const out=$('quick-preview')
  if(!out)return
  out.replaceChildren()
  $('quick-review').disabled=true
  if(recovery&&draft!==recovery)forgetDraft()
  try{
   if(!name&&draft.length>6000&&!/BEGIN:VCALENDAR|^Subject:|^\s*(?:\{\s*"|\[\s*\{)/im.test(draft)){
    out.textContent='This notice exceeds 6,000 characters. Split it into shorter notices. Nothing sent or saved.'
    return
   }
   const parsed=await parseDrop(draft.trim(),name)
   if(token!==generation||!out.isConnected)return
   items=parsed.out
   const plain=!name&&!/BEGIN:VEVENT|BEGIN:VCALENDAR|^Subject:|^\s*(?:\{\s*"|\[\s*\{)/im.test(draft)
   out.dataset.plain=String(plain)
   $('notice-ai').hidden=true
   $('notice-ai').disabled=false
   if(plain&&draft.trim()){
    records=prepareNotice(store,readNotice(draft),prefs)
    mode='Local planner (non-AI) · '+(recovery?'Draft restored, no automatic resend':'Nothing sent')+' · 45 min sessions, rounded up'
    trail=['Read '+records.length+(records.length===1?' item':' items')]
    if(records.some(r=>r.category==='Academic'))trail.push('Estimated effort')
    const eligible=academicPayload(draft)
    $('notice-ai').hidden=!eligible||!engine()?.byokKey
    if(!eligible&&records.length&&engine()?.byokKey)mode+=' · To use your model, paste just the academic task without other reminders or instructions.'
    $('quick-review').disabled=!items.length
    drawRecords()
    return
   }
   out.innerHTML=items.slice(0,4).map(e=>{
    const conflict=busy().find(x=>intersects(x,e))
    return '<div><b>'+esc(e.title)+'</b><small>'+esc([e.date,e.start||e.dueTime,e.end,...(e.tags||[])].filter(Boolean).join(' · '))+'</small>'+(conflict?'<strong>Clash with '+esc(conflict.title)+'</strong>':'')+'</div>'
   }).join('')+(items.length?'<small>'+items.length+' found · '+Math.ceil(performance.now()-start)+' ms · Private until shared</small>':draft?'Check the date, format and time zone.':'')
  }catch{if(token!==generation)return;out.textContent='Cannot parse this file. Check the export format.'}
  if(token===generation&&out.isConnected)$('quick-review').disabled=!items.length
 }
 function dropzone(){
  const html='<section class="relay-drop"><div class="between"><b>Plan from a notice</b><small>Private by default</small></div><textarea id="quick-text" aria-label="Paste a campus notice" rows="2" placeholder="Paste a deadline, class change or assignment here…"></textarea><button type="button" class="line" id="notice-ai" hidden>Estimate with my model</button><div class="foot notice-samples"><span>Try an example</span>'+samples.map(([s],i)=>action('sample:'+i,s,'puck')).join('')+'</div><div id="quick-preview" aria-live="polite"></div><details class="notice-tools"><summary>Import a file, review manually or try a demo</summary><div class="foot"><button class="line" id="quick-review" disabled>Manual review</button><label class="line">Choose file<input class="sr-file" id="quick-file" type="file" accept=".ics,.json,.eml"></label></div></details></section>'
  if(ui.current()===0)screen.querySelector('.masthead').insertAdjacentHTML('afterend',html)
  else put(html)
  const field=$('quick-text'),box=field.closest('section')
  if(ui.current()!==0)box.querySelector('.notice-tools summary').textContent='Import a file or review manually'
  $('notice-ai').onclick=useModel
  field.onfocus=()=>{
   if($('quick-preview').dataset.plain==='true'&&academicPayload(draft)&&engine()?.byokKey)$('notice-ai').hidden=false
  }
  field.value=draft
  field.oninput=()=>{draft=field.value;preview()}
  async function read(file){
   if(!file||file.size>2000000||!/\.(eml|ics|json)$/i.test(file.name))return toast('Choose an ICS, EML or JSON file under 2 MB.')
   const token=++generation
   controller?.abort()
   try{
    const text=await file.text()
    if(token!==generation||!field.isConnected)return
    field.value=draft=text
    preview(file.name)
   }catch{toast('Could not read this file.')}
  }
  $('quick-file').onchange=e=>read(e.target.files[0])
  box.ondragover=e=>{e.preventDefault();box.classList.add('over')}
  box.ondragleave=()=>box.classList.remove('over')
  box.ondrop=e=>{e.preventDefault();box.classList.remove('over');read(e.dataTransfer.files[0])}
  $('quick-review').onclick=()=>{
   if(items.length===1&&!items[0].providerId){
    manualText=draft
    ui.edit({...items[0],shared:false,planned:items[0].category==='Schedule'})
    $('edit')?.closest('dialog')?.addEventListener('close',()=>{manualText=null},{once:true})
   }
   else if(items.length)ui.review(items)
  }
  preview()
 }
 let looking=false,boardMessage=''
 async function contests(){
  if(looking||$('lookup-board')?.disabled)return
  const list=$('issue-list')
  if(!list)return
  looking=true
  issues=[]
  boardMessage='Waiting for permission to contact Deadline Desk…'
  showIssues()
  try{
   const {findContests}=await import('./contests.js')
   const agent=engine()
   if(!list.isConnected)return
   if(!agent)throw Error('Agent unavailable')
   const matches=await findContests(agent.top.manifest,message=>{
    const allow=confirm(message)
    if(allow)list.textContent='Checking public hackathons on Deadline Desk…'
    return allow
   },agent.trace)
   if(!list.isConnected)return
   issues=matches||[]
   boardMessage=matches===null?'Declined. No board request sent.':'No matching free Devpost hackathons returned. Try the GitHub board.'
   if(matches)log('Deadline Desk','Read public hackathons · Calendar checked locally')
  }catch(error){
   boardMessage=error.message==='HTTP 429'?'Deadline Desk is rate limited. Try again later.':'Deadline Desk unavailable or its response could not be verified. Your plan is unchanged.'
   log('Deadline Desk','Search unavailable · No plan changes')
  }finally{
   looking=false
   if(list.isConnected)showIssues()
  }
 }
 async function scout(){
  if(looking)return
  boardMessage=''
  const btn=$('lookup-board')
  const select=$('board-language')
  if(select&&select.value==='Any'){
   const lang=Array.from(select.options).find(o=>prefs.interests.some(v=>v.toLowerCase()===o.value.toLowerCase()))
   if(lang)select.value=lang.value
  }
  if(!btn?.onclick||btn.disabled)return toast('The board is connecting. Try again shortly.')
  const el=$('issue-list')
  if(el)el.textContent='Review the request to continue…'
  issues=[]
  await btn.onclick()
  if($('issue-list'))showIssues()
 }
 document.addEventListener('relay-issues',e=>{if(!looking){boardMessage='';issues=e.detail;showIssues()}})
 let suggestions=[]
 function showIssues(){
  const list=$('issue-list')
  if(!list)return
  if(issues[0]?.until){
   const gap=freeGap(store,prefs)
   suggestions=issues.map(c=>gap&&gap.date<=c.until?gap:null)
   list.innerHTML='<p class="data-receipt">Deadline Desk received only the filters “hackathon” and “English”. Your calendar stayed here. Free English-language hackathons on Devpost. Review the organizer’s rules and deadline before entering. Times use your device time zone.</p>'+issues.map((c,i)=>{
    const g=suggestions[i]
    return '<article><a target="_blank" rel="noopener noreferrer" href="'+esc(c.url)+'">'+esc(c.title)+' ↗</a><small>Listed deadline · '+esc(new Date(c.deadline).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))+'</small><small>'+(c.stale?'May be outdated · ':'')+'Last checked '+esc(c.checked)+'</small><small>'+esc(g?g.date+' · '+g.start+'–'+g.end:'No 45-minute gap before the closing day this week')+'</small>'+(g?action('stage:'+i,'Review rules for 45 min'):'')+'</article>'
   }).join('')
   return
  }
  issues=issueMatches(issues,prefs.interests)
  suggestions=issues.map(()=>freeGap(store,prefs))
  list.innerHTML=(issues.length?'<p class="data-receipt">CampusRelay’s board searched public issues using the approved filters. Your free time was checked here.</p>':'')+issues.map((r,i)=>{
   const g=suggestions[i]
   return '<article><a target="_blank" rel="noopener noreferrer" href="'+esc(r.url)+'">'+esc(r.title)+' ↗</a><small>'+esc(r.fit)+' · '+esc(g?g.date+' · '+g.start+'–'+g.end:'No free slot this week')+'</small>'+(g?action('stage:'+i,'Stage 45m Sprint'):'')+'</article>'
  }).join('')
  if(!issues.length)list.textContent=boardMessage||$('board-output')?.textContent||''
 }
 // A local schedule is always available, including before a provider connects.
 let week=[],postpone='',declinedVersion=-1
 const when=(d,t)=> (d===day?'Today':d===shift(day,1)?'Tomorrow':new Date(d+'T12:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}))+' '+t
 function updateWeek(force=false){
  const panel=$('adaptive-week')
  if(!panel)return
  const started=performance.now()
  const next=planWeek(store,prefs,new Date(),postpone)
  const stamp=JSON.stringify(freeGap(store,prefs))
  if(!force&&panel.dataset.gap===stamp&&JSON.stringify(next)===JSON.stringify(week))return
  panel.dataset.gap=stamp
  week=next
  const canUndo=undo&&undo.version===store.version&&undo.settings===JSON.stringify(prefs)
  const memory=Object.entries(prefs.estimates||{}).map(([kind,value])=>action('forget:'+kind,'Forget '+kind+' · '+value+' min')).join('')
  const tools='<div class="foot">'+memory+(canUndo?action('undo-plan','Undo last save'):'')+
   (prefs.studyStart!=='09:00'||prefs.studyEnd!=='20:00'?action('forget-hours','Forget hours · '+prefs.studyStart+'–'+prefs.studyEnd):'')+'</div>'
  if(!week.length){panel.innerHTML=tools;panel.hidden=!memory&&!canUndo&&prefs.studyStart==='09:00'&&prefs.studyEnd==='20:00';return}
  const pendingRows=week.filter(r=>r.state==='new'||r.state==='move')
  const moved=pendingRows.filter(r=>r.state==='move')
  const blocked=week.filter(r=>r.state==='blocked')
  const later=declinedVersion===store.version
  const headline=moved.length?'Your plan needs a change':pendingRows.length?'Your study plan is ready':blocked.length?'A deadline needs attention':'Study time reserved'
  panel.hidden=false
  panel.innerHTML=tools+'<header><div><small>Local planner · Private on this device</small><h2>'+headline+'</h2></div>'+
    action('prefs',prefs.studyStart+' – '+prefs.studyEnd+' · Edit hours')+'</header>'
  if(later){
   add(panel,'<div class="foot">Draft set aside.'+action('restore-week','Review plan')+'</div>')
   return
  }
  const saved=week.filter(r=>r.state==='saved').length
  if(saved)add(panel,'<p class="week-impact">'+saved*45+' min reserved · '+saved+' session'+(saved===1?'':'s')+(moved.length?' unchanged · '+moved.length+' to move':'')+'</p>')
  const gap=!pendingRows.length&&!blocked.length&&freeGap(store,prefs)
  if(gap&&$('lookup-board')&&!$('lookup-board').hidden)add(panel,'<div class="week-gap"><div><strong>'+esc(when(gap.date,gap.start)+'–'+gap.end)+' is free</strong>'+
   '<p>Use 45 min to explore. You approve the search first. Your calendar stays here.</p></div><div class="foot">'+
   action('gap-contest','Find a hackathon','solid')+action('gap-board','Find a good first issue')+'</div></div>')
  let html='<div class="week-items">'
  for(const r of week){
   const old=r.previous
   const label=r.state==='move'?'Change':r.state==='saved'?'Saved':r.state==='blocked'?'No slot':'Proposed'
   html+='<article class="week-row '+r.state+'"><div><small>'+label+'</small>'+
     (old?'<s>'+esc(when(old.date,old.start))+'</s>':'')+
     (r.start?'<b>'+esc(when(r.date,r.start)+'–'+r.end)+'</b>':'')+'</div>'+
     '<div><strong>'+esc(r.title)+(r.count>1?' · '+(r.index+1)+'/'+r.count:'')+'</strong><p>'+esc(r.step)+' '+(r.issue?'Flexible through ':'Due ')+esc(when(r.due,r.exact?r.cutoff:'').trim())+' · '+esc(r.reason)+'</p></div><div class="foot">'+
     (r.issue?'<a class="jump" href="'+esc(r.issue)+'" target="_blank" rel="noopener noreferrer"> '+(devpostLink(r.issue)?'Open hackathon':'Open issue')+' ↗</a>':'')+
     (r.state==='saved'?action('later:'+r.blockId,'Can’t make it'):'')+
     (r.blockId?action('complete:'+r.blockId,'Mark complete'):r.state==='blocked'?action('review-task:'+r.taskId,'Review deadline'):'')+'</div></article>'
  }
  html+='</div>'
  if(blocked.length)html+='<p role="alert">Short by '+(blocked.length*45)+' minutes in your study window. Review your deadline or extend your hours before approving.</p>'
  else if(pendingRows.length){
   const n=pendingRows.length
   html+='<footer><p>45 min each · Private. Only proposed changes will be saved.</p><div class="foot">'+
    action('approve-week','Approve '+n+(n===1?' block':' blocks'),'solid')+action('decline-week','Not now')+'</div></footer>'
  }else if(!blocked.length)html+='<footer><p>Miss a session or add a clash and a new time will appear here.</p>'+action('plan-export','Export calendar')+'</footer>'
  if(postpone)html+='<div class="foot keep-original">'+action('keep-week','Keep original time')+'</div>'
  add(panel,html)
  if(moved.length)pulse(panel)
  log('Local planner',pendingRows.length+' proposed · '+Math.ceil(performance.now()-started)+' ms')
 }
 function observeWeek(){
  if(!document.hidden)updateWeek()
 }
 setInterval(observeWeek,15000)
 document.addEventListener('visibilitychange',observeWeek)
 window.addEventListener('focus',observeWeek)
 document.addEventListener('campusremote',()=>{
  postpone=''
  decide(false)
 })
 document.addEventListener('campussaved',()=>{
  if(manualText!==draft)return
  controller?.abort()
  forgetDraft();draft='';items=[];generation++;manualText=null
 })
 function approve(){
  const before=snapshot(),version=store.version,previousUndo=undo
  const accepted=approveWeek(store,prefs,week,new Date(),postpone)
  postpone=''
  if(!accepted){updateWeek(true);return toast('Times changed. Review the new plan.')}
  engine()?.trace.note('consent',{action:'adaptive_plan',decision:'approved'})
  remember(before)
  const durable=savePlan(before,version,previousUndo)
  engine()?.trace.note('action_receipt',{action:'adaptive_plan',effect:'write',status:durable?'succeeded':'failed',confirmedByUser:true})
  toast(durable?'Saved private study blocks':'Nothing saved. Check browser storage.')
 }
 function paint(i,d){
  if(active&&location.hash!=='#workspace/'+views[i])history.pushState(null,'','#workspace/'+views[i])
  if(i===5)closeDrawer()
  if(i===0||i===1)dropzone()
  else controller?.abort()
  if(i===0){
   const cover=screen.querySelector('.cover')
   const details=document.createElement('details')
   details.className='brief-more'
   details.open=store.entries.some(e=>e.source.startsWith('Demo'))||expanded
   details.ontoggle=()=>{if(details.isConnected)expanded=details.open}
   details.innerHTML='<summary>Schedule, inbox & tools</summary>'
   cover.before(details)
   if(!store.entries.length){
    const heading=screen.querySelector('.masthead h1')
    heading.textContent='Paste a notice'
    heading.closest('header').classList.add('first-notice')
    const drop=$('quick-text').closest('section')
    drop.querySelector('.between b').textContent='Review before saving'
    drop.querySelector('.notice-tools .foot').append(cover.querySelector('[data-do=loadDemo]'))
   }else screen.querySelector('.notice-tools summary').textContent='Import a file or review manually'
   details.append(cover,...screen.querySelectorAll('.focusModeBar,.workspace'))
  }
  if(i===0||i===2){
   screen.querySelector('.relay-drop,.lead').insertAdjacentHTML('afterend','<section id="adaptive-week" aria-live="polite" hidden></section>')
   updateWeek(true)
   drawDay(d)
   for(const button of screen.querySelectorAll('[data-do=resolve]')){
    const id=button.dataset.id.split('|')[1]
    button.insertAdjacentHTML('afterend',action('resolve:'+id,'✦ Auto-Resolve Clash','jump'))
   }
  }
  if(i===3){
   put('<section class="relay-scout"><small>PUBLIC BOARD / LOCAL SCHEDULE</small><h2>Find a project that fits.</h2><div class="foot">'+action('scout','Find GitHub issues','solid')+action('contest','Find a hackathon')+action('prefs','Interests','line')+prefs.interests.map(s=>action('prefs',s,'puck')).join('')+'</div><div id="issue-list" aria-live="polite"></div></section>')
   showIssues()
  }
  if(pending&&i!==2)screen.insertAdjacentHTML('afterbegin',card())
 }
 document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-relay]')
  if(!button)return
  const [type,...parts]=button.dataset.relay.split(':')
  const id=parts.join(':')
  switch(type){
   case 'ask':case 'idea':case 'filter':{
    const value=id||$('intent').value.trim()
    if(!value&&type!=='filter')return $('intent').focus()
    cmd.close()
    if(type==='filter')ui.filter(value)
    else await ask(value)
    break
   }
   case 'notice':cmd.close();ui.filter(store.entries.find(x=>x.id===id)?.title||'');break
   case 'dismiss':cmd.close();break
   case 'sample':$('quick-text').value=draft=samples[id][1];preview();break
   case 'cancel-ai':controller?.abort();break
   case 'undo-plan':await serializePlan(()=>{if(button.isConnected)undoLast()},button);break
   case 'forget':case 'forget-hours':{
    const before=snapshot()
    if(type==='forget')delete prefs.estimates[id]
    else Object.assign(prefs,{studyStart:'09:00',studyEnd:'20:00'})
    store.version++;remember(before);persist();break
   }
   case 'discard-notice':draft='';$('quick-text').value='';preview();break
   case 'accept-notice':{
    if(!button.isConnected||button.disabled||!proposal?.copy||!draft||draft!==$('quick-text')?.value)return
    const reviewed=proposal
    await serializePlan(()=>{
     if(!button.isConnected||reviewed!==proposal||draft!==$('quick-text')?.value)return
     const before=snapshot(),version=store.version,previousUndo=undo
     if(!acceptNotice(store,prefs,reviewed)){drawProposal();toast('Plan changed. Review again.');return}
     remember(before)
     const submitted=draft
     proposal=null
     draft='';items=[];generation++;postpone='';declinedVersion=-1
     engine()?.trace.note('consent',{action:'notice_plan',decision:'approved'})
     const ok=savePlan(before,version,previousUndo,()=>{draft=submitted})
     if(!ok){
      drawProposal()
      log('Nothing saved','Check browser storage or review changes from another tab')
      return toast('Nothing saved. Your notice is still here.')
     }
     forgetDraft()
     log('Approved','Local plan only · No external calendar write')
     if(ui.current()!==0)navigate(0)
     $('adaptive-week')?.scrollIntoView({block:'start'})
     toast('Saved privately · Undo in your plan')
    },button)
    break
   }
   case 'gap-contest':navigate(3);await contests();break
   case 'contest':await contests();break
   case 'gap-board':navigate(3);await scout();break
   case 'prefs':document.querySelector('.rail [data-do=settings]').click();break
   case 'approve-week':await serializePlan(()=>{if(button.isConnected)approve()},button);break
   case 'plan-export':screen.querySelector('[data-do=export]')?.click();break
   case 'review-task':ui.edit(store.entries.find(e=>e.id===id),true);break
   case 'later':
    postpone=id
    updateWeek(true)
    $('adaptive-week').querySelector('.move,.blocked')?.scrollIntoView({block:'center'})
    break
   case 'keep-week':postpone='';updateWeek(true);break
   case 'decline-week':
    postpone=''
    declinedVersion=store.version
    engine()?.trace.note('consent',{action:'adaptive_plan',decision:'declined'})
    updateWeek(true);break
   case 'restore-week':declinedVersion=-1;updateWeek(true);break
   case 'scout':await scout();break
   case 'stage':if(issues[id])await sprint((issues[id].until?'Review rules · ':'')+issues[id].title,suggestions[id],issues[id].url,issues[id].until);break
   case 'resolve':await resolveClash(id);break
   case 'yes':case 'no':decide(type==='yes');break
   case 'timer':{
    const t=timers.get(id)
    timers.set(id,t?.until?{left:Math.ceil((t.until-Date.now())/1000)}:{until:Date.now()+(t?.left||2700)*1000})
    drawDay(dayShown)
    break
   }
   case 'complete':{
    const row=store.entries.find(x=>x.id===id)
    if(row){postpone='';row.done=true;timers.delete(id);ui.change();toast('Focus block completed.')}
    break
   }
  }
 })
 return {paint,route,enter,drawDay,command,opened:()=>drawer}
}

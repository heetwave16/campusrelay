import {exportWorkspace,reviewWorkspace,applyWorkspace} from './board.js'

let ready,watch,automatic,delay,writing=false
let unsubscribe
function stopAuto(){
 clearTimeout(delay)
 automatic=null
}
document.addEventListener('campuschange',()=>{
 if(!automatic)return
 clearTimeout(delay)
 const active=automatic
 const save=async()=>{
  if(automatic!==active)return
  if(writing){delay=setTimeout(save,1000);return}
  writing=true
  try{
   const snapshot=JSON.parse(exportWorkspace())
   if(!snapshot.entries.length)throw Error()
   const {data,error}=await active.client.from('campus_workspaces').update({snapshot})
    .eq('owner_id',active.id).eq('revision',active.revision).select('revision').maybeSingle()
   if(error||!data)throw Error()
   if(automatic===active){
    active.revision=data.revision
    const status=document.querySelector('#cloud-account p')
    if(status)status.textContent='Auto-save confirmed for '+active.account
   }
  }catch{
   if(automatic===active){
    stopAuto()
    alert('Cloud auto-save stopped. Check for changes on another device, an empty workspace or a connection problem. Local changes were not confirmed in the cloud.')
    const el=document.getElementById('cloud-account')
    if(el)mountCloud(el)
   }
  }finally{writing=false}
 }
 delay=setTimeout(save,1500)
})
// Email links often open another tab. Share only the temporary proof
// needed to complete the exchange. Keep account sessions in their own tab.
const authStorage={
 getItem(key){
  if(!key.endsWith('-code-verifier'))return sessionStorage.getItem(key)
  const raw=localStorage.getItem(key)
  if(!raw)return null
  const item=JSON.parse(raw)
  if(item.until>Date.now())return item.value
  localStorage.removeItem(key)
  return null
 },
 setItem(key,value){
  if(key.endsWith('-code-verifier')){
   localStorage.setItem(key,JSON.stringify({value,until:Date.now()+3600000}))
  }else sessionStorage.setItem(key,value)
 },
 removeItem(key){
  const storage=key.endsWith('-code-verifier')?localStorage:sessionStorage
  storage.removeItem(key)
 }
}
async function connect(){
 const response=await fetch('./cloud-config.json',{cache:'no-store',redirect:'error'})
 if(!response.ok)throw Error()
 const {url,key}=await response.json()
 if(!url&&!key)return null
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error()
 const {createClient}=await import('./vendor/supabase.js')
 const client=createClient(url,key,{auth:{flowType:'pkce',storage:authStorage,detectSessionInUrl:false}})
 const code=new URL(location.href).searchParams.get('code')
 if(code){
  history.replaceState(null,'',location.pathname+'#workspace/sources')
  const {error}=await client.auth.exchangeCodeForSession(code)
  if(error)throw Error()
 }
 return client
}

export async function mountCloud(el){
 if(!el?.isConnected)return
 clearInterval(watch)
 unsubscribe?.()
 unsubscribe=undefined
 el.hidden=false
 el.replaceChildren()
 const title=document.createElement('h3'),status=document.createElement('p'),actions=document.createElement('div')
 title.textContent='Private cloud backup'
 status.role='status'
 status.textContent='Checking account…'
 actions.className='foot'
 el.append(title,status,actions)
 function button(text,run){
  const b=document.createElement('button')
  b.className='line'
  b.textContent=text
  actions.append(b)
  b.onclick=async()=>{
   for(const node of actions.children)node.disabled=true
   try{await run()}
   catch{status.textContent='Request failed. Check your connection and sign-in. No sync confirmed.'}
   finally{for(const node of actions.children)node.disabled=false}
  }
 }
 try{
  const client=await (ready??=connect())
  if(!el.isConnected)return
  if(!client){el.hidden=true;return}
  const {data,error}=await client.auth.getSession()
  if(error)throw Error()
  if(!data.session){
   status.textContent='Sign in to save or restore a workspace. Nothing uploads automatically.'
   const response=await fetch(client.supabaseUrl+'/auth/v1/settings',{
    headers:{apikey:client.supabaseKey},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)
   })
   if(!response.ok)throw Error()
   const {external}=await response.json()
   if(!el.isConnected)return
   if(external.email){
    const email=document.createElement('input')
    email.type='email'
    email.autocomplete='email'
    email.required=true
    email.placeholder='College email'
    email.setAttribute('aria-label','Email address')
    actions.append(email)
    button('Email me a sign-in link',async()=>{
     if(!email.reportValidity())return
     const {error}=await client.auth.signInWithOtp({
      email:email.value.trim(),
      options:{emailRedirectTo:location.origin+location.pathname}
     })
     if(error)throw error
     status.textContent='Check your email. Open the link in this browser to finish signing in.'
    })
   }
   for(const [provider,label] of [['google','Google'],['github','GitHub'],['azure','Microsoft']]){
    if(!external[provider])continue
    button('Sign in with '+label,async()=>{
     const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo:location.origin+location.pathname,scopes:provider==='azure'?'email':undefined}})
     if(error)throw error
    })
   }
   return
  }
  button('Sign out',async()=>{
   stopAuto()
   if((await client.auth.signOut({scope:'local'})).error)throw Error()
   await mountCloud(el)
  })
  const {data:{user},error:authError}=await client.auth.getUser()
  if(authError||!user)throw Error()
  const table=()=>client.from('campus_workspaces')
  const read=async columns=>{
   const {data,error}=await table().select(columns).eq('owner_id',user.id).maybeSingle()
   if(error)throw error
   return data
  }
  let revision=(await read('revision'))?.revision
  if(!el.isConnected)return
  const account=user.email||user.id
  const summary=()=>account+' · '+(revision?'Backup available':'No backup yet')+'. Sign-out leaves this device’s local records intact.'
  if(automatic&&automatic.id!==user.id)stopAuto()
  status.textContent=summary()
  if(automatic){
   status.textContent='Auto-save enabled for this tab · '+account
   button('Stop auto-save',()=>{stopAuto();return mountCloud(el)})
  }else button('Save cloud backup',async()=>{
   const snapshot=JSON.parse(exportWorkspace())
   if(!confirm('Upload '+snapshot.entries.length+' records including private notices and preferences to '+account+'? This replaces your cloud backup.'))return
   const query=revision?table().update({snapshot}).eq('owner_id',user.id).eq('revision',revision):table().insert({snapshot})
   const result=await query.select('revision').maybeSingle()
   if(result.error||!result.data){status.textContent='Save not confirmed. Check for a newer backup or a size limit before retrying.';return}
   revision=result.data.revision
   status.textContent='Backup saved. '+summary()
  })
  if(!automatic){
   button('Enable auto-save',async()=>{
    const snapshot=JSON.parse(exportWorkspace())
    if(!snapshot.entries.length){status.textContent='Add or restore your records first.';return}
    if(!confirm('Replace the backup for '+account+' with these '+snapshot.entries.length+' records and automatically upload future changes, including private notices, until this tab reloads or you stop?'))return
    const query=revision?table().update({snapshot}).eq('owner_id',user.id).eq('revision',revision):table().insert({snapshot})
    const result=await query.select('revision').maybeSingle()
    if(result.error||!result.data){status.textContent='Auto-save not enabled. Review the latest backup first.';return}
    automatic={client,id:user.id,account,revision:result.data.revision}
    await mountCloud(el)
   })
  }
  if(!automatic)button('Restore cloud backup',async()=>{
   const row=await read('revision,snapshot')
   if(!row){status.textContent='No cloud backup found.';return}
   const preview=reviewWorkspace(JSON.stringify(row.snapshot))
   if(!confirm('Restore '+preview.records+' private records and '+preview.scheduled+' plan items from '+account+' into an empty workspace?'))return
   const result=applyWorkspace(preview)
   if(!result.ok)status.textContent=result.reason
   else alert('Workspace restored privately.')
  })
  // Treat Realtime as a notification only. Fetch the owner's revision
  // through RLS and never replace local work from a socket message.
  let checking=false
  const refresh=async()=>{
   if(!el.isConnected||checking||writing)return
   checking=true
   try{
    const latest=await read('revision')
    if(el.isConnected&&latest?.revision!==(automatic?.revision||revision)){
     status.textContent='Cloud backup changed. Review it before saving again.'
    }
   }catch{
    if(el.isConnected)status.textContent='Cloud status unavailable. Check your connection.'
   }finally{checking=false}
  }
  const channel=client.channel('campus-workspace-'+user.id)
  for(const event of ['INSERT','UPDATE']){
   channel.on('postgres_changes',{
    event,schema:'public',table:'campus_workspaces',filter:'owner_id=eq.'+user.id
   },refresh)
  }
  channel.subscribe(state=>{if(state==='SUBSCRIBED')refresh()})
  const observer=new MutationObserver(()=>{if(!el.isConnected)dispose()})
  const dispose=()=>{
   observer.disconnect()
   clearInterval(watch)
   unsubscribe=undefined
   void client.removeChannel(channel)
  }
  unsubscribe=dispose
  observer.observe(document.getElementById('screen'),{childList:true})
  watch=setInterval(()=>{if(!document.hidden)refresh()},30000)
 }catch{
  ready=null
  status.textContent='Cloud account unavailable. Check sign-in and database setup.'
  button('Retry',()=>mountCloud(el))
 }
}

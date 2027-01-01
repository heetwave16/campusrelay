import {launchBrowser} from './local-browser.mjs'
import assert from 'node:assert/strict'
const url='https://fixture.supabase.co'
const browser=await launchBrowser({env:{SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'}})
const user={id:'11111111-1111-4111-8111-111111111111',email:'student@example.test',app_metadata:{provider:'google'},user_metadata:{},aud:'authenticated'}
let row=null
try{
 const context=await browser.newContext()
 const page=await context.newPage()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.log(e.message.slice(0,120)))
 const origin='http://127.0.0.1:8787'
 await page.context().route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url())
  if(u.origin===origin)return route.continue()
  if(u.origin!==url)return route.abort()
  const json=data=>route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}})
  if(u.pathname==='/auth/v1/settings')return json({external:{google:true,email:true}})
  if(u.pathname==='/auth/v1/otp'){
   assert.equal(req.postDataJSON().email,user.email)
   assert.ok(req.postDataJSON().code_challenge)
   return json({})
  }
  if(u.pathname==='/auth/v1/authorize'){
   assert.equal(u.searchParams.get('provider'),'google')
   assert.ok(u.searchParams.get('code_challenge'))
   return route.fulfill({contentType:'text/html',body:'<a href="'+origin+'/?code=fixture">Allow simulation</a>'})
  }
  if(u.pathname==='/auth/v1/token'){
   assert.ok(req.postDataJSON().code_verifier)
   return json({access_token:'synthetic',refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,user})
  }
  if(u.pathname==='/auth/v1/user')return json(user)
  if(u.pathname==='/auth/v1/logout')return json({})
  if(u.pathname==='/rest/v1/campus_workspaces'){
   assert.equal(req.headers().authorization,'Bearer synthetic')
   if(req.method()==='POST')row={revision:'v1',snapshot:req.postDataJSON().snapshot}
   if(req.method()==='PATCH'){
    if(u.searchParams.get('revision')!=='eq.'+row.revision)return json([])
    row={revision:'v2',snapshot:req.postDataJSON().snapshot}
   }
   return json(row?[row]:[])
  }
  return route.abort()
 })
 await page.context().routeWebSocket('wss://fixture.supabase.co/**',socket=>{
  socket.onMessage(raw=>{
   const [join,ref,topic,event,payload]=JSON.parse(raw)
   if(event==='phx_join'){
    const changes=payload.config.postgres_changes.map((entry,i)=>({...entry,id:i+1}))
    assert.equal(changes[0].filter,'owner_id=eq.'+user.id)
    socket.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:changes}}]))
    publish=()=>socket.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[2],data:{schema:'public',table:'campus_workspaces',type:'UPDATE',columns:[],record:{owner_id:user.id},old_record:{}}}]))
   }
  })
 })
 let publish
 await page.goto(origin+'/#workspace/sources')
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.getByLabel('Email address',{exact:true}).fill(user.email)
 await click('Email me a sign-in link')
 await page.getByText(/Check your email/).waitFor()
 assert.equal(await page.getByText('Sign in with GitHub').count(),0)
 const callback=await page.context().newPage()
 callback.setDefaultTimeout(5000)
 await callback.goto(origin+'/?code=email-test')
 await callback.getByText(/No backup yet/).waitFor()
 assert.equal(new URL(callback.url()).search,'')
 assert.equal(await callback.evaluate(()=>JSON.stringify(localStorage).includes('synthetic-refresh')),false)
 await callback.close()
 await click('Sign in with Google')
 await page.click('a')
 await page.waitForSelector('#cloud-account button')

 await page.getByText(/No backup yet/).waitFor()
 assert.equal(row,null)
 page.once('dialog',d=>d.dismiss())
 await click('Save cloud backup')
 assert.equal(row,null)
 page.once('dialog',d=>d.accept())
 await click('Save cloud backup')
 await page.getByText(/Backup saved/).waitFor()
 assert.equal(row.snapshot.format,'CampusRelay.workspace.v1')
 assert.doesNotMatch(JSON.stringify(row),/synthetic|student@example/)
 row.revision='other'
 for(let i=0;!publish&&i<40;i++)await new Promise(resolve=>setTimeout(resolve,50))
 assert.ok(publish)
 publish()
 await page.getByText(/Cloud backup changed/).waitFor()
 page.once('dialog',d=>d.accept())
 await click('Save cloud backup')
 await page.getByText(/Save not confirmed/).waitFor()
 assert.equal(row.revision,'other')
 row.snapshot.entries.push({id:'local-abc',title:'Essay',category:'Academic',date:'2031-04-24',source:'Fixture',detail:'',shared:true})
 page.on('dialog',d=>d.accept())
 await click('Restore cloud backup')
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('campusrelay-v3'))?.entries.length===1)
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')).entries[0].shared),false)
 await click('Enable auto-save')
 await page.getByText('Stop auto-save').waitFor()
 await page.goto(origin+'/#workspace/brief')
 await page.fill('#quick-text','Systems quiz due tomorrow at noon, 30 minutes')
 await page.click('[data-relay=accept-notice]')
 for(let i=0;i<40&&row.snapshot.entries.length===1;i++)await new Promise(resolve=>setTimeout(resolve,100))
 assert.ok(row.snapshot.entries.length>1)
 await page.goto(origin+'/#workspace/sources')
 await click('Stop auto-save')
 await click('Sign out')
 await page.getByText('Sign in with Google').waitFor()
 console.log('Real Supabase SDK, simulated HTTP: PKCE, login, consent, backup, stale write and logout passed')
}finally{await browser.close()}

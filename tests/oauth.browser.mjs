// The provider and its consent screen are fixtures. The browser, cookies,
// local callback, session store, provider adapter and inbox are real.
import {launchBrowser} from './local-browser.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const origin='http://127.0.0.1:8787'
const env={GOOGLE_CLIENT_ID:'fixture-client',GOOGLE_CLIENT_SECRET:'fixture-secret'}
let challenge,exchanges=0,reads=0,revoked=false,hour=10
const errors=[]
async function request(url,options){
 if(String(url)==='https://oauth2.googleapis.com/token'){
  assert.equal(options.body.get('code'),'grant')
  assert.equal(options.body.get('client_secret'),env.GOOGLE_CLIENT_SECRET)
  assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),challenge)
  exchanges++
  return Response.json({access_token:'fixture-private-'+exchanges,expires_in:300})
 }
 assert.equal(url.origin+url.pathname,'https://www.googleapis.com/calendar/v3/calendars/primary/events')
 assert.equal(options.headers.Authorization,'Bearer fixture-private-'+exchanges)
 reads++
 if(revoked)return new Response('fixture-private-error',{status:401})
 if(!url.searchParams.has('pageToken'))return Response.json({items:[],nextPageToken:'next'})
 assert.equal(url.searchParams.get('pageToken'),'next')
 return Response.json({items:[{id:'studio',summary:'Design studio',start:{dateTime:'2031-04-24T'+hour+':00:00Z'},end:{dateTime:'2031-04-24T'+(hour+1)+':00:00Z'}}]})
}

// Retain the real loopback request and cookie. Replace only the destination
// of the outbound authorization redirect with the local fixture form.
function wrap(handler){
 return (req,res)=>{
  if(req.url.startsWith('/fixture?')){
   const url=new URL(req.url,origin)
   const dest=new URL(url.searchParams.get('dest'))
   assert.equal(dest.origin,'https://accounts.google.com')
   assert.equal(dest.searchParams.get('scope'),'https://www.googleapis.com/auth/calendar.events.readonly')
   assert.equal(dest.searchParams.get('redirect_uri'),origin+'/auth/callback/Calendar')
   challenge=dest.searchParams.get('code_challenge')
   const state=dest.searchParams.get('state')
   assert.match(state,/^[a-zA-Z0-9_-]{43}$/)
   res.writeHead(200,{'Content-Type':'text/html'})
   return res.end('<form action="/auth/callback/Calendar"><input type="hidden" name="state" value="'+state+'"><button name="code" value="grant">Allow fixture</button><button name="error" value="access_denied">Deny fixture</button></form>')
  }
  if(req.url==='/auth/Calendar'){
   const write=res.writeHead.bind(res)
   res.writeHead=(status,headers)=>{
    if(status===303)headers.location='/fixture?dest='+encodeURIComponent(headers.location)
    return write(status,headers)
   }
  }
  return handler(req,res)
 }
}
const browser=await launchBrowser({env,request,wrap})
try{
 const page=await browser.newPage({timezoneId:'UTC',reducedMotion:'reduce',viewport:{width:390,height:850}})
 page.setDefaultTimeout(7000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin){errors.push('unexpected outbound request');return route.abort()}
  return route.continue()
 })
 const action=name=>page.locator('[data-do="'+name+'"][data-id="Calendar"]')
 const connect=page.locator('a[href="/auth/Calendar"]')
 const open=async target=>{
  await target.waitFor({state:'attached'})
  if(!await target.isVisible())await target.locator('..').locator('summary').click()
  await target.click()
 }
 const signIn=async allow=>{
  await open(connect)
  await page.getByText(allow?'Allow fixture':'Deny fixture').click()
  await (allow?action('sync'):connect).waitFor({state:'attached'})
  assert.equal(page.url(),origin+'/#workspace/sources')
 }
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 const accept=()=>page.click('#inside [data-do=accept]')
 await page.goto(origin+'/#workspace/sources')
 await signIn(false)
 assert.equal(exchanges,0)
 await signIn(true)
 assert.equal(reads,0)
 await open(action('sync'))
 await page.waitForSelector('#inside .review')
 assert.equal(reads,2)
 assert.equal(await state(),null)
 await accept()
 const saved=await state()
 assert.equal(saved.entries[0].start,'10:00')
 assert.equal(saved.entries[0].shared,false)
 assert.equal(saved.plan.length,1)
 hour=12
 await page.goto(origin+'/#workspace/sources')
 await open(action('sync'))
 const update=page.locator('#inside input[name=batch]')
 await update.waitFor()
 assert.equal(await update.isChecked(),false)
 assert.deepEqual(await state(),saved)
 await update.check()
 await accept()
 const changed=await state()
 assert.deepEqual(changed.plan,saved.plan)
 assert.equal(changed.entries[0].start,'12:00')
 assert.equal(changed.entries.length,1)
 await page.goto(origin+'/#workspace/sources')
 revoked=true
 await open(action('sync'))
 await connect.waitFor()
 assert.match(await page.innerText('#syncStatus'),/expired/)
 assert.deepEqual(await state(),changed)
 revoked=false
 await signIn(true)
 await open(action('disconnect'))
 await action('removeAuth').click()
 await connect.waitFor({state:'attached'})
 await page.reload()
 await connect.waitFor({state:'attached'})
 assert.deepEqual(await state(),changed)
 assert.equal(exchanges,2)
 assert.equal(reads,5)
 assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,document.cookie,document.body.textContent])),/fixture-private|fixture-secret|crsid=/)
 assert.deepEqual(errors,[])
 console.log('Synthetic Calendar OAuth passed in Chrome. Denial, approval, two-page read, reviewed update, revocation, reconnect, disconnect and reload.')
}finally{await browser.close()}

import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createSourceHandler} from '../api/source.js'
import {createServer} from 'node:https'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {once} from 'node:events'
const dir=mkdtempSync(join(tmpdir(),'campus-test-'))
const key=join(dir,'key'),cert=join(dir,'cert')
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-keyout',key,'-out',cert],{stdio:'ignore'})
const tls={key:readFileSync(key),cert:readFileSync(cert)}
rmSync(dir,{recursive:true})
let reads=0
const server=createServer(tls,async(req,res)=>{
 const url=new URL(req.url,origin)
 if(url.pathname==='/fixture'){
  const state=url.searchParams.get('state')
  res.setHeader('Content-Type','text/html')
  return res.end('<a href="/api/source?state='+encodeURIComponent(state)+'&code=fixture">Allow fixture</a>')
 }
 if(url.pathname==='/api/source'){
  const write=res.writeHead.bind(res)
  res.writeHead=(status,headers)=>{
   assert.equal(res.getHeader('Cache-Control'),'private, no-store')
   if(headers?.location?.startsWith('https://accounts.google.com/')){
    const params=new URL(headers.location).searchParams
    assert.equal(params.get('redirect_uri'),origin+'/api/source')
    headers.location='/fixture?state='+params.get('state')
   }
   return write(status,headers)
  }
  return source(req,res)
 }
 const path=resolve('dist',url.pathname.slice(1)||'index.html')
 if(!path.startsWith(resolve('dist')+'/'))return res.writeHead(404).end()
 res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',html:'text/html',json:'application/json'})[path.split('.').pop()]||'application/octet-stream')
 try{res.end(readFileSync(path))}catch{res.writeHead(404).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='https://127.0.0.1:'+server.address().port
const env={SOURCE_ORIGIN:origin,SOURCE_COOKIE_KEY:'cd'.repeat(32),GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture'}
const source=createSourceHandler(env,async target=>{
 if(String(target)==='https://oauth2.googleapis.com/token')return Response.json({access_token:'fixture'})
 reads++
 return Response.json({items:[{id:'study',summary:'Study session',start:{dateTime:'2031-04-24T10:00:00Z'},end:{dateTime:'2031-04-24T11:00:00Z'}}]})
})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:390,height:844}})
 page.setDefaultTimeout(7500)
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
 await page.goto(origin+'/#workspace/sources')
 await page.getByRole('link',{name:'Connect Google Calendar',exact:true}).click()
 await page.getByText('Allow fixture').click()
 const fetchButton=page.locator('[data-do=sync][data-id=Calendar]')
 await fetchButton.waitFor()
 assert.equal(reads,0)
 await fetchButton.scrollIntoViewIfNeeded()
 if(process.env.SOURCE_SCREENSHOT){
  await page.waitForSelector('#toast',{state:'hidden'})
  await fetchButton.evaluate(button=>button.scrollIntoView({block:'center',behavior:'instant'}))
  await page.screenshot({path:process.env.SOURCE_SCREENSHOT})
 }
 await fetchButton.click()
 await page.waitForSelector('#inside .review')
 assert.equal(reads,1)
 console.log('Chrome hosted fixture passed provider consent, callback cookie, explicit fetch and review')
}finally{server.close();await browser.close()}

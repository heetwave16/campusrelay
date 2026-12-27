import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 const page=await browser.newPage({viewport:{width:1440,height:980}})
 const errors=[],peer=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+' '+m.text())})
 page.on('request',r=>{if(r.url().startsWith('http://127.0.0.1:8788/'))peer.push(r.url())})
 page.setDefaultTimeout(20000)
 const click=selector=>page.locator(selector).first().click()
 const nav=i=>click('#nav [data-id="'+i+'"]')
 const act=name=>click('[data-do="'+name+'"]')
 await page.goto('http://127.0.0.1:8787/')
 await page.locator('#lookup-board:not([hidden])').waitFor({state:'attached'})
 await nav(6)
 assert.equal(await page.locator('[data-do=native]').count(),8)
 const open=kind=>click('[data-do=native][data-id="'+kind+'"]')
 await open('GitHub')
 await page.fill('#nativeTarget','microsoft/vscode')
 await act('nativeFetch')
 await act('accept')
 console.log('GitHub live sync passed')
 const cases=[['Calendar','BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:test1\nSUMMARY:CS 401 Exam\nDTSTART:20350201T093000\nDTEND:20350201T100000\nEND:VEVENT\nEND:VCALENDAR'],['Slack','[{"text":"CS 302 deadline tomorrow"}]'],['Gmail','Subject: MA 301 exam\nFrom: class@example.org\n\nRoom 212 tomorrow']]
 for(const [kind,text] of cases){
  for(let i=0;i<2;i++){
   await nav(6);await open(kind);await page.fill('#nativeText',text);await act('nativeRead')
   if(!i)await act('accept')
   else {await page.getByText(/0 new · 0 changed · 1 skipped/).waitFor();await page.keyboard.press('Escape')}
  }
  console.log(kind,'idempotent')
 }
 await nav(6);await act('loadDemo');await nav(0)
 await act('resolve');await act('resolveNextFree')
 assert.equal(await page.locator('[data-do=resolve]').count(),0)
 await act('focus')
 const download=page.waitForEvent('download')
 await act('lockExport')
 assert.match(await readFile(await (await download).path(),'utf8'),/SUMMARY:Study/)
 await nav(5)
 assert.equal(peer.length,0)
 await click('#lookup-board');await page.getByRole('button',{name:'Decline',exact:true}).click()
 assert.equal(peer.length,0)
 await click('#lookup-board');await page.getByRole('button',{name:'Allow once'}).click()
 await page.locator('#board-output a').first().waitFor()
 assert.ok(peer.some(u=>u.endsWith('bridge/action-bridge.html')))
 assert.equal((await page.request.get('http://127.0.0.1:8788/agent-manifest.json')).headers()['access-control-allow-origin'],'*')
 await page.getByRole('button',{name:/Developer/}).click()
 await page.getByText('+1 byte Tamper Test',{exact:true}).click()
 await page.getByText(/altered copy rejected/).waitFor()
 assert.deepEqual(errors,[])
 console.log('Conflict, recalculation, export, consent, bridge, receipts and console passed')
}finally{await browser.close()}

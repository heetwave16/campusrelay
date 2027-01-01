import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {launchBrowser} from './local-browser.mjs'

const browser=await launchBrowser()
try{
 const origin='http://127.0.0.1:8787/'
 const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('campusrelay-v3')))
 const source=await browser.newPage()
 source.setDefaultTimeout(8000)
 await source.goto(origin+'#workspace/brief')
 await source.click('.demo-start [data-do=loadDemo]')
 await source.click('[data-relay=approve-week]')
 await source.waitForSelector('.week-row.saved')
 const original=await state(source)
 await source.click('#nav [data-id="6"]')
 const downloading=source.waitForEvent('download')
 await source.click('[data-do=workspaceBackup]')
 const file=await (await downloading).path()
 const data=JSON.parse(await readFile(file,'utf8'))
 assert.ok(data.entries.length>7)
 assert.ok(data.entries.every(e=>!e.shared))
 await source.click('[data-do=workspaceFile]')
 assert.match(await source.innerText('#toast'),/protected/)
 assert.deepEqual(await state(source),original)
 for(const url of [origin,new URL('../release/CampusRelay-Local.html',import.meta.url).href]){
  const page=await browser.newPage({offline:url.startsWith('file:'),viewport:{width:390,height:844}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.goto(url+'#workspace/sources')
  const upload=async()=>{
   const chooser=page.waitForEvent('filechooser')
   await page.click('[data-do=workspaceFile]')
   await (await chooser).setFiles(file)
   await page.waitForSelector('[data-do=workspaceRestore]')
  }
  await upload()
  await page.click('#inside [data-do=close]')
  assert.equal(await state(page),null)
  await upload()
  await page.click('[data-do=workspaceRestore]')
  await page.reload()
  const result=await state(page)
  assert.deepEqual(result.entries,data.entries)
  assert.deepEqual(result.plan,original.plan)
  assert.deepEqual(result.prefs,original.prefs)
  await page.click('#openNav')
  await page.click('#nav [data-id="0"]')
  await page.locator('.week-row.saved').first().waitFor()
  assert.equal(await page.locator('.week-row.saved').count(),2)
  assert.deepEqual(errors,[])
  console.log(new URL(url).protocol,'cancel, private restoration, plan links and reload passed')
  await page.close()
 }
}finally{await browser.close()}

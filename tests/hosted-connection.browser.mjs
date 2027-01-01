// Explicit, read-only check for a running CampusRelay server and hosted test project.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
 const page=await browser.newPage()
 await page.goto('http://127.0.0.1:8787/#workspace/sources')
 const result=await page.evaluate(async expected=>{
  const {url,key}=await (await fetch('/cloud-config.json',{cache:'no-store'})).json()
  if(url!==expected||!key.startsWith('sb_publishable_'))throw Error('Unexpected project configuration')
  const {createClient}=await import('/vendor/supabase.js')
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const title='Check the CampusRelay connection'
  const [sample,backup]=await Promise.all([
   client.from('todos').select('title').eq('title',title).limit(1),
   client.from('campus_workspaces').select('revision').limit(1)
  ])
  return {sample:[sample.status,sample.error?.code,sample.data?.[0]?.title===title],
   backup:[backup.status,backup.error?.code]}
 },'https://qzsvviqzpkbstelmqmwp.supabase.co')
 console.log(result)
 assert.deepEqual(result.sample,[200,undefined,true])
 assert.ok([401,403].includes(result.backup[0])&&result.backup[1]==='42501')
} finally {await browser.close()}

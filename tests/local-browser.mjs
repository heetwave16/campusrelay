import {createServer} from 'node:http'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {createHandler} from '../server.mjs'

// Preserve the real Host, Origin, cookie and bridge checks without touching an
// existing workspace or passing the developer's environment to either handler.
export async function launchBrowser({env={},request,wrap=handler=>handler}={}){
 const servers=[]
 const rules=[]
 const cleanup=()=>servers.forEach(server=>server.close())
 try{
  for(const port of [8787,8788]){
   const server=createServer(wrap(createHandler(port,env,request)))
   servers.push(server)
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   rules.push('MAP 127.0.0.1:'+port+' 127.0.0.1:'+server.address().port)
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--host-resolver-rules='+rules.join(', ')]})
  browser.once('disconnected',cleanup)
  return browser
 }catch(error){
  cleanup()
  throw error
 }
}

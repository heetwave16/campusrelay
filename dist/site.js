import {activity} from './live.js';
import {boot} from './runtime/index.js';
const status=document.getElementById('assistant-status');
try {
 const siteBase=new URL('./',import.meta.url).href;
 const {trace}=await boot('#agent-app',{originUrl:siteBase,sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',siteBase).href});
 trace.addEventListener('event',event=>activity.trace(event.detail));
 status.textContent='Agent network loaded. Open AI model settings to connect your provider.';
} catch(error){activity.report('Agent runtime unavailable','workspace');status.textContent='The agent runtime could not start. Your dashboard is still available.';console.error(error)}

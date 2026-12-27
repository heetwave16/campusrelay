import {boot} from './runtime/index.js';
const status=document.getElementById('assistant-status');
try {
 const siteBase=new URL('./',import.meta.url).href;
 const {engine}=await boot('#agent-app',{originUrl:siteBase,sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',siteBase).href});
 status.textContent=engine.byokKey?'Agent network loaded. Your saved provider is selected.':'Agent network loaded. Open AI model settings to connect your provider.';
} catch(error){status.textContent='The agent runtime could not start. Your dashboard is still available.';console.error(error)}

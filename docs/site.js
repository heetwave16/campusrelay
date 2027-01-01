import {boot} from './runtime/index.js'

const siteBase = new URL('./', import.meta.url).href
const {engine} = await boot('#agent-app', {
  originUrl: siteBase,
  sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', siteBase).href,
})
document.getElementById('assistant-status').textContent = engine.byokKey
  ? 'Your saved provider is selected.'
  : 'Choose AI setup for chat. Your key will be stored in this browser if you save. Public search needs no key.'

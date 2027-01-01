import {receipts} from './receipts.js'
import { protect, monitor, mountBoard } from './boundary.js';
import { boot } from './runtime/index.js';
import { buildSlyContext } from './board.js';

const status = document.getElementById('assistant-status');
try {
  const siteBase = new URL('./', import.meta.url).href;
  const { engine } = await boot('#agent-app', {
    originUrl: siteBase,
    sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', siteBase).href,
  });
  const syncSly = () => {
    const ctx = buildSlyContext();
    for (const [k, v] of Object.entries(ctx)) engine.slyData[k] = v;
  };
  syncSly();
  globalThis.__campusLinks = engine.top.network.config.links || {};
  const peer = globalThis.__campusLinks.opportunity_board;
  if (peer && !engine.top.manifest.allowed_peers.includes(new URL(peer).origin)) throw Error('Invalid peer');
  protect(engine,peer);
  monitor(engine,peer);
  receipts(engine);
  mountBoard(engine,peer);
  document.addEventListener('campuschange', syncSly);
  status.textContent = engine.publisherFundedLLM && engine.top.manifest.llm_router.workspace_model
    ? engine.top.manifest.llm_router.workspace_model.startsWith('openai/')?'Groq is configured on this computer. Chat sends your message and shared context to Groq.':'Gemini is configured on this computer. Chat sends your message and shared context to Google.'
    : engine.byokKey ? 'Agent network loaded. Your saved provider is selected.'
    : 'Agent network loaded. Find first issues without a key or open AI model settings for chat.';
  if (!peer) status.append(' Board link unavailable. Reload to retry.');
} catch (error) {
  status.textContent = 'The agent runtime could not start. Your dashboard is still available.';
  throw error;
}
document.dispatchEvent(new Event('relay-ready'))

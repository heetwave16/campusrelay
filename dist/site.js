import {receipts} from './receipts.js'
import { protect, monitor, mountBoard } from './boundary.js';
import { boot } from './runtime/index.js';
import { buildSlyContext } from './board.js';

const status = document.getElementById('assistant-status');
try {
  const siteBase = new URL('./', import.meta.url).href;
  try {
    const linksResp = await fetch(new URL('links.json', siteBase).href, { cache: 'no-store', credentials: 'omit' });
    if (linksResp.ok) {
      const linksDoc = await linksResp.json();
      globalThis.__campusLinks = linksDoc?.networks?.campus_relay || {};
    }
  } catch {}
  const { engine } = await boot('#agent-app', {
    originUrl: siteBase,
    sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', siteBase).href,
  });
  const syncSly = () => {
    const ctx = buildSlyContext();
    for (const [k, v] of Object.entries(ctx)) engine.slyData[k] = v;
  };
  syncSly();
  const peer=globalThis.__campusLinks?.opportunity_board;
  protect(engine,peer);
  monitor(engine,peer);
  receipts(engine);
  mountBoard(engine,peer);
  document.addEventListener('campuschange', syncSly);
  status.textContent = engine.publisherFundedLLM
    ? 'Agent network loaded with publisher default inference. Ask a question or configure your own key in AI model settings.'
    : 'Agent network loaded. Select a provider profile (Otari, OpenAI, Gemini, Anthropic, Groq, or Local Ollama) in AI model settings.';
} catch (error) {
  status.textContent = 'The agent runtime could not start. Your dashboard is still available.';
  console.error(error);
}

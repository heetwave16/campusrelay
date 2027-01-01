const status = document.getElementById('assistant-status')
const state = document.getElementById('board-state')
const pill = document.getElementById('ai-pill')
const chat = document.getElementById('board-chat')

function showProvider() {
  // Keep the control legible on a phone. The runtime sets the full provider
  // and model in its tooltip whenever a setup is selected.
  pill.textContent = pill.dataset.live === 'true' ? 'AI settings' : 'AI setup'
}

const timer = setTimeout(() => {
  state.textContent = 'Still loading AI…'
  status.textContent = 'Chat is taking longer to load. You can keep browsing public issues.'
}, 9000)

// A slow import is still running. Never boot a second copy alongside it.
import('./site.js').then(() => {
  showProvider()
  document.addEventListener('relay-provider', showProvider)
  state.hidden = true
  pill.hidden = false
  chat.hidden = false
}).catch(() => {
  // Reload after an actual failure to clear the browser's failed module cache.
  // The public filters keep working without the agent.
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.textContent = 'Reload for chat'
  retry.onclick = () => location.reload()
  state.replaceChildren('AI unavailable. ', retry)
  status.textContent = 'Could not load chat. Check your connection and reload. Public search works separately.'
}).finally(() => clearTimeout(timer))

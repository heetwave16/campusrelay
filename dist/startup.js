const status = document.getElementById('assistant-status')
const pill = document.getElementById('ai-pill')
const timer = setTimeout(() => {
  status.textContent = 'Still loading agents. You can paste a notice and plan locally now.'
  if (pill.disabled) pill.textContent = 'AI still loading…'
}, 8000)
import('./site.js').catch(() => {
  // Reload only after an actual failure. A second boot can duplicate listeners.
  status.textContent = 'Agents unavailable. Local planning still works. Copy any unsaved text before reloading.'
  pill.textContent = 'AI offline'
  const retry = document.createElement('button')
  retry.textContent = 'Reload page'
  retry.onclick = () => location.reload()
  status.append(' ', retry)
}).finally(() => clearTimeout(timer))

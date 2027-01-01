const status = document.getElementById('assistant-status')
function retry() {
  const button = document.createElement('button')
  button.textContent = 'Reload to retry'
  button.onclick = () => {
    button.disabled=true
    location.reload()
  }
  status.replaceChildren('Agents unavailable. Save your edits before reloading. ', button)
}
const timer = setTimeout(retry, 12000)
import('./site.js').catch(retry).finally(() => clearTimeout(timer))

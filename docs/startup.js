const status = document.getElementById('assistant-status')
function retry() {
  const button = document.createElement('button')
  button.textContent = 'Retry'
  button.onclick = () => location.reload()
  status.replaceChildren('Agent startup interrupted. ', button)
}
const timer = setTimeout(retry, 12000)
import('./site.js').catch(retry).finally(() => clearTimeout(timer))

import {languages,labels,searchBoard} from './peer-data.js'

const form=document.querySelector('#filters')
const board=document.querySelector('#board')
const summary=document.querySelector('#summary')
const submit=document.querySelector('#refresh')
const fmt=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})

for(const [key,options] of Object.entries({language:languages,label:labels})) {
  for(const value of options)form.elements.namedItem(key).add(new Option(value,value))
}
function element(tag,text) {
  const result=document.createElement(tag)
  result.textContent=text
  return result
}
function issueCard(record) {
  const card=document.createElement('article')
  const repo=element('p',record.repository+' #'+record.number)
  repo.dir='auto'
  const heading=element('h2',record.title)
  heading.dir='auto'
  const meta=element('div','')
  const stamp=element('time','Updated '+fmt.format(new Date(record.updatedAt)))
  stamp.dateTime=record.updatedAt
  const link=element('a','Open issue ↗')
  link.href=record.url
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.setAttribute('aria-label','Open '+record.repository+' issue '+record.number+' on GitHub')
  meta.append(stamp,link)
  card.append(repo,heading,meta)
  return card
}
async function refresh() {
  if(submit.disabled)return
  const filters=Object.fromEntries(new FormData(form))
  for(const field of form.elements)field.disabled=true
  board.replaceChildren()
  board.setAttribute('aria-busy','true')
  summary.textContent='Checking public issues on GitHub…'
  try {
    const result=await searchBoard(filters)
    if(!result.ok){summary.textContent=result.error;submit.textContent='Retry search';return}
    submit.textContent='Refresh results'
    const count=result.records.length
    const message=count?count+' unassigned issue'+(count===1?'':'s')+' · Checked '+fmt.format(new Date(result.checkedAt)):'No matching issues returned. Try another language or label.'
    summary.textContent=message+(result.partial?' Some results were unavailable.':'')
    board.replaceChildren(...result.records.map(issueCard))
  }finally{
    board.removeAttribute('aria-busy')
    for(const field of form.elements)field.disabled=false
  }
}
form.addEventListener('submit',event=>{event.preventDefault();refresh()})
form.addEventListener('change',refresh)
refresh()

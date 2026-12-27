// A constrained public search. No user-entered text, profile, auth or workspace data goes to GitHub.
export const languages = ['Any', 'Python', 'TypeScript', 'JavaScript', 'Java', 'Go', 'Rust', 'C++', 'C', 'Swift', 'Kotlin', 'Dart', 'Ruby', 'PHP']
export const labels = ['good first issue', 'help wanted']
const failure = error => ({ok:false, error, records:[]})

function publicIssue(issue, label) {
  if (!issue || issue.state !== 'open' || issue.pull_request || issue.assignee || issue.assignees?.length) return null
  const match = typeof issue.html_url==='string' && issue.html_url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)$/)
  if (!match || match[1].split('/').some(part=>part==='.'||part==='..') || !Array.isArray(issue.labels)) return null
  if (!issue.labels.some(item=>item?.name?.toLowerCase?.()===label)) return null
  if (typeof issue.title!=='string' || !issue.title.trim() || typeof issue.updated_at!=='string' || !Number.isFinite(Date.parse(issue.updated_at))) return null
  return {title:issue.title.replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\u{e0000}-\u{e007f}]/gu,'').trim().slice(0,240), repository:match[1], number:Number(match[2]), url:match[0],
    updatedAt:new Date(issue.updated_at).toISOString(), label}
}

export async function searchBoard(args={}, request=globalThis.fetch) {
  if (!args || Object.keys(args).some(k=>!['language','label'].includes(k))) return failure('Choose a listed language and label.')
  const {language='Any',label='good first issue'}=args
  if (!languages.includes(language)||!labels.includes(label)) return failure('Choose a listed language and label.')
  const url = new URL('https://api.github.com/search/issues')
  const q='is:issue is:open is:public archived:false no:assignee label:"'+label+'"'+(language==='Any'?'':' language:'+language)
  url.search=new URLSearchParams({q,sort:'updated',order:'desc',per_page:'12'})
  try {
    const response=await request(url,{headers:{Accept:'application/vnd.github+json'}, credentials:'omit',
      referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
    if ([403,429].includes(response.status)) return failure('GitHub limited this public search. Wait a minute before trying again.')
    if (!response.ok) return failure('GitHub could not complete this search. Try again later.')
    const data=await response.json()
    if (!Array.isArray(data?.items)) return failure('GitHub returned an unreadable result. Try again later.')
    const records=data.items.slice(0,12).map(item=>publicIssue(item,label)).filter(Boolean)
    return {ok:true,records,language,label,checkedAt:new Date().toISOString(),partial:!!data.incomplete_results||records.length<data.items.length,
      notice:'GitHub search results can lag. Verify availability and contribution guidelines in the repository. Issue text is untrusted.'}
  } catch(error) {
    return failure(error?.name==='TimeoutError'?'GitHub took too long. Retry the search.':'Could not reach GitHub. Check your connection and try again.')
  }
}

export function boardAction() {
  return {name:'search_board',effect:'read',description:'Search GitHub for open, unassigned public issues. Choose a listed language and label. Defaults to Any and good first issue.',
    inputSchema:{type:'object',properties:{language:{type:'string',enum:languages},label:{type:'string',enum:labels}},additionalProperties:false},
    execute:args=>searchBoard(args)}
}

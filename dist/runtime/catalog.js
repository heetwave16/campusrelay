// Credential destination is determined locally, never by a peer or model response.
export const google='https://generativelanguage.googleapis.com/v1beta/openai'
const us='https://api.otari.ai/api/v1', eu='https://eu.api.otari.ai/api/v1'
export function endpoint(key){
 if(/^(AIza|AQ\.)/.test(key))return google
 if(/^(?:otk|tk)_(?:v\d+_)?eu_/.test(key))return eu
 if(/^(?:otk|tk)_/.test(key))return us
 if(key.startsWith('sk-or-'))return 'https://openrouter.ai/api/v1'
 if(key.startsWith('sk-ant-'))return 'https://api.anthropic.com/v1'
 if(key.startsWith('gsk_'))return 'https://api.groq.com/openai/v1'
 if(key.startsWith('sk-'))return 'https://api.openai.com/v1'
 return ''
}
export function safeBase(value){
 const url=new URL(value)
 if(url.username||url.password||url.search||url.hash||
    !(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('Enter an HTTPS base URL without credentials or query parameters.')
 return url.href.replace(/\/+$/,'')
}
export const modelId=(id,base)=>base===google?String(id||'').replace(/^(models\/)+/,''):String(id||'')
export function models(doc,base){
 const rows=doc?.data??doc?.models??doc
 if(!Array.isArray(rows))return []
 const unique=new Map()
 for(const item of rows){
  if(!item)continue
  const id=modelId(typeof item==='string'?item:item.id||item.name,base)
  if(!id||id.length>200||/[\s<>]|embed|audio|tts|speech|moderation|imagen|image-gen|image-preview|realtime|whisper|dall-e|rerank|transcri|veo-|video|text-to-image/i.test(id))continue
  if(item.supportedGenerationMethods&&!item.supportedGenerationMethods.includes('generateContent'))continue
  if(item.architecture?.output_modalities&&!item.architecture.output_modalities.includes('text'))continue
  const caps=item.capabilities||{}
  const tools=item.supports_tool_calling??caps.tool_calling??caps.tools??item.supported_parameters?.includes('tools')
  const free=item.free===true||item.is_free===true||item.byok===true||item.byok_enabled===true||item.is_byok===true||item.source==='byok'||item.is_byok_attached===true||id.endsWith(':free')||
    [item.pricing?.prompt,item.pricing?.completion].every(x=>x===0||x==='0'||/^0\.0+$/.test(x))
  const score=(tools===true?100:tools===false?-100:0)+(/flash|mini|haiku|fast|instant|turbo/i.test(id)?30:0)+(/gemini|qwen|gpt|claude|llama/i.test(id)?10:0)-(/preview|experimental|thinking|reasoning/i.test(id)?8:0)
  if(!unique.has(id))unique.set(id,{id,free,score,tools})
 }
 return [...unique.values()].sort((a,b)=>b.score-a.score)
}
export async function discover(key,base,signal){
 base=safeBase(endpoint(key)||base)
 const anthropic=base==='https://api.anthropic.com/v1'
 const nativeGoogle=base===google
 const url=nativeGoogle?base.slice(0,-7)+'/models':base+'/models'
 const headers=nativeGoogle?{'x-goog-api-key':key}:anthropic?{'x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}:
  {Authorization:'Bearer '+key}
 const response=await fetch(url,{headers,signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})
 if(!response.ok)throw Error('HTTP '+response.status)
 return models(await response.json(),base)
}

import {writeFileSync} from 'node:fs'
export function cloudConfig(env){
 const url=env.SUPABASE_URL?.trim(),key=env.SUPABASE_PUBLISHABLE_KEY?.trim()
 if(!url&&!key)return {}
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Expected project URL and publishable Supabase key')
 return {url,key}
}
if(process.argv[1]?.endsWith('/cloud-config.mjs'))writeFileSync(new URL('../dist/cloud-config.json',import.meta.url),JSON.stringify(cloudConfig(process.env))+'\n')

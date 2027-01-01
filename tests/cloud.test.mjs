import test from 'node:test'
import assert from 'node:assert/strict'
import {cloudConfig} from '../tools/cloud-config.mjs'
test('only the project URL and publishable key can reach the client',()=>{
 const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',GROQ_API_KEY:'private'}
 assert.deepEqual(cloudConfig(env),{url:env.SUPABASE_URL,key:env.SUPABASE_PUBLISHABLE_KEY})
 assert.deepEqual(cloudConfig({}),{})
 for(const key of ['sb_secret_test','service_role','',undefined])assert.throws(()=>cloudConfig({...env,SUPABASE_PUBLISHABLE_KEY:key}))
 assert.throws(()=>cloudConfig({...env,SUPABASE_URL:'https://example.supabase.co.evil.test'}))
})

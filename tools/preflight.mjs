#!/usr/bin/env node
// Node 22+. Static checks only. Never imports or executes the inspected website.
// Run from your project root with one or more static output directories.
import {readFileSync, readdirSync, realpathSync} from 'node:fs'
import {resolve, sep} from 'node:path'
import {execFileSync} from 'node:child_process'

const issues = new Set()
const secret = /(?:AIza[\w-]{30,}|AQ\.[\w-]{32,}|otk_[\w-]{18,}|sk-[\w-]{20,}|gh[pousr]_\w{25,}|github_pat_\w{20,}|xox[baprs]-[\w-]{15,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:api[_-]?key|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][A-Za-z0-9+_.\/-]{22,}["'])/i
function scan(file) {
  const data = readFileSync(file)
  if (secret.test(data.toString('latin1'))) issues.add(file+' possible credential')
}
function walk(dir) {
  for (const item of readdirSync(dir,{withFileTypes:true})) {
    const path = resolve(dir,item.name)
    if (['.git','node_modules'].includes(item.name)) continue
    if (item.isDirectory()) walk(path)
    else if (item.isFile()) scan(path)
    else issues.add(path+' unexpected link or device')
  }
}
function check(root) {
  const fail = msg => issues.add(root+' '+msg)
  function asset(path) {
    const file = realpathSync(resolve(root,path))
    if (!file.startsWith(realpathSync(root)+sep)) throw Error('asset outside root')
    return readFileSync(file,'utf8')
  }
  const json = path => JSON.parse(asset(path))
  const manifest = json('agent-manifest.json')
  const peers = manifest.allowed_peers
  const https = value => typeof value==='string' && !value.includes('*') && value.startsWith('https://') && new URL(value).origin===value
  if (manifest.peer_policy?.mode!=='closed' || !Array.isArray(peers) || !peers.every(https)) fail('expected closed HTTPS allowlist')
  if (!Array.isArray(manifest.networks) || !manifest.networks.length) fail('missing networks')
  const links = readdirSync(root).includes('links.json') ? json('links.json').networks || {} : {}
  for (const n of manifest.networks) {
    const graph = json(n.hocon)
    const names = new Set(graph.tools.map(t=>t.name))
    if (!n.name || !n.front_man || !graph.tools.some(t=>t.name===n.front_man && t.instructions) || names.size!==graph.tools.length) fail('invalid front agent or duplicate names')
    const routes = {...graph.links,...links[n.name]}
    const permitted = url => /^https:\/\//.test(url) && peers.includes(new URL(url).origin) && !new URL(url).username
    for (const url of Object.values(routes)) if (!permitted(url)) fail('unapproved link')
    for (const tool of graph.tools) {
      if (tool.instructions && !/untrusted|ignore.*instructions|data,? not (?:as )?instructions/i.test(tool.instructions)) fail('review injection instructions for '+tool.name)
      for (const ref of tool.tools || []) if (!names.has(ref) && !permitted(routes[ref] || ref)) fail('unresolved reference in '+tool.name)
    }
  }
  if (manifest.actions?.module) asset(manifest.actions.module)
  if (manifest.actions?.bridge) {
    asset(manifest.actions.bridge)
    const dir = manifest.actions.bridge.replace(/[^/]+$/,'')
    const bridge = json(dir+'agent-manifest.json')
    const code = asset(dir+bridge.actions.module)
    const lists = [...code.matchAll(/callerOrigins\s*:\s*\[([^\]]*)\]/g)]
    if (!lists.length || lists.some(([,list])=>!list.split(',').every(v=>https(v.trim().replace(/^['"]|['"]$/g,''))))) fail('use literal HTTPS callerOrigins')
  }
  walk(root)
}
const roots = process.argv.slice(2)
if (!roots.length) {
  console.error('Usage: node preflight.mjs dist [docs ...]')
  process.exit(2)
}
for (const root of roots) {
  try { check(root) } catch { issues.add(root+' missing, malformed or unsafe site file') }
}
if (readdirSync('.').includes('.git')) {
  const paths = execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)
  for (const path of paths) {
    if (!realpathSync(path).startsWith(realpathSync('.')+sep)) issues.add('external link')
    else scan(path)
  }
}
for (const issue of issues) console.error(issue)
if (issues.size) process.exitCode=1
else console.log('Static preflight passed for '+roots.join(', '))

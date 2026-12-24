// Offline release guard. Avoid echoing matched values in CI.
// Scan tracked source (or an extracted source archive) and validate the pack index.
// Use --history after a local commit to inspect every reachable Git blob as well.
import {execFileSync} from 'node:child_process'
import {lstat,readFile,readdir,realpath} from 'node:fs/promises'
import {join,extname} from 'node:path'
import {root,loadIndex,verify,localPack} from '../lib/pack.mjs'

const flags=new Set(process.argv.slice(2))
if([...flags].some(f=>!['--history','--pack'].includes(f)))throw Error('Unknown audit option')
const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','ignore'],maxBuffer:32<<20})
const refuse=(where,what)=>{throw Error('Review required in '+where+' ('+what+'). Matched values suppressed.')}
const sources=new Set(['.js','.cjs','.mjs','.html','.svg','.css','.md','.py','.cpp','.rc','.ps1',
  '.txt','.yml','.yaml','.cmd','.sh','.json','.gitattributes','.gitignore','.jpg','.png','.gif','.ico','.glb'])
const binary=new Set(['.glb','.jpg','.gif','.png','.ico'])
const sensitive=/(?:^|\/)(?:private|backups?|tmp|references?|raw|credentials|sessions?|profiles?|evidence|\.env|\.git|node_modules|work|release|artifacts?)(?:\/|\.|$)/i
const patterns=[
  ['host path', /(?:[A-Za-z]:[\\/]+(?:Users|Workspace|Projects|Documents)[\\/]|\/(?:home|Users)\/[a-z\d_][^/\r\n]*\/|file:\/\/\/(?:[A-Za-z]:|home\/|Users\/))/i],
  ['authentication header',/\b(?:Authorization:\s*(?:Bearer|Basic)\s+|(?:Set-)?Cookie:\s*\w+=)[A-Za-z0-9/+=_-]{8,}/i],
  ['credential',/\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[a-zA-Z0-9_]{30,}|AKIA[A-Z\d]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{25,}|xox[baprs]-[\w-]{15,})\b/],
  ['secret assignment',/\b(?:password|auth_token|api[_-]?key|client_secret|sessionid)\s*["']?\s*[:=]\s*["'][A-Za-z0-9_+/=.-]{10,}["']/i],
  ['private key', /-----BEGIN (?:OPENSSH |EC |RSA |DSA )?PRIVATE KEY-----/],
  ['signed query',/[?&](?:access_token|api_key|x-amz-signature|x-goog-signature|signature|sessionid|jwt)=[^\s&]{6,}/i],
  ['linked credential',/https?:\/\/[^\/\s@]+:[^\/\s@]+@[^\/\s@]+/i]
]
function pathCheck(name,resource=false) {
  if (sensitive.test(name)||name.startsWith('/')||name.includes('\\')||name.includes('../'))refuse('file list','unexpected path')
  if(resource)return
  const ext=extname(name)||name
  if(!sources.has(ext)&&!['LICENSE','web/vendor/LICENSE'].includes(name))refuse('file list','unreviewed file type')
}
function scan(name,buf) {
  if(buf.length>10*1024*1024)refuse(name,'over 10 MiB in source')
  const type=extname(name)
  if(binary.has(type) && type!=='.glb')return
  if(type==='.glb'){
    if(buf.toString('ascii',0,4)!=='glTF'||buf.readUInt32LE(8)!==buf.length)refuse(name,'invalid GLB')
    const json=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
    if(json.images?.length||json.buffers?.some(b=>b.uri))refuse(name,'external data in sample')
    buf=Buffer.from(JSON.stringify(json))
  }
  const text=buf.toString()
  for(const [label,re] of patterns)if(re.test(text))refuse(name,label)
}

const ignored=new Set(['.git','work','content','results','dist','.ruff_cache','.venv','node_modules','.cache','out','__pycache__'])
const paths=[]
async function walk(base=''){
  for(const d of await readdir(join(root,base),{withFileTypes:true})){
    if(ignored.has(d.name))continue
    const name=base+d.name
    if(d.isSymbolicLink())refuse('file list','link')
    if(d.isDirectory())await walk(name+'/')
    else paths.push(name)
  }
}
await walk()
const real=await realpath(root)
for(const name of paths){
  pathCheck(name)
  const file=join(real,name)
  if(!(await lstat(file)).isFile()||await realpath(file)!==file)refuse(name,'redirected path')
  scan(name,await readFile(file))
}
const index=await loadIndex()
for(const key of index.files.keys())pathCheck(key,true)
const app=(await readFile(join(root,'desktop/runtime-files.txt'),'utf8')).trim().split(/\r?\n/)
if(app.join('\n')!==paths.filter(p=>p.startsWith('web/')).sort().join('\n'))refuse('web','runtime allowlist mismatch')
console.log(paths.length+' source files. '+index.entries.length+' indexed campus keys. Runtime allowlist matches.')
if(flags.has('--pack')){
  await verify(localPack(index),index)
  console.log('Pack contents match the approved hashes.')
}
if(flags.has('--history')){
  const seen=new Set()
  const commits=git('rev-list','--all').toString().trim().split('\n').filter(Boolean)
  if(!commits.length)refuse('history','no commits')
  for(const id of commits){
    scan('commit metadata',git('cat-file','commit',id))
    const list=git('ls-tree','-rz',id).toString().split('\0').filter(Boolean)
    for(const row of list){
      const [head,name]=row.split('\t')
      const [mode,type,hash]=head.split(' ')
      pathCheck(name)
      if(type!=='blob'||!/^100(?:644|755)$/.test(mode))refuse('history','unexpected file mode')
      if(!seen.has(hash)){
        if(Number(git('cat-file','-s',hash))>10*1024*1024)refuse(name,'large object')
        scan(name,git('cat-file','blob',hash))
        seen.add(hash)
      }
    }
  }
  console.log(commits.length+' commits and '+seen.size+' distinct blobs scanned.')
}

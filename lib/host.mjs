// Small loopback-only host. A request maps either to a reviewed web file
// or to a bounded slice of the release archive. No working-tree fallback.
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {lstat, readdir, realpath, readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {pipeline} from 'node:stream'
import {join, extname} from 'node:path'
import {root, loadIndex, localPack, inspect, isKey} from './pack.mjs'

const mime = {
  '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.html':'text/html; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.glb':'model/gltf-binary',
  '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.txt':'text/plain; charset=utf-8'
}

export function byteRange(header, n) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || !(match[1] || match[2])) return null
  const first = match[1] ? Number(match[1]) : Math.max(0, n - Number(match[2]))
  const last = !match[1] || !match[2] ? n - 1 : Math.min(n - 1, Number(match[2]))
  return first <= last && first < n ? [first, last] : null
}

async function webFiles(base) {
  const files = new Map()
  async function visit(rel) {
    for (const d of await readdir(join(base, rel), {withFileTypes:true})) {
      const key = rel + d.name
      if (d.isSymbolicLink() || !isKey(key)) continue
      if (d.isDirectory() && /^(?:vendor|sample)(?:\/|$)/.test(key)) await visit(key + '/')
      else if (d.isFile() && (/\.(js|html|css|svg)$/.test(key) || ['phenology.txt','vendor/LICENSE','sample/gate.glb','sample/maple.glb','sample/study.json'].includes(key))) {
        files.set(key,join(base,key))
      }
    }
  }
  await visit('')
  return files
}

async function policy(web) {
  const hashes = new Set()
  for (const [key,path] of web) if (key.endsWith('.html')) {
    const html = await readFile(path,'utf8')
    for (const [,map] of html.matchAll(/<script type="importmap">([^<]+)<\/script>/g)) {
      hashes.add("'sha256-" + createHash('sha256').update(map.replaceAll('\r\n','\n')).digest('base64') + "'")
    }
  }
  return [
    "default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    "script-src 'self' 'wasm-unsafe-eval' " + [...hashes].join(' '), "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:", "img-src 'self' data: blob:", "media-src 'self' blob:", "connect-src 'self' blob: data:"
  ].join('; ')
}

export async function serve({port = 0, sample = false, loose, index: given, pack: source, webRoot = join(root,'web')} = {}) {
  const web = await webFiles(webRoot)
  const index = sample ? null : given || await loadIndex()
  const pack = sample ? null : source || localPack(index)
  if (loose) loose = await realpath(loose)
  if (!loose && !sample) {
    try { await inspect(pack,index) }
    catch (e) { if (e.code !== 'ENOENT') throw e
      throw Error('Missing content/' + index.file + '. Run npm run assets -- --from <path-to-pack> or npm run sample.')
    }
  }
  const csp = await policy(web)
  let authority
  async function route(req,res) {
    const fail = (status,headers={}) => {res.writeHead(status,headers);res.end()}
    if (req.headers.host !== authority) return fail(403)
    if (!['HEAD','GET'].includes(req.method)) return fail(405, {Allow:'GET, HEAD'})
    if (!req.url.startsWith('/')) return fail(400)
    let key
    try { key = decodeURIComponent(req.url.split('?')[0].slice(1)) } catch { return fail(400) }
    if (!key) key = sample ? 'sample/index.html' : 'index.html'
    if (key === 'sample/') key = 'sample/index.html'
    if (!isKey(key)) return fail(404)
    const asset = key.startsWith('assets/') && index?.files.get(key.slice(7))
    let path, offset = 0, n
    if (asset && !loose) {
      path = pack
      offset = asset.offset
      n = asset.bytes
    } else {
      path = asset && loose ? join(loose, key.slice(7)) : web.get(key)
      if (!path) return fail(404)
      const st = await lstat(path)
      if (!st.isFile() || (asset && await realpath(path) !== path)) return fail(404)
      n = st.size
    }
    const type = mime[extname(key)] || 'application/octet-stream'
    const headers = {
      'Content-Type': type, 'Cache-Control': asset && !loose ? 'private, max-age=3600' : 'no-store',
      'Content-Security-Policy':csp, 'Cross-Origin-Resource-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
    }
    let first = 0, last = n-1, status = 200
    if (type.startsWith('audio/')) {
      headers['Accept-Ranges'] = 'bytes'
      if (req.headers.range) {
        const pair = byteRange(req.headers.range, n)
        if (!pair) return fail(416,{'Content-Range':'bytes */' + n})
        first = pair[0]
        last = pair[1]
        status = 206
        headers['Content-Range'] = 'bytes ' + first + '-' + last + '/' + n
      }
    }
    headers['Content-Length'] = last - first + 1
    res.writeHead(status, headers)
    if (req.method === 'HEAD' || !n) return res.end()
    const stream = createReadStream(path,{start:offset + first, end:offset + last, highWaterMark:128 * 1024})
    pipeline(stream,res,err => {if (err && !res.destroyed) res.destroy()})
  }
  const server = createServer((req,res) => route(req,res).catch(e=>{
    if (res.headersSent) return res.destroy()
    res.writeHead(e.code === 'ENOENT' ? 404 : 500)
    res.end()
  }))
  await new Promise((ok,fail)=>{
    server.once('error',fail)
    server.listen(port,'127.0.0.1',()=>{server.off('error',fail);ok()})
  })
  authority = '127.0.0.1:' + server.address().port
  return {
    url:'http://' + authority + (sample ? '/sample/' : '/'),
    close() {return new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
  }
}

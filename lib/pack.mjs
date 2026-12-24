// A pack is an ASCII signature followed by unchanged files in lexical order.
// Offsets are implicit. The index and the app can evolve without re-encoding a texture.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, readFile, lstat, realpath, unlink, link } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const lockPath = join(root, 'campus.lock.json')
export const header = Buffer.from('OCTOBER AT BRANDEIS\nCAMPUS PACK 1\n')
export const allowed = /\.(?:glb|bin|gz|f16|json|webp|png|jpg|mp3|ogg)$/
export const isKey = key => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/.test(key)
  && !key.includes('..') && !/(?:^|\/)(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|\/|$)/i.test(key)
  && key.split('/').every(p => !p.endsWith('.'))
const isSha = s => /^[0-9a-f]{64}$/.test(s)

export function indexPack(spec) {
  if (spec.format !== 1 || !/^october-campus-[\d.]+\.pak$/.test(spec.file)
    || !isSha(spec.sha256) || !Array.isArray(spec.entries) || !spec.entries.length)
    throw Error('Invalid or unsupported campus index')
  const files = new Map(), names = new Set()
  let offset = header.length, last = ''
  for (const [key, bytes, sha256] of spec.entries) {
    if (!isKey(key) || !allowed.test(key) || key <= last || names.has(key.toLowerCase())
      || !Number.isSafeInteger(bytes) || bytes < 1 || !isSha(sha256))
      throw Error('Invalid campus entry ' + key)
    names.add(key.toLowerCase())
    files.set(key, {offset, bytes, sha256})
    offset += bytes
    last = key
  }
  if (offset !== spec.bytes || !Number.isSafeInteger(offset)) throw Error('Inconsistent pack size')
  return {...spec, files}
}

export async function loadIndex(file = lockPath) {
  return indexPack(JSON.parse(await readFile(file, 'utf8')))
}

export const localPack = index => join(root, 'content', index.file)
export async function inspect(file, index) {
  const info = await lstat(file)
  if (!info.isFile() || info.size !== index.bytes) throw Error('Wrong pack size. Run npm run verify.')
  const handle = await open(file, 'r')
  try {
    const buf = Buffer.alloc(header.length)
    await handle.read(buf, 0, buf.length, 0)
    if (!buf.equals(header)) throw Error('Unknown pack format')
  } finally { await handle.close() }
}

// A single sequential pass checks both the whole archive and the exact failing path.
export async function verify(file, index) {
  await inspect(file, index)
  const whole = createHash('sha256')
  let part = createHash('sha256'), i = 0, pos = -header.length
  for await (const chunk of createReadStream(file, {highWaterMark: 1048576})) {
    whole.update(chunk)
    let start = Math.max(0, -pos)
    pos += start
    while (start < chunk.length) {
      const [key, length, expected] = index.entries[i]
      const n = Math.min(length - pos, chunk.length - start)
      part.update(chunk.subarray(start, start + n))
      start += n
      pos += n
      if (pos === length) {
        if (part.digest('hex') !== expected) throw Error('Damaged resource: ' + key)
        pos = 0
        part = createHash('sha256')
        ++i
      }
    }
  }
  if (i !== index.entries.length || whole.digest('hex') !== index.sha256) throw Error('Pack checksum mismatch')
  return i
}

// Build only from the explicitly listed paths. Reject linked source trees, extra
// data and path aliases. A failure never replaces an already reviewed pack.
export async function assemble(directory, destination, keys, name) {
  const entries = [], sha = createHash('sha256')
  const base = await realpath(directory)
  let bytes = 0
  const file = await open(destination, 'wx')
  async function put(data) {
    await file.writeFile(data)
    bytes += data.length
    sha.update(data)
  }
  try {
    await put(header)
    for (const key of [...keys].sort()) {
      if (!isKey(key) || !allowed.test(key)) throw Error('Invalid resource path')
      const path = resolve(base, key)
      if (await realpath(path) !== path || !(await lstat(path)).isFile()) throw Error('Expected a regular file ' + key)
      const data = await readFile(path)
      entries.push([key, data.length, createHash('sha256').update(data).digest('hex')])
      await put(data)
    }
    await file.sync()
    const spec = {format: 1, file: name, bytes, sha256: sha.digest('hex'), entries}
    indexPack(spec)
    return spec
  } catch (error) {
    await file.close()
    await unlink(destination)
    throw error
  } finally { await file.close() }
}

export async function unpack(file, index, directory) {
  await verify(file, index)
  await mkdir(directory)
  const input = await open(file, 'r')
  // Reuse one read buffer. One ReadStream per slice leaves a close listener
  // on the shared FileHandle until the entire archive has been extracted.
  const buffer = Buffer.allocUnsafe(1024 * 1024)
  try {
    for (const [key, rec] of index.files) {
      const dest = join(directory, key)
      await mkdir(dirname(dest), {recursive:true})
      const out = await open(dest, 'wx')
      try {
        let pos = 0
        while (pos < rec.bytes) {
          const length = Math.min(buffer.length, rec.bytes - pos)
          const {bytesRead} = await input.read(buffer, 0, length, rec.offset + pos)
          if (!bytesRead) throw Error('Unexpected end of pack at ' + key)
          await out.writeFile(buffer.subarray(0, bytesRead))
          pos += bytesRead
        }
      } finally { await out.close() }
    }
  } finally { await input.close() }
}

// A hard link publishes a completed temporary download without overwriting an
// existing destination. Both names are on the same volume, for only this instant.
export async function publish(temp, file) {
  await link(temp, file)
  await unlink(temp)
}

// Resuming is an optimization only. Content is always checked against the local
// release index before it gets a playable name.
import {open, mkdir, lstat, unlink} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {verify, publish} from './pack.mjs'

async function statOrNull(file) {
  try { return await lstat(file) }
  catch (e) { if (e.code === 'ENOENT') return null; throw e }
}

export async function install(source, dest, index, log = () => {}) {
  if (await statOrNull(dest)) {
    await verify(dest, index)
    log('Already installed and verified.')
    return
  }
  if (!source) throw Error('Supply --from followed by the release .pak file or URL, or set a public GitHub origin.')
  await mkdir(dirname(dest), {recursive: true})
  const partial = dest + '.part'
  const old = await statOrNull(partial)
  if (old && (!old.isFile() || old.nlink !== 1 || old.size > index.bytes))
    throw Error('Unexpected partial file. Check ' + partial)
  let start = old?.size ?? 0
  const remote = /^https?:\/\//i.test(source)
  const read = async () => {
    if (!remote) {
      const path = resolve(source)
      if (path === resolve(partial)) throw Error('Select the original .pak file')
      const st = await lstat(path)
      if (!st.isFile() || st.size !== index.bytes) throw Error('Source has the wrong size')
      return createReadStream(path, {start})
    }
    const url = new URL(source)
    if (url.username || url.password || (url.protocol !== 'https:' && url.hostname !== '127.0.0.1'))
      throw Error('Use an HTTPS release URL without credentials')
    const headers = {'Accept-Encoding':'identity'}
    if (start) headers.Range = 'bytes=' + start + '-'
    const response = await fetch(url, {headers, redirect:'follow'})
    if (url.protocol === 'https:' && !response.url.startsWith('https:')) throw Error('Insecure redirect')
    if (response.status === 200) start = 0
    else if (response.status !== 206 || response.headers.get('content-range') !==
      'bytes ' + start + '-' + (index.bytes - 1) + '/' + index.bytes) {
      await response.body?.cancel()
      throw Error('Unexpected status or range (' + response.status + ')')
    }
    return response.body
  }
  if (start !== index.bytes) {
    const stream = await read()
    log('Reading from byte ' + start + ' of ' + index.bytes)
    const out = await open(partial, old ? 'r+' : 'wx')
    try {
      const st = await out.stat()
      if (!st.isFile() || st.nlink !== 1 || (old && st.ino !== old.ino)) throw Error('Partial file changed')
      if (!start) await out.truncate(0)
      let offset = start, next = start + (64 << 20)
      for await (const chunk of stream) {
        if (offset + chunk.length > index.bytes) throw Error('Data exceeds expected length')
        for (let pos = 0; pos < chunk.length;) {
          const {bytesWritten} = await out.write(chunk, pos, chunk.length - pos, offset)
          if (!bytesWritten) throw Error('Incomplete disk write')
          pos += bytesWritten
          offset += bytesWritten
        }
        if (offset >= next) {log(Math.floor(100 * offset / index.bytes) + '%'); next = offset + (64 << 20)}
      }
      if (offset !== index.bytes) throw Error('Transfer interrupted. Repeat the command to resume.')
      await out.sync()
    } finally { await out.close() }
  }
  try { await verify(partial, index) }
  catch (err) {
    // Retaining a complete but corrupt partial would defeat retries.
    if (/^Damaged resource|^Pack checksum|^Unknown pack/.test(err.message)) await unlink(partial)
    throw err
  }
  await publish(partial, dest)
  log('Verified ' + index.files.size + ' resources.')
}

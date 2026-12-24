import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { loadIndex, localPack, root, verify, unpack, assemble } from '../lib/pack.mjs'
import { install } from '../lib/acquire.mjs'

function origin() {
  let remote
  try {
    remote = execFileSync('git', ['remote','get-url','origin'], {cwd:root, encoding:'utf8', stdio:['ignore','pipe','ignore']}).trim()
  } catch { return }
  return remote.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i)?.[1]
}

async function run([cmd, ...args]) {
  const index = await loadIndex()
  const file = localPack(index)
  if (cmd === 'install') {
    if (args.length && (args[0] !== '--from' || args.length !== 2)) throw Error('Expected --from followed by one .pak path or HTTPS URL')
    let source = args[1]
    if (!source && !existsSync(file)) {
      const repo = origin()
      const {version} = JSON.parse(await readFile(join(root,'package.json'),'utf8'))
      if (repo) source = 'https://github.com/' + repo + '/releases/download/v' + version + '/' + index.file
    }
    await install(source, file, index, console.log)
  } else if (cmd === 'verify') {
    const count = await verify(args[0] || file, index)
    console.log(count + ' resources OK. SHA-256 ' + index.sha256)
  } else if (cmd === 'unpack') {
    const path = args[0] ? resolve(args[0]) : join(root, 'work','assets')
    const {mkdir} = await import('node:fs/promises')
    await mkdir(join(path, '..'), {recursive:true})
    await unpack(file, index, path)
    console.log('Unpacked into a new directory. Preview with node tools/serve.mjs --loose "' + path + '"')
  } else if (cmd === 'repack' && args.length === 2) {
    const pack = await assemble(args[0], args[1], index.files.keys(), index.file)
    if (pack.sha256 !== index.sha256) throw Error('Repacked data differs from the pinned release. No index was updated.')
    console.log('Bit-exact pack rebuilt.')
  } else throw Error('Expected install, verify, unpack or repack. See docs/assets.md.')
}
run(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1 })

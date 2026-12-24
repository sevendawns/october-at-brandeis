import test from 'node:test'
import assert from 'node:assert/strict'
import {readdir, readFile, stat} from 'node:fs/promises'
import {join, posix} from 'node:path'
import {root, loadIndex} from '../lib/pack.mjs'
import {serve} from '../lib/host.mjs'

const read = name => readFile(join(root,name),'utf8')

test('the workshop opens without a campus pack or network service', async t => {
  const host = await serve({sample:true})
  t.after(() => host.close())
  const document = await fetch(host.url)
  assert.equal(document.status,200)
  assert.match(await document.text(),/The missing/)
  for (const name of ['study.js','study.css','study.json','gate.glb','maple.glb']) {
    const r = await fetch(new URL(name,host.url))
    assert.equal(r.status,200,name)
    const data = Buffer.from(await r.arrayBuffer())
    if (name.endsWith('.glb')) {
      assert.equal(data.toString('ascii',0,4),'glTF')
      assert.equal(data.readUInt32LE(8),data.length)
    }
    if (name.endsWith('.json')) {
      const {fit} = JSON.parse(data)
      assert.equal(fit.count,26)
      assert.ok(fit.cone[2] > fit.highest && !fit.boundHit)
    }
  }
  const absent = await fetch(new URL('/assets/scene.json',host.url))
  assert.equal(absent.status,404)
  await absent.arrayBuffer()
})

test('player, UI and documentation name the same distribution', async () => {
  const project = JSON.parse(await read('package.json'))
  const locked = JSON.parse(await read('package-lock.json'))
  const index = await loadIndex()
  assert.equal(project.version,locked.version)
  assert.equal(project.version,locked.packages[''].version)
  assert.equal(project.license,'MIT')
  assert.ok((await read('desktop/launcher.rc')).includes(project.version))
  for (const name of ['README.md','README.zh-CN.md']) {
    const text = await read(name)
    for (const suffix of ['windows-x64.zip','web.zip']) {
      assert.ok(text.includes([project.name,project.version,suffix].join('-')),name)
    }
    assert.ok(text.includes(index.file),name)
  }
  assert.ok((await read('docs/assets.md')).includes(index.sha256))
})

test('relative documentation links exist with exact filename case', async () => {
  const directory = new Map()
  async function names(rel) {
    if (!directory.has(rel)) directory.set(rel,await readdir(join(root,rel)))
    return directory.get(rel)
  }
  for (const dir of ['','docs','pipeline','.github']) {
    for (const file of (await names(dir)).filter(k=>k.endsWith('.md'))) {
      const path = posix.join(dir,file)
      for (const [,href] of (await read(path)).matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|#)/i.test(href)) continue
        const target = posix.normalize(posix.join(dir,decodeURIComponent(href.split('#')[0])))
        assert.ok(!target.startsWith('..') && !target.startsWith('/'),path)
        let base = ''
        for (const part of target.split('/').filter(Boolean)) {
          assert.ok((await names(base)).includes(part),path+' → '+href)
          base = posix.join(base,part)
        }
        await stat(join(root,base))
      }
    }
  }
})

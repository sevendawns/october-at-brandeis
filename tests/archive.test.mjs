import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises'
import {indexPack, assemble, verify, unpack, loadIndex, header, isKey} from '../lib/pack.mjs'
import {install} from '../lib/acquire.mjs'
import {serve,byteRange} from '../lib/host.mjs'

async function fixture(t) {
  const dir=await mkdtemp(join(tmpdir(),'october-fixture-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const input=join(dir,'tree'), name='october-campus-1.pak', pack=join(dir,name)
  await mkdir(join(input,'audio'),{recursive:true})
  const nodes = {'audio/test.ogg':Buffer.from('abcdefgh'), 'surface.bin':Buffer.alloc(1048577,0x34), 'world.json':Buffer.from('{}')}
  for (const [key,data] of Object.entries(nodes)) await writeFile(join(input,key),data)
  const spec=await assemble(input,pack,Object.keys(nodes).reverse(),name)
  return {dir,input,nodes,index:indexPack(spec),spec,pack,data:await readFile(pack)}
}

test('public release metadata has exact bounds, even without downloading the artwork',async()=>{
  const index=await loadIndex()
  assert.equal(index.files.size,1195)
  assert.equal(index.files.get('atlas/campus.webp').offset,header.length)
  assert.equal(index.bytes,1406260174)
  assert.ok(index.files.has('winter/field.bin'))
  assert.ok(index.files.has('geo/castle.glb'))
})
test('paths and names cannot alias app files or leave the archive',async t=>{
  for(const path of ['/foo','dir/../x','NUL.txt','AUX','a\\b','a%20b','c:x','abc/','a//x','b:/a','ab.']) assert.equal(isKey(path),false)
  const {spec}=await fixture(t)
  for(const entry of [['../b.json',3,'f'.repeat(64)],['first.js',3,'a'.repeat(64)],['abc.json',-1,'x']])
    assert.throws(()=>indexPack({...spec,entries:[entry]}))
  assert.throws(()=>indexPack({...spec,entries:spec.entries.concat(spec.entries)}))
})
test('pack, split across chunks, extract and rebuild without changes',async t=>{
  const {dir,nodes,index,pack,data}=await fixture(t)
  assert.equal(await verify(pack,index),3)
  const restored=join(dir,'restored')
  await unpack(pack,index,restored)
  for(const [k,b] of Object.entries(nodes)) assert.deepEqual(await readFile(join(restored,k)),b)
  await assert.rejects(unpack(pack,index,restored),/EEXIST/)
  const spec=await assemble(restored,join(dir,'second.pak'),index.files.keys(),index.file)
  assert.equal(spec.sha256,index.sha256)
  data[data.length-1]^=1
  await writeFile(pack,data)
  await assert.rejects(verify(pack,index),/world.json/)
})
test('many slices share a bounded reader without retaining stream listeners',async t=>{
  const {dir,input,spec}=await fixture(t)
  const keys=Array.from({length:24},(_,i)=>'tile-'+i+'.bin')
  for(const [i,key] of keys.entries()) await writeFile(join(input,key),Buffer.alloc(3+i,i))
  const pack=join(dir,'tiles.pak')
  const index=indexPack(await assemble(input,pack,keys,spec.file))
  const output=join(dir,'tiles')
  const warnings=[]
  function collect(warning) {
    if(warning.name==='MaxListenersExceededWarning')warnings.push(warning.name)
  }
  process.on('warning',collect)
  try {await unpack(pack,index,output)}
  finally {process.off('warning',collect)}
  assert.deepEqual(warnings,[])
  for(const key of keys)assert.deepEqual(await readFile(join(output,key)),await readFile(join(input,key)))
})

test('local install, partial HTTP resume, ignored Range, interrupted input and corrupt data',async t=>{
  const {dir,index,pack,data}=await fixture(t)
  const d=join(dir,'local.pak')
  await install(pack,d,index)
  assert.deepEqual(await readFile(d),data)
  await install(null,d,index)
  const used=[]
  const remote=createServer((req,res)=>{
    used.push(req.headers.range)
    if(req.url==='/ok') {
      res.writeHead(206,{'Content-Range':'bytes 547-'+(data.length-1)+'/'+data.length})
      return res.end(data.subarray(547))
    }
    if(req.url==='/bad') {res.writeHead(206,{'Content-Range':'bytes 1-8/9'});return res.end('x')}
    if(req.url==='/interrupted') return res.end(data.subarray(0,40))
    if(req.url==='/corrupt') {const b=Buffer.from(data);b[45]^=1;return res.end(b)}
    return res.end(data)
  })
  await new Promise(resolve=>remote.listen(0,'127.0.0.1',resolve))
  t.after(()=>{remote.close();remote.closeAllConnections()})
  const base='http://127.0.0.1:'+remote.address().port+'/'
  for(const mode of ['ok','ignored','bad']) {
    const target=join(dir,mode+'.pak')
    await writeFile(target+'.part',data.subarray(0,547))
    if(mode==='bad') await assert.rejects(install(base+mode,target,index),/range/)
    else {
      await install(base+mode,target,index)
      assert.deepEqual(await readFile(target),data)
    }
  }
  assert.deepEqual(used,['bytes=547-','bytes=547-','bytes=547-'])
  for(const why of ['interrupted','corrupt']) {
    const dest=join(dir,why)
    await assert.rejects(install(base+why,dest,index),/Damaged|interrupted/)
    await assert.rejects(readFile(dest),/ENOENT/)
  }
})
test('server exposes exact byte ranges of audio and no adjacent content',async t=>{
  const {index,pack,input}=await fixture(t)
  assert.deepEqual(byteRange('bytes=1-',8),[1,7])
  assert.deepEqual(byteRange('bytes=-3',8),[5,7])
  for(const h of ['bytes=-0','bytes=8-','bytes=6-2','bytes=0-1,3-4','bytes=-'])assert.equal(byteRange(h,8),null)
  for(const options of [{pack},{loose:input}]){
    const site=await serve({index,...options})
    try {
      const audio=site.url+'assets/audio/test.ogg'
      const range=await fetch(audio,{headers:{Range:'bytes=2-5'}})
      assert.equal(range.status,206)
      assert.equal(range.headers.get('content-range'),'bytes 2-5/8')
      assert.equal(await range.text(),'cdef')
      assert.equal((await fetch(audio,{headers:{Range:'bytes=99-'}})).status,416)
      assert.equal((await fetch(audio,{method:'HEAD'})).headers.get('content-length'),'8')
      assert.equal((await fetch(audio,{method:'POST'})).status,405)
      assert.equal(await (await fetch(site.url+'assets/world.json')).text(),'{}')
      for(const k of ['package.json','campus.lock.json','assets/%2e%2e%2fpackage.json','assets/unlisted.jpg','tools/serve.mjs','.git/config'])
        assert.equal((await fetch(site.url+k)).status,404)
    } finally {await site.close()}
  }
})

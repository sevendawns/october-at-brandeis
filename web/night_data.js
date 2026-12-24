// A single-use worker keeps the inflate stream and its 174 MiB allocation
// off the walking thread. The resulting storage is transferred, not copied.
async function open(){
 const start=performance.now()
 const r=await fetch('assets/winter/field.bin')
 if(!r.ok)throw Error('无法读取夜间光照')
 const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const entry=performance.getEntriesByName(r.url).at(-1)
 postMessage({data,bytes:entry?.decodedBodySize,ms:performance.now()-start},[data])
}
open().catch(e=>postMessage({error:e.message}))

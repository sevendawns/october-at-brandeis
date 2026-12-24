import {MeshoptDecoder} from './vendor/libs/meshopt_decoder.module.js'
// Only the project's local survey GLBs. Keep the original glTF scene
// parser, accessors, userData and material names. Decompress directly
// into transferable view buffers, with no GL objects on this thread.
export async function surveyView(buffer){
 const src=new DataView(buffer)
 if(src.getUint32(0,true)!==0x46546c67||src.getUint32(4,true)!==2||
  src.getUint32(8,true)!==buffer.byteLength||src.getUint32(16,true)!==0x4e4f534a)throw Error('Invalid survey GLB')
 const length=src.getUint32(12,true),start=20+length
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)))
 if(json.images?.length||!json.bufferViews?.length||src.getUint32(start+4,true)!==0x004e4942)throw Error('Not a survey packet')
 const total=src.getUint32(start,true),base=start+8
 if(base+total!==buffer.byteLength)throw Error('Incomplete survey data')
 await MeshoptDecoder.ready
 const views=json.bufferViews.map(v=>{
  const ext=v.extensions?.EXT_meshopt_compression
  if(!ext||ext.buffer!==0||ext.count*ext.byteStride!==v.byteLength)throw Error('Unsupported survey view')
  const bytes=new Uint8Array(buffer,base+(ext.byteOffset||0),ext.byteLength)
  const decoded=new Uint8Array(v.byteLength)
  MeshoptDecoder.decodeGltfBuffer(decoded,ext.count,ext.byteStride,bytes,ext.mode,ext.filter)
  return decoded.buffer
 })
 return {json,views}
}

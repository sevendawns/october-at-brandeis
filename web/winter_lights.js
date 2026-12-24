// Local additions to the baked field share its existing lamp directory.
// Both the shadow depth and the light positions are in world space.
export async function readEntrance(request){
 const response=await request('entrance.bin')
 const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const [magic,count]=new Uint32Array(data,0,2)
 if(magic!==0x45544147||count!==2||data.byteLength!==8+count*(64+32768))throw Error('学园石地灯数据不匹配')
 return {lamps:new Float32Array(data,8,16*count),maps:new Uint8Array(data,8+64*count)}
}

// The static bake packs two shadow distances into RG and BA at each
// texel. Reuse the free slots on the last plate, including a possible
// odd first ID. Leave rooms and existing distance pairs untouched.
export function fitLights(groups,meta,sheet,table){
 const count=groups.reduce((n,g)=>n+g.lamps.length/16,0)
 const lamps=new Float32Array(count*16)
 const shadows=[]
 for(const g of groups){
  const n=g.lamps.length/16
  if(!Number.isInteger(n)||g.maps.length!==n*32768)throw Error('冬夜光源与阴影数量不符')
  lamps.set(g.lamps,shadows.length*16)
  for(let i=0;i<n;i++)shadows.push(g.maps.subarray(i*32768,(i+1)*32768))
 }
 const base=meta.emitters
 const shadowPage=25
 if(!Number.isInteger(base)||base+count>(meta.rooms-shadowPage)*128)throw Error('冬夜阴影图集没有空位')
 const pixels=sheet.image.data
 const old=table.image.data,changed=new Map()
 for(let j=0;j<count;j++){
  const id=base+j,pair=id>>1
  const page=shadowPage+(pair>>6),x0=(pair&7)*128,y0=((pair>>3)&7)*128
  const origin=((page*1024+y0)*1024+x0)*4+2*(id&1)
  const map=shadows[j]
  let src=0
  for(let y=0;y<128;y++){
   let to=origin+y*4096
   for(let x=0;x<128;x++){
    pixels[to]=map[src++];pixels[to+1]=map[src++];to+=4
   }
  }
  // Same four-metre grid as cluster() in nocturne.js.
  const x=lamps[j*16]+480,z=lamps[j*16+2]+400,r=lamps[j*16+3]
  for(let v=Math.floor((z-r)/4);v<=(z+r)/4;v++)for(let u=Math.floor((x-r)/4);u<=(x+r)/4;u++){
   const dx=Math.max(0,Math.abs(x-4*u-2)-2)
   const dz=Math.max(0,Math.abs(z-4*v-2)-2)
   if(dx*dx+dz*dz>r*r||u<0||v<0||u>=336||v>=320)continue
   const cell=4*(v*336+u)
   if(!changed.has(cell))changed.set(cell,Array.from(old.subarray(old[cell],old[cell]+old[cell+1])))
   changed.get(cell).push(id)
  }
 }
 // Absolute profile and room addresses stay where they are. Rebase only
 // the short lamp directory and append replacement lists for touched cells.
 let tail=old.length+(base+count)*16,size=tail
 for(const ids of changed.values())size+=ids.length
 const data=new Float32Array(Math.ceil(size/4096)*4096)
 data.set(old)
 data.set(old.subarray(meta.offset*4,meta.offset*4+base*16),old.length)
 data.set(lamps,old.length+base*16)
 for(const [cell,ids] of changed){
  data[cell]=tail;data[cell+1]=ids.length;data.set(ids,tail)
  tail+=ids.length
 }
 table.image.data=data
 table.image.height=data.length/4096
 return {...meta,offset:old.length/4,rows:table.image.height,emitters:base+count}
}

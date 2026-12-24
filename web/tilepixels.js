// Lossless path for project-owned 8-bit noninterlaced RGB/RGBA terrain PNGs.
// The alpha of a road mask stores material information. Passing these through a
// canvas or colour converting image decoder erases colours where A=0.
function paeth(a,b,c){
 const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-c-c)
 return x<=y&&x<=z?a:y<=z?b:c
}
async function unpack(url,[w,h]){
 const res=await fetch(url)
 if(!res.ok)throw Error('fetch '+url)
 const a=new Uint8Array(await res.arrayBuffer())
 const v=new DataView(a.buffer)
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(12)!==0x49484452||
  v.getUint32(16)!==w||v.getUint32(20)!==h||a[24]!==8||![2,6].includes(a[25])||
  a[26]||a[27]||a[28]||w>8192||h>4096)throw Error('chart '+url)
 const n=a[25]===2?3:4
 let parts=[]
 for(let i=8;i+12<=a.length;){
  const len=v.getUint32(i),tag=v.getUint32(i+4)
  if(i+12+len>a.length)throw Error('IDAT')
  if(tag===0x49444154)parts.push(a.subarray(i+8,i+8+len))
  if(tag===0x49454e44)break
  i+=12+len
 }
 const stream=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))
 const raw=new Uint8Array(await new Response(stream).arrayBuffer())
 const stride=w*n+1
 if(raw.length!==stride*h)throw Error('scanlines')
 const dest=new Uint8Array(w*h*4)
 let p=0
 for(let row=0;row<h;row++){
  const first=row*stride+1,end=first+stride-1
  const above=row?stride:0
  const method=raw[first-1]
  if(method===1||(!row&&method===4)){
   for(let i=first+n;i<end;i++)raw[i]+=raw[i-n]
  }else if(method===2){
   if(row)for(let i=first;i<end;i++)raw[i]+=raw[i-above]
  }else if(method===3){
   for(let i=first;i<end;i++)raw[i]+=((i-first<n?0:raw[i-n])+(row?raw[i-above]:0))>>1
  }else if(method===4){
   for(let i=first;i<first+n;i++)raw[i]+=raw[i-above]
   for(let i=first+n;i<end;i++)raw[i]+=paeth(raw[i-n],raw[i-above],raw[i-above-n])
  }else if(method!==0)throw Error('filter')
  if(n===4){dest.set(raw.subarray(first,end),p);p+=stride-1}
  else for(let i=first;i<end;i+=3){
   dest[p++]=raw[i];dest[p++]=raw[i+1];dest[p++]=raw[i+2];dest[p++]=255
  }
 }
 return dest
}
let queue=Promise.resolve()
self.onmessage=({data:{id,url,size}})=>{
 queue=queue.then(async()=>{
  try{
   const pixels=await unpack(url,size)
   self.postMessage({id,pixels},[pixels.buffer])
  }catch(e){self.postMessage({id,error:String(e)})}
 })
}
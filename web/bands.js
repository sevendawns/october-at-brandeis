// WebGL2 and Three r180. One texture transfer at a time. Never expose a
// partially filled sampler, including jumps across the campus.
import * as T from 'three'
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export class Bands{
 constructor(renderer){
  this.renderer=renderer;this.tokens=new Map();this.id=0
  this.lanes=[]
  this.limit=(navigator.hardwareConcurrency||4)>=8?3:2
  this.target=4*1024*1024
  this.tail=Promise.resolve()
  this.history=[];this.bands=0;this.worst=0
 }
 // Keep decoding bounded even when the user crosses several districts
 // faster than one worker can finish an atlas. No premultiplication of
 // multi-channel masks. Transfer the resulting pixel buffer, never clone.
 lane(){
  const worker=new Worker(new URL('tilepixels.js',import.meta.url))
  const lane={worker,pending:0}
  worker.onmessage=({data:{id,pixels,error}})=>{
   const task=this.tokens.get(id)
   if(!task)return
   this.tokens.delete(id);lane.pending--
   if(error)task.reject(Error(error))
   else task.resolve(pixels)
  }
  worker.onerror=e=>{
   e.preventDefault()
   for(const [id,r] of this.tokens)if(r.lane===lane){
    r.reject(Error('无法读取地表像素'));this.tokens.delete(id)
   }
   worker.terminate()
   this.lanes=this.lanes.filter(t=>t!==lane)
  }
  this.lanes.push(lane)
  return lane
 }
 decode(m){
  let lane
  for(const a of this.lanes)if(!lane||a.pending<lane.pending)lane=a
  if(!lane||lane.pending&&this.lanes.length<this.limit)lane=this.lane()
  const url=new URL('assets/'+m.source,import.meta.url).href
  return new Promise((resolve,reject)=>{
   const id=++this.id
   lane.pending++
   this.tokens.set(id,{resolve,reject,lane})
   lane.worker.postMessage({id,url,size:m.input})
  })
 }
 texture(m,key){
  const [w,h]=m.input
  const t=new T.DataTexture(null,w,h,T.RGBAFormat,T.UnsignedByteType)
  t.userData.url='assets/'+m.source
  t.flipY=false
  if(m.method==='light'){
   t.name='Indirect.'+key
   t.anisotropy=1;t.magFilter=t.minFilter=T.LinearFilter
  }else{
   if(m.method==='srgb')t.colorSpace=T.SRGBColorSpace
   t.anisotropy=m.method==='mask'?4:8
   t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
  }
  t.sourceReady=this.decode(m).then(pixels=>{
   t.image.data=pixels
   return true
  },()=>t.userData.url)
  return t
 }
 stage(tex,item){
  let next=this.tail.then(()=>this.fill(tex,item))
  this.tail=next.catch(()=>{})
  return next
 }
 async fill(tex,item){
  const r=this.renderer,g=r.getContext(),state=r.state
  const {width,height,data}=tex.image
  if(data.length!==width*height*4)throw Error('地表数据不全')
  await frame()
  if(item.range>284&&!item.intent)return false
  const t0=performance.now()
  tex.needsUpdate=true;tex.source.dataReady=false
  try{r.initTexture(tex)}finally{tex.source.dataReady=true}
  const handle=r.properties.get(tex).__webglTexture
  if(!handle)throw Error('地表纹理初始化失败')
  const init=performance.now()-t0
  let total=0,peak=0,n=0
  for(let y=0;y<height;){
   // Allocation of the texture may be only a bookkeeping operation.
   // Count the first stripe against this callback when that is cheap.
   if(y||init>.65||item.speculative)await frame()
   if(item.range>284&&!item.intent)return false
   const rows=Math.max(1,Math.floor(this.target/(4*width)))
   const before=performance.now()
   const count=Math.min(rows,height-y)
   state.activeTexture(g.TEXTURE0);state.bindTexture(g.TEXTURE_2D,handle)
   g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false)
   g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
   g.pixelStorei(g.UNPACK_ALIGNMENT,4)
   try{
    g.texSubImage2D(g.TEXTURE_2D,0,0,y,width,count,g.RGBA,g.UNSIGNED_BYTE,data,4*width*y)
    if(tex.generateMipmaps&&y+count===height)g.generateMipmap(g.TEXTURE_2D)
   }finally{state.unbindTexture()}
   const cost=performance.now()-before
   peak=Math.max(peak,cost);total+=cost;n++;y+=count
   // Avoid queuing multiple large copies when one call blocks the driver.
   if(cost>2)this.target=Math.max(2*1024*1024,this.target*.75)
   else if(cost<.9)this.target=Math.min(5*1024*1024,this.target+256*1024)
  }
  this.worst=Math.max(peak,init,this.worst)
  this.bands+=n
  this.history.push({file:tex.userData.url,init,total,peak,n,range:item.range,elapsed:performance.now()-t0})
  if(this.history.length>48)this.history.shift()
  return true
 }
}
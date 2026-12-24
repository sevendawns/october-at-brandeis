// Upload staged survey geometry with no colour writes, one bounded
// pulse per animation callback. Only the private scene and camera draw.
// Live owners are never detached. The index range is restored synchronously.
import * as T from 'three'
export class PacketWarmth{
 constructor(w){
  this.w=w
  this.pending=[]
  this.ticket=0
  this.target=null
  this.prepared=new WeakSet()
  this.readyCount=0;this.readyBytes=0;this.residentBudget=68*1048576
  this.loads=0;this.volume=0;this.peak=0;this.discarded=0
 }
 // Loaded packets may still have hidden children whose immutable buffers
 // have never reached the graphics context. Restrict this to a destination
 // visibility change. The owner remains the live packet, including disposal.
 existing(target){
  if(!this.w.high||new URLSearchParams(location.search).has('nocrossprime'))return
  this.cancelExisting()
  const {x,y}=target,found=[]
  for(const p of this.w.decor.packets){
   if(!p.object)continue
   for(const child of p.object.children){
    if(child.visible)continue
    const {rect:r,detailRange:d}=child.userData
    if(!r||!d)continue
    const range=Math.hypot(Math.max(0,r[0]-x,x-r[2]),Math.max(0,r[1]-y,y-r[3]))
    if(range>=d+7)continue
    found.push({child,p,range})
   }
  }
  const j=this.owned={live:true,value:{},adopted:true,warmed:new Set()}
  const seen=new Set()
  let remaining=this.residentBudget
  for(const {child,p} of found.sort((a,b)=>a.range-b.range)){
   const owner=p.object
   child.traverse(o=>{
    if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh)return
    const g=o.geometry
    if(!g?.index?.count||this.prepared.has(g)||seen.has(g)||!g.attributes.position)return
    seen.add(g)
    let bytes=g.index.array.byteLength
    for(const a of Object.values(g.attributes))bytes+=a.array.byteLength
    if(bytes<8192||bytes>28*1048576||bytes>remaining)return
    remaining-=bytes
    this.pending.push({j,g,bytes,p,owner})
   })
  }
  this.queue()
 }
 cancelExisting(){
  // The renderer keys its render lists on the scene. Drop the private
  // scene so that a canceled upload leaves no mesh held by its last list.
  this.scene=null
  if(!this.owned)return
  this.owned.live=false
  this.retire(this.owned)
  this.owned=null
 }
 offer(j){
  if(j.demand||!j.live||!j.value||!this.w.high)return
  const seen=new Set()
  j.warmed=new Set()
  j.value.traverse(o=>{
   if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh)return
   const g=o.geometry
   if(!g?.index?.count||seen.has(g)||!g.attributes.position)return
   seen.add(g)
   let bytes=g.index.array.byteLength
   for(const a of Object.values(g.attributes))bytes+=a.array.byteLength
   if(bytes<8192||bytes>32*1048576)return
   this.pending.push({j,g,bytes})
  })
  this.queue()
 }
 queue(){
  if(!this.ticket&&this.pending.length)this.ticket=requestAnimationFrame(()=>this.batch())
 }
 retire(j){
  if(!j.warmed)return
  this.pending=this.pending.filter(t=>t.j!==j)
  if(j.adopted)return
  for(const g of j.warmed){g.dispose();this.discarded++}
  j.warmed.clear()
 }
 batch(){
  this.ticket=0
  const r=this.w.env.renderer
  const items=[]
  let bytes=0
  while(this.pending.length&&items.length<20){
   const first=this.pending[0]
   if(!first.j.live||first.j.demand||!first.j.value||first.p&&first.p.object!==first.owner){this.pending.shift();continue}
   if(bytes&&bytes+first.bytes>6*1048576)break
   items.push(this.pending.shift());bytes+=first.bytes
  }
  if(!items.length)return
  const back=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel()
  const t=performance.now(),prior=[]
  try{
   if(!this.target){
    this.target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
    this.cam=new T.OrthographicCamera(-1,1,1,-1,.1,2)
   }
   this.scene??=new T.Scene()
   for(const {j,g} of items){
    j.warmed.add(g)
    prior.push([g,g.drawRange.start,g.drawRange.count])
    g.setDrawRange(0,3)
    const o=new T.Mesh(g,this.w.env.shadowDepth)
    o.frustumCulled=false
    this.scene.add(o)
   }
   r.setRenderTarget(this.target)
   r.render(this.scene,this.cam)
   this.loads+=items.length;this.volume+=bytes
   for(const v of items){
    this.prepared.add(v.g)
    if(v.p){this.readyCount++;this.readyBytes+=v.bytes}
   }
  }catch(e){this.w.approach.issue(e)}
  finally{
   for(const [g,a,b]of prior)g.setDrawRange(a,b)
   this.scene?.clear()
   r.setRenderTarget(back,face,level)
   this.peak=Math.max(this.peak,performance.now()-t)
  }
  this.queue()
 }
 report(){return {residentBudget:this.residentBudget,ready:this.readyCount,readyBytes:this.readyBytes,loads:this.loads,peak:this.peak,bytes:this.volume,pending:this.pending.length,disposed:this.discarded}}
}

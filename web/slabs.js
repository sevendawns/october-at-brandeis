// Static indexed surfaces. The projection used by Three remains untouched.
// Partition successive GLB triangles only for visibility, including the
// clipped reflection cameras. Restore parent draws after any nested pass.
import * as T from 'three'
import {bounds} from './spanboxes.js'
export function windowMatrix(camera,target,dst){
 const P=dst.copy(camera.projectionMatrix)
 if(target?.scissorTest){
  // A one-pixel safety border keeps all MSAA samples at the edge.
  const v=target.scissor,w=(v.z+2)/target.width,h=(v.w+2)/target.height
  const x=(2*v.x+v.z)/target.width-1,y=(2*v.y+v.w)/target.height-1
  const e=P.elements
  for(let i=0;i<16;i+=4){
   e[i]=(e[i]-x*e[i+3])/w;e[i+1]=(e[i+1]-y*e[i+3])/h
  }
 }
 return P.multiply(camera.matrixWorldInverse)
}
function ranges(rec,out,planes,bridge){
 const {boxes,span,total}=rec
 let start=-1,end=-1,n=0
 function finish(){
  const q=out[n++]??={start:0,count:0,materialIndex:0}
  q.start=start;q.count=end-start
 }
 for(let i=0,j=0;i<boxes.length;i+=6,j+=span){
  const x=boxes[i],y=boxes[i+1],z=boxes[i+2],a=boxes[i+3],b=boxes[i+4],c=boxes[i+5]
  let k=0
  for(;k<42;k+=7){
   if(x*planes[k]+y*planes[k+1]+z*planes[k+2]+planes[k+3]+a*planes[k+4]+b*planes[k+5]+c*planes[k+6]<0)break
  }
  if(k<42)continue
  if(start<0)start=j
  else if(j-end>bridge){finish();start=j}
  end=Math.min(total,j+span)
 }
 if(start>=0)finish()
 out.length=n
 return !(n===1&&out[0].count===total)
}
export class SurfaceWindow{
 constructor(world,span=2048,bridge=12288){
  this.world=world
  this.groups=new WeakMap()
  this.volume=new T.Frustum()
  this.project=new T.Matrix4()
  this.model=new T.Matrix4()
  this.planes=new Float64Array(42)
  this.depth=-1;this.stack=[]
  this.initMS=0;this.count=0
  this.step=Math.max(128,Math.min(span|0,65536))*3
  this.bridge=Math.max(0,bridge|0)*3
  this.enabled=true;this.permanent=[];this.hidden=[]
  this.solar=true
  this.allSites=true;this.mainBoxes=true
 }
 fixed(node){
  // Permanent small meshes are rigid, ordinary scene children. Culling
  // on their own layer leaves all descendants and material owners alone.
  const begin=performance.now(),box=new T.Box3()
  node.updateMatrixWorld(true)
  node.traverse(o=>{
   if(!o.isMesh||!o.frustumCulled||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences||
      Array.isArray(o.material)||o.isReflector||o.material.defines?.KALE)return
   const g=o.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   box.copy(g.boundingBox).applyMatrix4(o.matrixWorld)
   if(!Number.isFinite(box.min.x+box.max.x+box.min.y+box.max.y+box.min.z+box.max.z))return
   const {min:a,max:b}=box
   this.permanent.push({o,m:o.matrixWorld.clone(),bits:o.layers.mask,
    x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5,
    u:(b.x-a.x)*.5+.084,v:(b.y-a.y)*.5+.084,w:(b.z-a.z)*.5+.084})
  })
  this.initMS+=performance.now()-begin
 }
 clipSmall(skipped){
  const rows=this.permanent
  const planes=this.volume.setFromProjectionMatrix(this.project).planes
  for(let k=0;k<rows.length;k++){
   const h=rows[k],o=h.o
   if(!o.visible||!o.layers.mask)continue
   for(let j=0;j<6;j++){
    const p=planes[j],n=p.normal
    if(n.x*h.x+n.y*h.y+n.z*h.z+p.constant+h.u*Math.abs(n.x)+h.v*Math.abs(n.y)+h.w*Math.abs(n.z)>=0)continue
    if(o.matrixWorld.equals(h.m)){
     h.bits=o.layers.mask;o.layers.mask=0;skipped.push(h)
    }
    break
   }
  }
 }
 track(node){
  const start=performance.now(),items=[]
  const span=this.step
  node.traverse(obj=>{
   if(!obj.isMesh||obj.isInstancedMesh||obj.isSkinnedMesh||Array.isArray(obj.material))return
   const g=obj.geometry,p=g.attributes.position
   if(!g.index||g.index.count<144000||p.isInterleavedBufferAttribute||p.itemSize!==3||
       g.groups.length||g.drawRange.start!==0||g.drawRange.count<g.index.count)return
   if(obj.material.defines?.KALE)return
   const record={obj,span,boxes:bounds(g,span),total:g.index.count,mat:obj.material,
     list:[obj.material],depthMat:[this.world.env.shadowDepth],exact:g.groups,frames:[]}
   items.push(record);++this.count
  })
  this.groups.set(node,items)
  this.initMS+=performance.now()-start
 }
 visit(object,stack){
  if(!object?.visible)return
  const items=this.groups.get(object)
  if(!items)return
  for(const r of items){
   const o=r.obj,g=o.geometry
   const shadow=o.material===r.depthMat[0]&&o._pass===r.mat
   if(!o.visible||(!shadow&&o.material!==r.mat&&o.material!==r.list))continue
   this.model.multiplyMatrices(this.project,o.matrixWorld)
   const axes=this.volume.setFromProjectionMatrix(this.model).planes
   let j=0
   for(let i=0;i<6;i++){
    const a=axes[i],{x,y,z}=a.normal,b=this.planes
    b[j++]=x;b[j++]=y;b[j++]=z;b[j++]=a.constant
    b[j++]=Math.abs(x);b[j++]=Math.abs(y);b[j++]=Math.abs(z)
   }
   const state=r.frames[this.depth]??={obj:o,mat:null,segments:null,ranges:[]}
   const cut=ranges(r,state.ranges,this.planes,this.bridge)
   if(!cut&&(shadow||o.material===r.mat))continue
   state.mat=o.material;state.segments=g.groups;stack.push(state)
   // Never alter .visible. A reflection triggered inside a main draw
   // is allowed to see surfaces fully outside the main camera.
   if(cut){o.material=shadow?r.depthMat:r.list;g.groups=state.ranges}
   else{o.material=r.mat;g.groups=r.exact}
  }
 }
 open(camera,target){
  const stack=this.stack[++this.depth]??=[]
  const skipped=this.hidden[this.depth]??=[]
  // A mesh outside the primary frustum can be in a nested pond pass.
  // Undo only this system's own layer changes until the parent resumes.
  if(this.depth)for(const h of this.hidden[this.depth-1])h.o.layers.mask=h.bits
  const w=this.world
  if(!this.enabled||(!camera.isPerspectiveCamera&&
     !(this.solar&&camera.isOrthographicCamera&&w.env.tiers?.some(a=>a.camera===camera))))return
  const eye=w.env.U.walkingEye.value
  if(!this.allSites&&(eye.x<-96||eye.x>85||eye.z<-80||eye.z>94))return
  windowMatrix(camera,target,this.project)
  if(this.mainBoxes||target?.scissorTest)this.clipSmall(skipped)
  this.visit(w.objects.bank,stack)
  for(const v of w.tiles.values())if(v.live)this.visit(v.live,stack)
 }
 close(){
  const skipped=this.hidden[this.depth]
  for(let i=0;i<skipped.length;i++)skipped[i].o.layers.mask=skipped[i].bits
  skipped.length=0
  if(this.depth)for(const h of this.hidden[this.depth-1])h.o.layers.mask=0
  const stack=this.stack[this.depth--]
  for(let i=stack.length-1;i>=0;i--){
   const prior=stack[i],o=prior.obj
   o.geometry.groups=prior.segments;o.material=prior.mat
  }
  stack.length=0
 }
}

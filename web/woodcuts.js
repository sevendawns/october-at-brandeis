// Conservative per-block visibility in the primary colour pass only.
// Keep geometry, material order, instances and element buffer verbatim.
import * as T from 'three'
function blocks(mesh,span){
 const g=mesh.geometry,ix=g.index.array,p=g.attributes.position.array
 const cell=span*3
 const boxes=new Float32Array(Math.ceil(ix.length/cell)*6)
 for(let i=0,t=0;i<ix.length;i+=cell,t+=6){
  let x=Infinity,y=x,z=x,a=-x,b=a,c=a
  for(let j=i,end=Math.min(i+cell,ix.length);j<end;j++){
   const k=ix[j]*3
   const u=p[k],v=p[k+1],w=p[k+2]
   if(u<x)x=u
   if(u>a)a=u
   if(v<y)y=v
   if(v>b)b=v
   if(w<z)z=w
   if(w>c)c=w
  }
  boxes[t]=x;boxes[t+1]=y;boxes[t+2]=z
  boxes[t+3]=a;boxes[t+4]=b;boxes[t+5]=c
 }
 return {boxes,cell,indices:ix.length}
}
function boundaries(t,local){
 const a=t.matrix.elements,b=local.boxes,v=new Float32Array(b.length)
 const slope=t.slope
 // Enclose the root warp only where it is non-zero. Wind displacement
 // is <= .075 m in x and <= .032 m in z. Include the twig raster bias.
 for(let j=0;j<b.length;j+=6){
  const x=(b[j]+b[j+3])*.5,y=(b[j+1]+b[j+4])*.5,z=(b[j+2]+b[j+5])*.5
  const dx=b[j+3]-x,dy=b[j+4]-y,dz=b[j+5]-z
  const ox=a[0]*x+a[8]*z,oz=a[2]*x+a[10]*z
  const rx=Math.abs(a[0])*dx+Math.abs(a[8])*dz
  const rz=Math.abs(a[2])*dx+Math.abs(a[10])*dz
  const tilt=b[j+1]<1.156?Math.abs(ox*slope[0]+oz*slope[1])+rx*Math.abs(slope[0])+rz*Math.abs(slope[1]):0
  v[j]=ox+a[12];v[j+1]=a[5]*y+a[13];v[j+2]=oz+a[14]
  v[j+3]=rx+.15;v[j+4]=Math.abs(a[5])*dy+.071+tilt;v[j+5]=rz+.113
 }
 return v
}
function visit(visible,box,p){
 for(let i=0,j=0;i<box.length;i+=6,j++){
  if(visible[j])continue
  const x=box[i],y=box[i+1],z=box[i+2],a=box[i+3],b=box[i+4],c=box[i+5]
  let f=0
  for(;f<42;f+=7){
   if(x*p[f]+y*p[f+1]+z*p[f+2]+p[f+3]+a*p[f+4]+b*p[f+5]+c*p[f+6]<0)break
  }
  if(f===42)visible[j]=1
 }
}
function collect(state,planes,skip){
 const {owner,box,parts,geometry:{cell,indices},seen}=state
 seen.fill(0)
 for(let i=0;i<owner.wood.count;i++){
  const tree=owner.order[i]
  if(!box.has(tree))box.set(tree,boundaries(tree,state.geometry))
  visit(seen,box.get(tree),planes)
 }
 let n=0,start=-1,last=-1
 const push=()=>{
  const q=parts[n++]??={start:0,count:0,materialIndex:0}
  q.start=start*cell;q.count=Math.min(indices,(last+1)*cell)-q.start
 }
 for(let i=0;i<seen.length;i++){
  if(!seen[i])continue
  if(start<0)start=i
  if(i-last>skip+1&&last>=0){push();start=i}
  last=i
 }
 if(start>=0)push()
 parts.length=n
}
export class BoleVisibility{
 constructor(forest,span=2048,skip=5){
  this.list=[];this.changes=[]
  this.frustum=new T.Frustum()
  this.vp=new T.Matrix4();this.planes=new Float64Array(42)
  this.skip=skip
  const common=new WeakMap()
  let begin=performance.now()
  for(let owner of forest.groups){
   const {wood}=owner,g=wood.geometry
   if(!owner.local||owner.band!==4||owner.kind===9||!g.index||g.index.count<300000)continue
   if(g.groups.length||!g.attributes.position.array||g.attributes.position.itemSize!==3)continue
   const key=g.attributes.position
   if(!common.has(key))common.set(key,blocks(wood,span))
   const local=common.get(key)
   this.list.push({owner,geometry:local,parts:[],seen:new Uint8Array(local.boxes.length/6),
    box:new WeakMap(),array:[wood.material],orig:g.groups})
  }
  this.startup=performance.now()-begin
 }
 open(cam){
  cam.updateMatrixWorld()
  this.vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  const fr=this.frustum.setFromProjectionMatrix(this.vp)
  let i=0
  for(const a of fr.planes){
   const {x,y,z}=a.normal,p=this.planes
   p[i++]=x;p[i++]=y;p[i++]=z;p[i++]=a.constant
   p[i++]=Math.abs(x);p[i++]=Math.abs(y);p[i++]=Math.abs(z)
  }
  for(const item of this.list){
   const mesh=item.owner.wood
   if(!mesh.visible||!mesh.count||mesh.material!==item.array[0])continue
   collect(item,this.planes,this.skip)
   const cuts=item.parts
   if(cuts.length===1&&cuts[0].count===item.geometry.indices)continue
   this.changes.push(item)
   if(!cuts.length){mesh.visible=false;continue}
   mesh.material=item.array;mesh.geometry.groups=cuts
  }
 }
 close(){
  for(const item of this.changes){
   const mesh=item.owner.wood
   mesh.material=item.array[0];mesh.geometry.groups=item.orig;mesh.visible=true
  }
  this.changes.length=0
 }
}

// Each depth pass has its own, lazily allocated compact row set. Keep
// the original within-cascade order and share all immutable vertex data.
// The eye, puddle, window and local cube lists are never reused as scratch.
import {target,place,dirtyRows} from './canopy.js'
import {visible,primeExtent} from './treewindow.js'
import * as T from 'three'
function compact(src){
 const original=src.mesh,copy=new T.BufferGeometry(),geo=original.geometry
 copy.setIndex(geo.index)
 for(const [name,a] of Object.entries(geo.attributes)){
  if(a.isInstancedBufferAttribute){
   const v=new T.InstancedBufferAttribute(new a.array.constructor(a.array.length),a.itemSize,a.normalized)
   copy.setAttribute(name,v.setUsage(T.DynamicDrawUsage))
  }else copy.setAttribute(name,a)
 }
 primeExtent(copy)
 copy.setDrawRange(geo.drawRange.start,geo.drawRange.count)
 const n=src.order.length,material=original.userData.shadowMaterial
 const mesh=new T.InstancedMesh(copy,material,n)
 mesh.userData.shadowMaterial=material
 mesh.frustumCulled=false;mesh.visible=false
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.setColorAt(0,new T.Color())
 const result=target(mesh,n)
 result.layout=-1
 return result
}
class SunRows{
 constructor(f){
  this.f=f
  this.batch=new T.Group()
  this.byPass=[new Map(),new Map(),new Map()]
  this.volume=new T.Frustum()
  this.m=new T.Matrix4()
  this.indices=new Uint32Array(f.trees.length)
 }
 hide(){
  for(const m of this.batch.children)m.visible=false
 }
 render(i,cam){
  const f=this.f,batch=this.batch,visitor=f.world.env.U.visitor.value
  const planes=this.volume.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)).planes
  if(!batch.parent)f.primary.add(batch)
  this.hide()
  for(const {d,box} of f.treeWindow.parts[0]){
   const mesh=d.mesh,n=mesh.count
   if(!mesh.visible||!n)continue
   let count=0,lo=2147483647,hi=-1
   for(let j=0;j<n;j++){
    if(visible(box,d,j,planes,cam.position,visitor))this.indices[count++]=j
   }
   const tail=count?this.indices[count-1]+1:0
   if(count===tail||(tail-count)*(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)<48000){
    mesh.count=tail;mesh.visible=tail>0;continue
   }
   const map=this.byPass[i]
   let out=map.get(d)
   if(!out){
    out=compact(d);map.set(d,out);batch.add(out.mesh)
   }
   const changed=out.layout!==f.layout
   if(changed){out.order.fill(null);out.layout=f.layout}
   for(let j=0;j<count;j++){
    const row=this.indices[j],t=d.order[row]
    if(out.order[j]===t)continue
    place(out,t,j,t.i*32,f.payload.data,d.steps[row*2],d.steps[row*2+1],!!d.slope)
    if(j<lo)lo=j
    hi=j+1
   }
   dirtyRows(out.mesh,lo,hi)
   out.mesh.count=count;out.mesh.visible=true;mesh.visible=false
  }
 }
 close(){
  this.hide()
  this.batch.removeFromParent()
 }
}
export class SunTrees{
 constructor(forest){
  this.forest=forest
  this.x=new T.Vector3();this.y=new T.Vector3()
  this.active=false;this.compact=true
 }
 open(center,sun,passes){
  this.passes=passes
  const v=this.x.crossVectors(passes[0].camera.up,sun).normalize()
  const w=this.y.crossVectors(sun,v)
  this.a=v.dot(center);this.b=w.dot(center)
  this.active=true
 }
 band(i){
  if(!this.active)return
  const {x:v,y:w,a,b}=this
  const width=this.passes[i].width*.5+.66
  const X=Math.abs(v.x),Y=Math.abs(v.y),Z=Math.abs(v.z),U=Math.abs(w.x),V=Math.abs(w.y),W=Math.abs(w.z)
  const count=(order,n)=>{
   while(n){
    const t=order[n-1]
    if(Math.abs(v.x*t.cx+v.y*t.cy+v.z*t.cz-a)<=width+X*t.rx+Y*t.ry+Z*t.rz&&
       Math.abs(w.x*t.cx+w.y*t.cy+w.z*t.cz-b)<=width+U*t.rx+V*t.ry+W*t.rz)break
    --n
   }
   return n
  }
  for(const g of this.forest.groups){
   const cut=count(g.order,g.wood.userData.allCount)
   const li=count(g.fronds,g.leaf.userData.allCount)
   g.wood.count=cut;g.leaf.count=li
   g.wood.visible=cut>0;g.leaf.visible=li>0
  }
  const f=this.forest
  if(this.compact&&f.treeWindow&&!f.noCull){
   this.rows??=new SunRows(f)
   this.rows.render(i,this.passes[i].camera)
  }
 }
 close(){this.active=false;this.rows?.close()}
}

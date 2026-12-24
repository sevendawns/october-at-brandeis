// Submit the original grass instances in their original order. The anchor
// table is immutable. The GL-facing attributes have the same capacity as
// before. No density, material, fade function, view distance or LOD change.
// Cover.detail is hidden for secondary views and has no solar casters.
import * as T from 'three'

const stride=6,block=18
const xz=.76
const abs=Math.abs
function mark(a,n){
 // A batch may be skipped by Three after it was prepared here. A future
 // draw only needs the active prefix; never discard an unseen change in it.
 a.clearUpdateRanges()
 if(n>0)a.addUpdateRange(0,n*4)
 a.needsUpdate=true
}
class Packet{
 constructor(g){
  const {anchor,form}=g.attributes
  anchor.setUsage(T.DynamicDrawUsage)
  form.setUsage(T.DynamicDrawUsage)
  this.g=g
  this.source=anchor.array.slice()
  this.style=form.array.slice()
  const count=this.capacity=anchor.count
  const a=this.source,f=this.style,row=[]
  this.join=new Int32Array(count+1)
  // plant() walks the survey north, one row at a time. Split the
  // occasions when it jumps back to the other side of the plot.
  let n=0
  for(let i=0;i<count;){
   this.join[n++]=i
   const end=Math.min(count,i+block)
   let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x,slope=0
   for(const begin=i;i<end;i++){
    const k=i*4,u=a[k],h=a[k+1],v=a[k+2]
    if(i>begin&&u<a[k-4]-1.12)break
    if(u<x)x=u;if(u>X)X=u
    if(v<z)z=v;if(v>Z)Z=v
    if(h<y)y=h;if(h>Y)Y=h
    const d=abs(f[k])+abs(f[k+1])
    if(d>slope)slope=d
   }
   // At the largest ordinary scale (.12144 m), bend, scatter and
   // thickness fit inside .76 m horizontally. The slope term is
   // applied after wind, in exactly the order used by groundcover.js.
   row.push((x+X)*.5,(y+Y)*.5,(z+Z)*.5,(X-x)*.5+xz,(Y-y)*.5+.38+xz*slope,(Z-z)*.5+xz)
  }
  this.join[n]=count
  this.box=new Float32Array(row)
  this.segments=new Int32Array((n+1)*2)
  this.saved=new Int32Array((n+1)*2)
  this.saved[0]=0;this.saved[1]=count
  this.savedN=2
  this.bytes=a.byteLength+f.byteLength+this.join.byteLength+this.box.byteLength+this.segments.byteLength+this.saved.byteLength
 }
 apply(end){
  const {segments:next,saved:old,g}=this
  const {anchor,form}=g.attributes
  if(!end){g.instanceCount=0;return}
  let count=0,dirty=false
  for(let i=0;i<end;i+=2){
   const a=next[i],b=next[i+1]
   if(!dirty&&(i>=this.savedN||old[i]!==a||old[i+1]!==b))dirty=true
   if(dirty){
    old[i]=a;old[i+1]=b
    anchor.array.set(this.source.subarray(4*a,4*b),4*count)
    form.array.set(this.style.subarray(4*a,4*b),4*count)
   }
   count+=b-a
  }
  this.savedN=end
  g.instanceCount=count
  if(dirty){mark(anchor,count);mark(form,count)}
 }
 full(){
  this.segments[0]=0;this.segments[1]=this.capacity
  this.apply(2)
 }
 view(planes,eye,range){
  const {box,segments,join}=this
  let n=0,start=-1,part=0
  for(let i=0;i<box.length;i+=stride,part++){
   const x=box[i],y=box[i+1],z=box[i+2],u=box[i+3],v=box[i+4],w=box[i+5]
   const dx=Math.max(0,abs(eye.x-x)-u+xz),dz=Math.max(0,abs(eye.z-z)-w+xz)
   let keep=dx*dx+dz*dz<=range
   if(keep)for(let k=0;k<42;k+=7){
    if(x*planes[k]+y*planes[k+1]+z*planes[k+2]+planes[k+3]+u*planes[k+4]+v*planes[k+5]+w*planes[k+6]<0){keep=false;break}
   }
   if(keep){
    if(start<0)start=join[part]
   }else if(start>=0){segments[n++]=start;segments[n++]=join[part];start=-1}
  }
  if(start>=0){segments[n++]=start;segments[n++]=this.capacity}
  this.apply(n)
 }
}
export class LawnWindow{
 constructor(){
  this.live=new Map()
  this.volume=new T.Frustum()
  this.project=new T.Matrix4()
  this.planes=new Float64Array(42)
  this.enabled=true
 }
 add(g,x,y){
  // Exclude the complete long fescue bed and adjacent plots. Its
  // height and extended range are deliberately outside these bounds.
  if((x>96&&x<233&&y< -257&&y> -371)||g.instanceCount<160)return
  this.live.set(g,new Packet(g))
 }
 remove(g){this.live.delete(g)}
 view(cam,range){
  if(!this.enabled){
   for(const row of this.live.values())row.full()
   return
  }
  const planes=this.planes
  const fr=this.volume.setFromProjectionMatrix(this.project.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  let k=0
  for(let i=0;i<6;i++){
   const a=fr.planes[i],{x,y,z}=a.normal
   planes[k++]=x;planes[k++]=y;planes[k++]=z;planes[k++]=a.constant
   planes[k++]=abs(x);planes[k++]=abs(y);planes[k++]=abs(z)
  }
  const cut=(range+.04)**2
  for(const row of this.live.values()){
   if(fr.intersectsSphere(row.g.boundingSphere))row.view(planes,cam.position,cut)
  }
 }
}

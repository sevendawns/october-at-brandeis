// Perspective draws only. Shorten an existing consecutive instance range,
// preserving every index, prefix row and the complete solar caster lists.
// No camera movement threshold: a turning mirror gets its own frustum now.
import * as T from 'three'
import {windowMatrix} from './slabs.js'
function extent(geo,leaf){
 if(!geo.boundingBox)geo.computeBoundingBox()
 const {min,max}=geo.boundingBox
 let x=min.x,y=min.y,z=min.z,u=max.x,v=max.y,w=max.z
 const b=geo.attributes.budOffset
 if(leaf&&b){
  // Growth interpolates from the bud. Enclose both endpoints including
  // quantization of the normalized offset.
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
   const X=p.getX(i)-8*b.getX(i),Y=p.getY(i)-8*b.getY(i),Z=p.getZ(i)-8*b.getZ(i)
   x=Math.min(x,X);y=Math.min(y,Y);z=Math.min(z,Z)
   u=Math.max(u,X);v=Math.max(v,Y);w=Math.max(w,Z)
  }
 }
 return {x:(x+u)*.5,y:(y+v)*.5,z:(z+w)*.5,rx:(u-x)*.5,ry:(v-y)*.5,rz:(w-z)*.5,grade:!leaf&&y<1.16}
}
// Test support of the transformed template against each plane, before
// applying the shader's wind, ground warp and subpixel twig adjustment.
export function visible(h,d,i,planes,eye,visitor){
 const m=d.matrix,k=i*16
 const px=m[k+12],py=m[k+13],pz=m[k+14]
 if(d.slope){
  const a=visitor.x-px,b=visitor.z-pz,lod=Math.sqrt(a*a+b*b)
  if(lod<d.steps[2*i]-.025||lod>d.steps[2*i+1]+.025)return false
 }
 const a=m[k],b=m[k+1],c=m[k+2],e=m[k+4],f=m[k+5],g=m[k+6],j=m[k+8],l=m[k+9],s=m[k+10]
 const dx=h.x*a+h.y*e+h.z*j,dy=h.x*b+h.y*f+h.z*l,dz=h.x*c+h.y*g+h.z*s
 const x=px+dx,y=py+dy,z=pz+dz
 const {rx,ry,rz}=h
 let lift=0
 if(h.grade){
  const u=d.slope[2*i],v=d.slope[2*i+1]
  lift=Math.abs(u*dx+v*dz)+rx*Math.abs(u*a+v*c)+ry*Math.abs(u*e+v*g)+rz*Math.abs(u*j+v*s)
 }
 // A root can move up by lift. Sway and leaf twitch together stay
 // inside 11 cm. A further angular margin covers the widest twig bias.
 const pad=.14+.002*(Math.abs(eye.x-x)+Math.abs(eye.y-y)+Math.abs(eye.z-z)+
  (Math.abs(a)+Math.abs(b)+Math.abs(c))*rx+(Math.abs(e)+Math.abs(f)+Math.abs(g))*ry+
  (Math.abs(j)+Math.abs(l)+Math.abs(s))*rz+lift)
 for(let r=0;r<6;r++){
  const plane=planes[r],n=plane.normal
  if(n.x*x+n.y*y+n.z*z+plane.constant+pad+lift*Math.abs(n.y)+
    rx*Math.abs(n.x*a+n.y*b+n.z*c)+ry*Math.abs(n.x*e+n.y*f+n.z*g)+rz*Math.abs(n.x*j+n.y*l+n.z*s)<0)return false
 }
 return true
}
export class TreeWindow{
 constructor(forest){
  this.f=forest
  this.m=new T.Matrix4()
  this.volume=new T.Frustum()
  this.stack=[];this.depth=-1;this.enabled=true
  const known=new WeakMap()
  this.parts=forest.lists.map(list=>{
   const rows=[]
   for(const group of list.items)for(const d of [group.writeWood,group.writeLeaf]){
    const geo=d.mesh.geometry,p=geo.attributes.position
    const count=geo.index?.count??p.count
    if(count<12000)continue
    const key=geo.attributes.budOffset||p
    let box=known.get(key)
    if(!box)known.set(key,box=extent(geo,!d.slope))
    rows.push({d,box})
   }
   return rows
  })
 }
 open(camera,target){
  const stack=this.stack[++this.depth]??=[]
  if(!this.enabled||!camera.isPerspectiveCamera||this.f.noCull)return
  const f=this.f,visitor=f.world.env.U.visitor.value
  const slot=f.secondary.visible?f.lists.findIndex((l,i)=>i&&l.group.visible):0
  if(slot<0)return
  const planes=this.volume.setFromProjectionMatrix(windowMatrix(camera,target,this.m)).planes
  for(const {d,box} of this.parts[slot]){
   const mesh=d.mesh
   if(!mesh.visible||!mesh.count)continue
   let count=mesh.count
   while(count&&!visible(box,d,count-1,planes,camera.position,visitor))count--
   if(count===mesh.count)continue
   stack.push(mesh,mesh.count)
   mesh.count=count
   if(!count)mesh.visible=false
  }
 }
 close(){
  const stack=this.stack[this.depth--]
  while(stack.length){
   const n=stack.pop(),mesh=stack.pop()
   mesh.visible=true;mesh.count=n
  }
 }
}

// Compute the same AABB midpoint and maximum vertex distance as
// BufferGeometry.computeBoundingSphere, once for each final position
// attribute. Reflection and solar geometries reuse these immutable
// positions. Keep any authored or glTF loader bounds exactly as supplied.
const measured=new WeakMap()
export function primeExtent(g){
 const p=g.attributes.position
 if((g.boundingBox&&g.boundingSphere)||g.morphAttributes.position||
    !p||p.normalized||p.itemSize!==3||p.isInterleavedBufferAttribute||
    !p.count||!(p.array instanceof Float32Array))return
 let info=measured.get(p)
 if(!info){
  const v=p.array,n=p.count*3
  let x=Infinity,y=x,z=x,a=-x,b=-x,c=-x
  for(let i=0;i<n;i+=3){
   const X=v[i],Y=v[i+1],Z=v[i+2]
   x=Math.min(x,X);y=Math.min(y,Y);z=Math.min(z,Z)
   a=Math.max(a,X);b=Math.max(b,Y);c=Math.max(c,Z)
  }
  const box=new T.Box3(new T.Vector3(x,y,z),new T.Vector3(a,b,c))
  const center=box.getCenter(new T.Vector3())
  let max=0
  for(let i=0;i<n;i+=3){
   const dx=center.x-v[i],dy=center.y-v[i+1],dz=center.z-v[i+2]
   max=Math.max(max,dx*dx+dy*dy+dz*dz)
  }
  info={box,sphere:new T.Sphere(center,Math.sqrt(max))}
  measured.set(p,info)
 }
 g.boundingBox??=info.box.clone()
 g.boundingSphere??=info.sphere.clone()
}

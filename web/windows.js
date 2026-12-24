import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
// Two independent planar reflections for recessed chapel thresholds and their gables.
// Cubic local probes continue to cover all other façades and the inside views.
export class Glazing{
 constructor(world){
  this.world=world
  this.surfaces=[]
  for(let [key,group] of Object.entries({...world.windows,...world.districts.mirrors}))for(let p of group){
   const [x,y,z]=p.origin,[a,b]=p.dir
   const tilt=p.tilt||0,offset=tilt*p.height*.5
   const center=new T.Vector3(x-offset*a,z-50+p.height*.5,-y+offset*b)
   const n=new T.Vector3(a,tilt,-b).normalize()
   const area=p.area||p.width*p.height
   const across=new T.Vector3(n.z,0,-n.x).normalize()
   const vertical=new T.Vector3().crossVectors(n,across)
   const wide=.5*p.width,tall=.5*Math.hypot(p.height,2*offset)
   // Both slots are already allocated at high quality. Allow the
   // entrance and upper stair wall to retain independent projections.
   const reading=key==='Library'&&(p.id==='W19331.Lobby'||p.id==='W26300.Core'||p.id==='W26300.ClockReturn'||p.id.startsWith('W26300.Oriel'))
   const overCourt=key==='Usdan'&&/^(W19503|W19796|W19891|W26301)\./.test(p.id)
   const atrium=key==='Garden'&&String(p.id).startsWith('W23200.')||reading||overCourt
   const twin=Object.hasOwn(world.windows,key)||atrium
   // A 20–32 m window still fills a substantial part of the view
   // from across the lawn. Budget by projected size for these lights.
   // The tall solid brick piers at Farber share a plane with small
   // sections of glass. Do not count the whole rectangle as transparent.
   const broad=atrium&&area>=83&&p.width>12&&(!(reading||overCourt)||area/(p.width*p.height)>.59)
   // At mitred corners the lower and upper units can differ in
   // setback by less than the shader's 39 mm matching tolerance.
   // Reserve a single projection covering BOTH rectangles instead
   // of dropping the second one and clipping to the first alone.
   if(atrium){
    const other=this.surfaces.find(s=>s.key===key&&s.id===p.id&&s.index===p.index&&
     n.dot(s.n)>.9999999&&Math.abs(center.dot(n)-s.center.dot(n))<.035)
    if(other){
     const dx=center.dot(across)-other.center.dot(across),dy=center.dot(vertical)-other.center.dot(vertical)
     const l=Math.min(-other.wide,dx-wide),r=Math.max(other.wide,dx+wide)
     const b=Math.min(-other.tall,dy-tall),t=Math.max(other.tall,dy+tall)
     other.center.addScaledVector(across,.5*(l+r)).addScaledVector(vertical,.5*(b+t))
     other.wide=(r-l)*.5;other.tall=(t-b)*.5
     other.area+=area
     other.broad||=broad
     other.sphere.radius=Math.hypot(other.wide,other.tall)
     continue
    }
   }
   this.surfaces.push({key,twin,broad,id:p.id,index:p.index,center,n,area,across,vertical,wide,tall,sphere:new T.Sphere(center,Math.hypot(p.width,p.height,2*offset)*.5)})
  }
  this.mirror=new Reflector(new T.PlaneGeometry(1,1),{textureWidth:1920,textureHeight:1080,clipBias:.00003,multisample:2})
  this.guardCamera=new T.PerspectiveCamera()
  this.point4=new T.Vector3();this.clip=Array.from({length:4},()=>new T.Vector4())
  this.allPanes=new URLSearchParams(location.search).has('wholeglass')
  this.frustum=new T.Frustum()
  this.U=world.env.U
  this.U.glint.value=this.mirror.getRenderTarget().texture
  this.second=null
  this.allowSecond=!new URLSearchParams(location.search).has('oneglass')
  this.secondMirror=new Reflector(new T.PlaneGeometry(1,1),{textureWidth:1984,textureHeight:1116,clipBias:.00003,multisample:2})
  this.U.returnImage.value=this.secondMirror.getRenderTarget().texture
  if(this.allowSecond&&world.high)world.env.renderer.initRenderTarget(this.secondMirror.getRenderTarget())
  this.mat=new T.Matrix4();this.axis=new T.Vector3(0,0,1)
  this.active=null
  this.glass=[]
  this.origin=new T.Vector3()
  this.snapshot=new T.Vector3()
  this.savedEye=new T.Vector3()
  this.resetLocal()
 }
 resetLocal(){
  if(this.targets)for(const t of this.targets)t.dispose()
  this.size=this.world.high?384:160
  this.targets=[0,1].map(()=>new T.WebGLCubeRenderTarget(this.size,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}))
  for(const t of this.targets)this.world.env.renderer.initRenderTarget(t)
  this.front=-1;this.pending=-1;this.fraction=1
  this.surroundings=new T.CubeCamera(.15,4510,this.targets[0])
  this.U.vicinity.value=this.U.earlierVicinity.value=this.targets[0].texture
  this.U.localFade.value=1
 }
 // A streamed pane can arrive after the first frame. Use material identity,
 // shared by all the close and far meshes. Keep existing visibility flags.
 withoutGlass(fn,hideLakes=false){
  const w=this.world,cache=w.env.cache
  if(this.cacheSize!==cache.size){
   this.glass=Array.from(new Set(cache.values())).filter(m=>m.defines.GLASS||m.defines.PANE)
   this.cacheSize=cache.size
  }
  const disabled=[]
  for(const mat of this.glass)if(mat.visible){mat.visible=false;disabled.push(mat)}
  if(hideLakes)for(const lake of w.mirrors)if(lake.visible){lake.visible=false;disabled.push(lake)}
  try{return w.reflected(fn)}finally{for(const obj of disabled)obj.visible=true}
 }
 // Freeze the capture origin and wind over all six faces. The incomplete
 // texture is never passed to a pane or used as a secondary water reflection.
 startCube(point){
  const c=this.surroundings
  c.position.copy(point)
  c.renderTarget=this.targets[this.front===0?1:0]
  this.snapshot.copy(point)
  this.captureTime=this.U.clockTime.value
  this.pending=0
 }
 drawFaces(count){
  const c=this.surroundings,w=this.world,r=w.env.renderer,t=c.renderTarget,u=this.U
  const previous=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel()
  const xr=r.xr.enabled,mips=t.texture.generateMipmaps,time=u.clockTime.value
  // The vehicle clear coat can see past the glazing. Never feed the
  // render target currently being drawn back into a sampler.
  const env=u.vicinity.value,prev=u.earlierVicinity.value
  if(env===t.texture)u.vicinity.value=null
  if(prev===t.texture)u.earlierVicinity.value=null
  this.savedEye.copy(u.walkingEye.value)
  try{
   r.xr.enabled=false
   u.walkingEye.value.copy(this.snapshot)
   u.clockTime.value=this.captureTime
   c.updateMatrixWorld()
   if(c.coordinateSystem!==r.coordinateSystem){
    c.coordinateSystem=r.coordinateSystem
    c.updateCoordinateSystem()
   }
   const end=Math.min(6,this.pending+count)
   this.withoutGlass(()=>{
    for(;this.pending<end;this.pending++){
     t.texture.generateMipmaps=mips&&this.pending===5
     r.setRenderTarget(t,this.pending,c.activeMipmapLevel)
     r.render(w.scene,c.children[this.pending])
    }
   },true)
  }finally{
   u.vicinity.value=env
   u.earlierVicinity.value=prev
   t.texture.generateMipmaps=mips
   r.setRenderTarget(previous,face,level)
   r.xr.enabled=xr
   u.walkingEye.value.copy(this.savedEye)
   u.clockTime.value=time
  }
  if(this.pending!==6)return
  t.texture.needsPMREMUpdate=true
  const was=this.front
  this.front=this.targets.indexOf(t)
  this.fraction=was<0||this.snapshot.distanceTo(this.origin)>(w.high?39:68)?1:0
  this.origin.copy(this.snapshot)
  u.vicinity.value=t.texture
  u.earlierVicinity.value=this.fraction===1?t.texture:this.targets[was].texture
  u.localFade.value=this.fraction
  this.pending=-1
 }
 local(cam,dt){
  const w=this.world,u=this.U,at=cam.position
  if(this.size!==(w.high?384:160))this.resetLocal()
  if(this.front<0){this.startCube(at);this.drawFaces(6);return}
  const dist=this.origin.distanceTo(at),threshold=w.high?24:43
  // Cancel the back buffer only after a camera cut. Releasing it while
  // both complete views are crossfading would overwrite the old view.
  if(this.pending!==-1&&this.snapshot.distanceTo(at)>5)this.pending=-1
  if(this.fraction<1){
   this.fraction=dist>threshold*1.45?1:Math.min(1,this.fraction+dt/.37)
   u.localFade.value=T.MathUtils.smoothstep(this.fraction,0,1)
   if(this.fraction<1)return
   u.earlierVicinity.value=u.vicinity.value
  }
  if(this.pending===-1&&dist>threshold)this.startCube(at)
  if(this.pending!==-1)this.drawFaces(1)
 }
 // The virtual camera reverses X, retaining the original upward axis.
 // Fit its frustum to the physical pane.  The bounding rectangle is
 // conservative when the near plane clips one or more of the corners.
 rangeOf(s,cam){
  let l=1,r=-1,b=1,t=-1
  const e=cam.projectionMatrix.elements
  const p=this.point4
  const chunks=this.clip
  let k=0
  for(const a of [-1,1])for(const h of [-1,1]){
   p.copy(s.center).addScaledVector(s.across,(s.wide+.085)*a).addScaledVector(s.vertical,(s.tall+.081)*h)
   const v=chunks[k++].set(p.x,p.y,p.z,1).applyMatrix4(this.mat)
   if(v.w>.035){
    const x=-v.x/v.w-2*e[8],y=v.y/v.w
    l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
   }
  }
  for(let i=0;i<4;i++)for(const j of [i^1,i^2]){
   let a=chunks[i],c=chunks[j]
   if(a.w<=.035&&c.w>.035){
    const k=(.035-a.w)/(c.w-a.w)
    const x=-(a.x+k*(c.x-a.x))/.035-2*e[8],y=(a.y+k*(c.y-a.y))/.035
    l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
   }
  }
  if(l>=r||b>=t||r<-.995||t<-.995||l>.995||b>.995)return null
  // Snap to 96 by 54 source pixels for a stable projection during a turn.
  return [Math.max(-1,Math.floor(l*10-.45)/10),Math.min(1,Math.ceil(r*10+.45)/10),
   Math.max(-1,Math.floor(b*10-.45)/10),Math.min(1,Math.ceil(t*10+.45)/10)]
 }
 projected(s,cam,m,offset,extent){
  const tar=m.getRenderTarget()
  // Overscan the glass, including when a projected panel extends past
  // a viewport edge. The inner 1920 × 1080 keep the original texel pitch.
  // Without a guard band the reflection switched to a distant cube on
  // the outer twelve screen pixels, even on unbroken glazing.
  if(s.twin){
   tar.setSize(1984,1116)
   const enlarged=this.guardCamera.copy(cam,false)
   const e=enlarged.projectionMatrix.elements
   for(const j of [0,5,8,9])e[j]*=30/31
   enlarged.projectionMatrixInverse.copy(enlarged.projectionMatrix).invert()
   cam=enlarged
  }else tar.setSize(1920,1080)
  this.mat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  const range=this.rangeOf(s,cam)
  if(!range)return null
  const [l,r,b,t]=this.allPanes?[-1,1,-1,1]:range
  const x=(r-l)*.5,y=(t-b)*.5
  // Keep the physical raster projection. An off-axis *culling* matrix
  // can elide the same objects without shifting subpixel foliage edges.
  const w=Math.round(tar.width*x),h=Math.round(tar.height*y)
  const left=Math.round((1.+l)*.5*tar.width),bottom=Math.round((1.+b)*.5*tar.height)
  tar.scissor.set(left,bottom,w,h);tar.scissorTest=true
  offset.set(left/tar.width,bottom/tar.height)
  extent.set(w/tar.width,h/tar.height)
  return cam
 }
 // If the two panes exchange rank, keep their optical state in the
 // same slots. Each slot owns its own scissor, guard band and camera.
 paneView(s,m,cam,plane,matrix,offset,extent){
  m.position.copy(s.center).addScaledVector(s.n,.008)
  m.quaternion.setFromUnitVectors(this.axis,s.n);m.updateMatrixWorld()
  plane.set(s.n.x,s.n.y,s.n.z,-s.center.dot(s.n))
  const view=this.projected(s,cam,m,offset,extent)
  if(!view)return false
  const w=this.world
  this.withoutGlass(()=>m.onBeforeRender(w.env.renderer,w.scene,view))
  matrix.multiplyMatrices(m.material.uniforms.textureMatrix.value,this.mat.copy(m.matrixWorld).invert())
  return true
 }
 update(cam,dt){
  const u=this.U,w=this.world
  this.local(cam,dt)
  if(!w.high){u.liveGlass.value=u.returnAmount.value=0;this.second=null;return}
  cam.updateMatrixWorld()
  const p=cam.position
  const v=cam.getWorldDirection(new T.Vector3())
  this.frustum.setFromProjectionMatrix(this.mat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  let best=0,candidate=null,intensity=0
  const pairs=[]
  const delta=new T.Vector3(),hit=new T.Vector3()
  for(let s of this.surfaces){
   if(s.center.distanceToSquared(p)>((s.broad?51:44)+s.sphere.radius)**2||!this.frustum.intersectsSphere(s.sphere))continue
   delta.subVectors(p,s.center)
   // A 24 m facade may have its centre behind the viewer even while the
   // door right in front fills the screen. Determine the point on its
   // oriented envelope nearest the principal ray, including off-axis ends.
   const offset=delta.dot(s.n),towards=-s.n.dot(v)
   if(offset<=.035||offset>(s.broad?49:42)||towards<-.408)continue
   hit.copy(delta).addScaledVector(v,Math.min(61,offset/Math.max(towards,.109)))
   const x=T.MathUtils.clamp(hit.dot(s.across),-s.wide,s.wide)
   const y=T.MathUtils.clamp(hit.dot(s.vertical),-s.tall,s.tall)
   delta.addScaledVector(s.across,-x).addScaledVector(s.vertical,-y)
   const r=Math.max(.005,delta.length())
   let facing=delta.dot(s.n)/r
   if(facing<.022||r>(s.broad?49:42)||s.sphere.radius<1.026)continue
   const aim=-v.dot(delta)/r
   // Select by the angular size of glass, not that of the entire facade.
   // Tight turns and a close walk alongside long windows keep a separate
   // fade. Choosing the mirror must not dim a reflection at its center.
   const amount=s.area/(4*s.wide*s.tall)
   const projected=s.area*facing/(r*r)*Math.min(1,.4+.93*amount)
   let fade=(1.-T.MathUtils.smoothstep(r,s.broad?30:23,s.broad?49:42))*T.MathUtils.smoothstep(facing,.022,.23)
   fade*=T.MathUtils.smoothstep(-s.n.dot(v),-.38,.21)*T.MathUtils.smoothstep(aim,-.29,.38)
   fade*=T.MathUtils.smoothstep(projected,.002,.029)
   let score=fade*projected/(.36+projected)*(.072+.928*Math.max(0,aim)**7)
   // Near the horizon, parallax in a tree or bench is more visible
   // than the angular change across the distant sky. This affects
   // competition for a projection, never the reflectance of a pane.
   const above=(s.center.y-s.tall-p.y)/r
   const priority=s.broad?1.-.63*T.MathUtils.smoothstep(above,.027,.181):1
   score*=priority
   const entry=this.allowSecond&&s.twin
   if(this.active===s)score*=1.135
   if(score<=0||score<=best&&!entry)continue
   const extent=this.rangeOf(s,cam)
   if(!extent)continue
   if(score>best){best=score;candidate=s;intensity=fade}
   if(entry&&r<(s.broad?44:34)&&projected>.0055){
    const [l,h,b,t]=extent
    const ratio=.25*(h-l)*(t-b)
    // Both very small and very oblique panes can safely keep using the
    // previously captured cubemap. Avoid paying for a second full pass.
    const incoming=fade*(1.-T.MathUtils.smoothstep(r,s.broad?30:19,s.broad?44:34))*
     T.MathUtils.smoothstep(projected,.0055,.034)*T.MathUtils.smoothstep(ratio,.005,.019)
    if(incoming>.021)pairs.push({s,fade:incoming,importance:incoming*priority*(.157+Math.min(.84,ratio))*(this.second===s?1.26:1.)})
   }
  }
  let next=null,blend=0
  if(candidate?.twin){
   let max=0
   for(const e of pairs){
    if(e.s.key!==candidate.key||e.s===candidate||e.importance<=max)continue
    if(e.s.n.dot(candidate.n)>.991&&Math.abs(e.s.center.dot(e.s.n)-candidate.center.dot(e.s.n))<.076)continue
    max=e.importance;blend=e.fade;next=e.s
   }
  }
  // The previously secondary plane can become the only one in view.
  // Carry its confidence across instead of flashing back to the cube.
  if(candidate&&candidate===this.second&&this.active!==candidate){
   if(next===this.active){
    const sel=candidate,a=intensity
    candidate=next;intensity=blend
    next=sel;blend=a
   }else{
    this.active=candidate
    u.liveGlass.value=u.returnAmount.value
    this.second=null;u.returnAmount.value=0
   }
  }
  if(next&&next===this.active&&this.active!==candidate&&this.second!==candidate){
   // Retain the first reflection and fade in a second as we approach.
   const sel=candidate,a=intensity
   candidate=next;intensity=blend
   next=sel;blend=a
  }
  const change=(s,next,amount,target)=>{
   if(s!==next&&amount.value>.025&&s){
    amount.value=Math.max(0,amount.value-dt*6.1)
    return s
   }
   amount.value=Math.min(1,T.MathUtils.damp(amount.value,target,15,dt))
   return next
  }
  this.active=change(this.active,candidate,u.liveGlass,intensity)
  if(this.active===next)next=null
  this.second=change(this.second,next,u.returnAmount,next?blend:0)
  const main=this.active
  if(!main||u.liveGlass.value<.012||!this.paneView(main,this.mirror,cam,u.pane.value,u.glassMatrix.value,u.reflectOffset.value,u.reflectExtent.value))u.liveGlass.value=0
  const aux=this.second
  if(!aux||aux===main||u.returnAmount.value<.012||!this.paneView(aux,this.secondMirror,cam,u.returnPlane.value,u.returnMatrix.value,u.returnOffset.value,u.returnExtent.value))u.returnAmount.value=0
 }
}

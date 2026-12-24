import * as T from 'three'
import {ambientCube} from './volume.js'
import {air,occlusion,output} from './light.js'

// One fixed, bent axis, a tapered woody core and whorls of separate,
// three-dimensional needles. A shoot has a unique orientation, length,
// axial torque, pigment and droop. No basis vector faces the observer.
export const closeShoot=/* glsl */`
 float branchDistance(vec2 tone){
  return 1.64+1.39*fract(tone.x*83.673+tone.y*61.731);
 }
 float branchMix(vec2 tone,float d){
  float a=branchDistance(tone);
  return 1.-smoothstep(a,a+.42,d);
 }
`
const vertex=/* glsl */`
 ${ambientCube}
 ${closeShoot}
 attribute vec4 germ,spine,crossArm;
 attribute vec2 tint;
 uniform vec3 visitor;
 uniform float clockTime;
 varying vec3 P,N,irradiance;
 varying vec2 color;
 varying float light;
 void main(){
  vec3 origin=modelMatrix[3].xyz;
  vec3 root=(modelMatrix*vec4(germ.xyz,1.)).xyz;
  float close=branchMix(vec2(germ.w,spine.w),length(root-visitor));
  vec3 axis=normalize(spine.xyz);
  vec3 b=normalize(crossArm.xyz);
  vec3 side=normalize(cross(axis,b));
  float lengthM=length(spine.xyz);
  float h=position.y;
  float key=crossArm.w;
  float warp=key*6.283185+h*(fract(key*41.261)-.5)*1.35;
  vec3 transverse=b*cos(warp)+side*sin(warp);
  vec3 other=cross(axis,transverse);
  mat3 L=mat3(transverse,axis,other);
  float fade=sqrt(close);
  vec3 p=L*vec3(position.x*fade,h,position.z*fade);
  p+=h*4.*(1.-h)*(b*.042+side*(key-.5)*.14);
  vec4 wp=modelMatrix*vec4(germ.xyz+lengthM*p,1.);
  mat3 B=mat3(modelMatrix);
  vec3 n=L*normal;
  N=normalize(B*(n/vec3(dot(B[0],B[0]),dot(B[1],B[1]),dot(B[2],B[2]))));
  float factor=clamp(abs(modelMatrix[1].y)*1.85,.17,1.);
  float sway=clamp((germ.y+lengthM*p.y)/18.,0.,1.)*factor;
  float t=clockTime*.82;
  float gust=sin(t*1.81+origin.x*.108+origin.z*.156)+.63*sin(t*.67+origin.z*.72);
  wp.x+=.046*gust*sway*sway;
  wp.z+=.032*sin(t+origin.z*.91)*sway;
  float flutter=.014*sin(wp.x*1.37+wp.z*.32+t*2.53)+.012*sin(wp.z*2.25+wp.x*.46+t*3.61);
  wp.xy+=vec2(.82,1.02)*flutter*.53*h*factor;
  P=wp.xyz;
  color=tint;
  color.x*=.79+key*.39;
  light=germ.w*(.6+.4*spine.w);
  irradiance=probe(P,origin.y,normalize(vec3(N.x,.67+.5*abs(N.y),N.z)));
  gl_Position=projectionMatrix*viewMatrix*wp;
  if(close<=0.)gl_Position=vec4(-2.,-2.,-2.,1.);
 }`
const fragment=/* glsl */`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 ${occlusion}
 uniform vec3 spruce;
 uniform float enableProbes;
 varying vec3 P,N,irradiance;
 varying vec2 color;
 varying float light;
 void main(){
  vec3 v=cameraPosition-P;
  float d=length(v);v/=d;
  vec3 n=normalize(N);
  float stem=step(1.5,color.y);
  vec3 c=mix(spruce*vec3(.71,.783,.76)*mix(vec3(.73,.91,1.04),vec3(1.27,1.14,.90),min(1.,color.y)),vec3(.182,.091,.039),stem)*light*color.x;
  if(stem>.5){
   float bud=smoothstep(2.47,2.79,color.y);
   float fibre=noise(P.xy*343.+P.z*137.);
   c*=mix(vec3(.89,.96,1.08),vec3(.61,1.31,.64),bud)*(.72+fibre*.58);
  }
  float shadow=vis(P+sun*.071,n*.42);
  n=(dot(n,v)<0.&&stem<.5)?-n:n;
  float nl=dot(n,sun);
  float fwd=pow(sat(dot(-v,sun)),3.);
  vec3 transmit=vec3(1.,.99,.73)*(.14+.63*fwd)*(.6+.59*abs(nl))*(1.-stem);
  /*:dec.needles*/
  vec3 direct=c*(.12+.69*sat(nl)+transmit);
  vec3 h=normalize(sun+v);
  direct+=vec3(.027*pow(sat(dot(h,n)),22.));
  direct*=vec3(2.66,2.2,1.49)*shadow;
  vec3 indirect=c*vec3(.38,.48,.56);
  if(viewMode!=3&&enableProbes>.5)indirect=c*(irradiance*1.01+vec3(.055,.092,.075)*(1.-.5*stem));
  /*:end*/
  vec3 col=direct+indirect;
  if(viewMode==1)col=indirect;
  if(viewMode==2)col=direct;
  /*:dec.needleDebug*/
  if(viewMode==4)col=irradiance;
  /*:end*/
  if(viewMode==5)col=vec3(shadow);
  if(viewMode==0||viewMode==3)col=aerial(col,-v,d);
  ${output}
 }`
// Both ranges come from *identical* seeds. The last metre splits the
// longitudinal ridge into real facets, rounds the petiole and fits the
// same arch with seven stations. Farther out we keep two linear spans.
function cluster(refine){
 const P=[],N=[],C=[],indices=[]
 let seed=462157
 const U=(min=0,max=1)=>min+(max-min)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const V=(x,y,z)=>new T.Vector3(x,y,z),radial=a=>V(Math.cos(a),0,Math.sin(a))
 function end(p,n,c,q){P.push(...p);N.push(...n);C.push(c,q)}
 const levels=refine?12:5,sectors=refine?8:4
 for(let k=0;k<=levels;k++){
  const u=k/levels,h=u*.919
  for(let j=0;j<sectors;j++){
   const d=radial(j*2*Math.PI/sectors)
   const r=(.0064-.0041*h+Math.pow(Math.max(0,1-11*u),2)*.0019)*(k===levels?.18:1.)
   end(V(0,h,0).addScaledVector(d,r),d,.86+.18*u+.11*Math.cos(j*2*Math.PI/sectors),2+u)
   if(k){
    const l=(k-1)*sectors+j,b=l-j+(j+1)%sectors
    indices.push(l,b,b+sectors,l,b+sectors,l+sectors)
   }
  }
 }
 const n=38
 for(let i=0;i<n;i++){
  const z=(i+U(.17,.82))/n,base=z*.861+.009
  const phi=i*2.39996323+U(-.21,.29)
  const forward=U(.48,1.15)+Math.pow(z,2)*.77
  const green=U(.66,1.12)
  const count=U()>.52?6:4
  for(let j=0;j<count;j++){
   const a=phi+U(-.54,.54)
   const e=radial(a),x=radial(a+Math.PI*.5)
   const dir=e.clone().add(V(0,forward+U(-.49,.58),0)).normalize()
   const len=U(.153,.266)*(.85+Math.sin(z*3.12)*.287)-.066*z
   const r=U(.00241,.00567)
   const stem=V(0,base,0).addScaledVector(e,.00183)
   const outward=V(0,1,0).cross(x).addScaledVector(dir,-.43).normalize()
   const w=x.clone().addScaledVector(outward,U(-.91,.91)).normalize()
   const row=dir.clone().cross(w).normalize()
   const q=U(.09,.79),flip=U()<.5?-1:1
   const bend=outward.clone().multiplyScalar(len*U(.018,.08)).addScaledVector(x,len*U(-.045,.051))
   const delta=U(-.61,.55)
   const shape=refine?[0,.098,.259,.461,.615,.775,.914,1.]:[0,.54,1.]
   const countAcross=refine?3:2
   const across=refine?[-1,0,1]:[-1,1]
   for(let k=0;k<shape.length;k++){
    const t=shape[k],tip=t===1.
    const pt=stem.clone().addScaledVector(dir,len*t).addScaledVector(bend,4*t*(1-t))
    const axis=dir.clone().multiplyScalar(len).addScaledVector(bend,4-8*t).normalize()
    const acrossDirection=w.clone().addScaledVector(row,delta*t).normalize()
    const outside=axis.clone().cross(acrossDirection).multiplyScalar(flip).normalize()
    const radius=r*(.66+.45*Math.sin(Math.PI*t**.736))*Math.min(1,1.44*Math.pow(Math.max(0.,1-t),.524))
    const at=P.length/3
    const scale=green*(.59+.56*t+.31*t*t)
    for(let l=0;l<(tip?1:countAcross);l++){
     const side=tip?0:across[l]
     const center=refine&&side===0
     const p=pt.clone().addScaledVector(acrossDirection,side*radius)
     if(center)p.addScaledVector(outside,.331*radius)
     const norm=outside.clone().addScaledVector(acrossDirection,side*.642).normalize()
     end(p,norm,scale*(1.+side*.048+(center&&!tip?.077:0.)),q+.193*t)
    }
    if(k){
     for(let l=0;l<countAcross-1;l++){
      const b=at-countAcross+l
      indices.push(b,b+1,tip?at:at+l)
      if(!tip)indices.push(at+l,b+1,at+l+1)
     }
    }
   }
  }
 }
 return {attributes:{position:new T.Float32BufferAttribute(P,3),normal:new T.Float32BufferAttribute(N,3),tint:new T.Float32BufferAttribute(C,2)},index:new T.Uint16BufferAttribute(indices,1)}
}
function data(base){
 const p=base.attributes.position.array,c=base.attributes.uv1.array
 const n=base.attributes.position.count/6,layout=new Float32Array(n*12)
 const arm=new T.Vector3(),axis=new T.Vector3(),a=new T.Vector3()
 for(let i=0;i<n;i++){
  const j=i*18,o=i*12
  arm.fromArray(p,j+6).sub(a.fromArray(p,j)).normalize()
  axis.fromArray(p,j+12).sub(a.fromArray(p,j+3))
  a.addScaledVector(axis,.042).toArray(layout,o)
  axis.multiplyScalar(.958)
  axis.toArray(layout,o+4)
  arm.toArray(layout,o+8)
  layout[o+3]=c[o];layout[o+7]=c[o+1]
  layout[o+11]=((Math.imul(i+913,2654435761)^Math.imul(i,60493))>>>0)/4294967296
 }
 return layout
}
function renderable(env,t,pattern){
 const g=new T.InstancedBufferGeometry()
 const n=t.fans.length/12
 for(const [key,a]of Object.entries(pattern.attributes))g.setAttribute(key,a)
 g.setIndex(pattern.index)
 const packet=new T.InstancedInterleavedBuffer(new Float32Array(n*12),12,1)
 packet.setUsage(T.DynamicDrawUsage)
 for(const [k,offset]of [['germ',0],['spine',4],['crossArm',8]]){
  g.setAttribute(k,new T.InterleavedBufferAttribute(packet,4,offset))
 }
 g.instanceCount=0
 const mat=t.needles
 const o=new T.Mesh(g,mat)
 o.userData.noShadow=true
 o.name='Needles.'+t.s
 o.frustumCulled=false
 o.matrixAutoUpdate=false;o.matrix.copy(t.matrix)
  // Created lazily under a stationary canopy, after its initial traversal.
  o.matrixWorldNeedsUpdate=true
 o.visible=false
 // The primary picking proxy is still the continuous canopy envelope.
 o.raycast=()=>{}
 return o
}
export function makeSpruce(grove){
 const packed=new WeakMap(),pattern=cluster(false),fine=cluster(true),last=new T.Vector3(1e5,1e5,1e5),aim=new T.Vector3()
 const env=grove.world.env
 const trees=grove.trees.filter(t=>t.kind===4&&t.local),spans=new Map()
 for(const g of grove.groups)if(g.kind===4&&g.band===4&&g.local){
  const geom=g.leaf.geometry
  for(const t of g.match)spans.set(t,geom)
 }
 // Share the decoded axial data before the walk starts. Precompile the
 // actual draw signature, including the linear HDR output target.
 for(const t of trees){
  const span=spans.get(t)
  if(!span)throw Error('松枝几何缺失')
  if(!packed.has(span))packed.set(span,data(span))
  t.fans=packed.get(span)
  t.needles=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment,
   uniforms:{...env.U,spruce:{value:t.color}}})
  grove.firstNeedle??=t.needles
 }
 return function update(here,forward,projection,force,all){
  if(!force&&!all&&last.distanceToSquared(here)<.043&&forward.dot(aim)>.993)return
  last.copy(here);aim.copy(forward)
  const cone=Math.cos(Math.atan(Math.hypot(1/projection[0],1/projection[5]))+.134)
  for(const t of trees){
   const d=Math.hypot(t.x-here.x,t.y+here.z)
   if(all||d>6.+2.14*t.r){
    if(t.fir){t.fir.visible=false;t.detail.visible=false}
    continue
   }
   if(!t.fir){
    t.fir=renderable(grove.world.env,t,pattern)
    t.detail=renderable(grove.world.env,t,fine)
    t.detail.name='Tip.'+t.s
    grove.primary.add(t.fir,t.detail)
   }
   const src=t.fans,A=t.matrix.elements
   const x=A[12]-here.x,y=A[13]-here.y,z=A[14]-here.z
   const g=t.fir.geometry,packet=g.attributes.germ.data,dst=packet.array
   const detail=t.detail.geometry,close=detail.attributes.germ.data,top=close.array
   let at=0,to=0
   for(let i=0;i<src.length;i+=12){
    const dy=y+src[i+1]*A[5]
    if(Math.abs(dy)>3.75)continue
    const dx=x+src[i]*A[0]+src[i+2]*A[8]
    const dz=z+src[i]*A[2]+src[i+2]*A[10]
    const r2=dx*dx+dy*dy+dz*dz
    if(r2>14.0625)continue
    // Conservative object radius plus the eye displacement to the next update.
    if(dx*aim.x+dy*aim.y+dz*aim.z<cone*Math.sqrt(r2)-.989)continue
    const key=src[i+3]*83.673+src[i+7]*61.731
    const r=2.34+1.39*(key-Math.floor(key))
    if(r2>r*r)continue
    // Full cross section where the projected needle width exceeds a
    // few pixels. The nearest guard band uses the same endpoints and key.
    const fraction=src[i+11]
    const limit=Math.min(1.596,1.92*A[5])*(.77+.37*fraction)
    if(r2<limit*limit){
     for(let k=0;k<12;k++)top[to++]=src[i+k]
    }else{
     for(let k=0;k<12;k++)dst[at++]=src[i+k]
    }
   }
   if(at){
    packet.clearUpdateRanges()
    packet.addUpdateRange(0,at)
    packet.needsUpdate=true
   }
   if(to){
    close.clearUpdateRanges()
    close.addUpdateRange(0,to)
    close.needsUpdate=true
   }
   detail.instanceCount=to/12
   t.detail.visible=!!to
   t.fir.visible=!!at
   g.instanceCount=at/12
  }
 }
}

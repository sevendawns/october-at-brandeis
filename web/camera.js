import * as T from 'three'
import {optics} from './lens.js'
import {rayIntegral,opticalPath} from './slant.js'
import {pattern,reprojection} from './temporal.js'
const U=value=>({value})
const vert=/*glsl*/`varying vec2 vUv;
 void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}`
const exposure=/*glsl*/`
 uniform sampler2D master,history;
 uniform float dt,ev;
 uniform bool manual;
 void main(){
  float avg=0.,weight=0.,bright=0.;
  // A sparse 1x1 meter. Use an area-weighted logarithmic reading including
  // very dim stone corridors. A small window onto sky must retain detail.
  for(int j=0;j<16;++j)for(int i=0;i<28;++i){
   vec2 s=(vec2(float(i),float(j))+.5)/vec2(28.,16.);
   vec3 tex=textureLod(master,s,0.).rgb;
   float lum=clamp(dot(tex,vec3(.2126,.7152,.0722)),.00036,3.);
   float w=1.-.89*dot(s-.5,s-.5);
   weight+=w;avg+=log2(lum)*w;
   bright+=smoothstep(.18,.86,lum)*w;
  }
  /*:dec.eveningMeter*/
  float bias=log2(.150)-avg/weight;
  float high=smoothstep(.016,.203,bright/weight);
  float correction=clamp(bias*.358+.458*max(0.,bias-1.50),-.27,4.48);
  correction-=.34*high*smoothstep(1.43,3.4,correction);
  /*:end*/
  vec3 previous=texture2D(history,vec2(.5)).rgb;
  // Separate coarse and residual EV prevents half-float rounding from
  // freezing the last few tenths of a stop at high refresh rates.
  float prior=previous.g+previous.b;
  float goal=manual?ev:(ev+correction);
  /*:dec.eveningRate*/
  float rate=prior>goal?1.96:1.026;
  /*:end*/
  float next=(previous.r<.10||manual)?goal:mix(prior,goal,1.-exp(-dt*rate));
  float coarse=floor(next*32.)/32.;
  gl_FragColor=vec4(exp2(next),coarse,next-coarse,1.);
 }`
const bloom=/*glsl*/`
 uniform sampler2D master;
 uniform vec2 pixel;
 uniform float opticWeight;
 varying vec2 vUv;
 void main(){
  vec3 sum=vec3(0.);
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
   vec2 s=(vec2(float(i),float(j))-1.)*1.45*pixel;
   vec3 c=textureLod(master,vUv+s,0.).rgb;
   vec3 legacy=min(max((c-1.19),vec3(0.)),vec3(4.28));
   float key=dot(c,vec3(.2126,.7152,.0722));
   float fraction=smoothstep(.59,1.62,key)*max(0.,1.-.72/max(.001,key));
   vec3 light=c*fraction/(1.+.009*key);
   sum+=mix(legacy,light,opticWeight);
  }
  gl_FragColor=vec4(sum/9.,1.);
 }`
const final=/*glsl*/`
 precision highp sampler3D;
 uniform sampler3D response;
 uniform vec2 pixel,screenSlope;
 uniform float nearPlane,farPlane;
 uniform sampler2D master,history,depthMap,haze;
 /*:dec.flurry*/ /*:end*/
 uniform float aoStrength,bloomStrength,grain;
 uniform bool ungraded,post,debugContact,manual;
 ${opticalPath}
 ${optics}
 varying vec2 vUv;
 float fetchZ(vec2 p){
  float z=textureLod(depthMap,p,0.).r;
  return nearPlane*farPlane/((nearPlane-farPlane)*z+farPlane);
 }
 vec3 positionAt(vec2 uv){
  return vec3((2.*uv-1.)*screenSlope,-1.)*fetchZ(uv);
 }
 // Screen-space occlusion is restricted to a 16 cm neighbourhood.
 // The normal is chosen from the neighbour with the smaller depth discontinuity.
 float contact(vec2 uv,vec3 center,float jitter){
  if(center.z< -24.)return 1.;
  vec3 a=positionAt(uv+vec2(pixel.x,0.))-center;
  vec3 b=center-positionAt(uv-vec2(pixel.x,0.));
  vec3 c=positionAt(uv+vec2(0.,pixel.y))-center;
  vec3 d=center-positionAt(uv-vec2(0.,pixel.y));
  vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
  float radius=.16;
  vec2 extent=radius/(2.*screenSlope*max(.4,-center.z));
  float v=0.;
  vec2 dir=vec2(cos(jitter),sin(jitter));
  for(int i=0;i<12;i++){
   dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
   float t=(float(i)+.89)/12.;
   vec3 q=positionAt(uv+dir*extent*(t*t*.86+.14*t))-center;
   float dist=max(.0006,length(q));
   v+=max(0.,dot(n,q)/dist-.08-.0016/dist)*(1.-smoothstep(.0,radius,dist));
  }
  return 1.-min(.41,v*(aoStrength/12.))*(1.-smoothstep(13.,24.,-center.z));
 }
 vec3 spread(vec2 uv){
  vec3 c=texture2D(haze,uv).rgb*.16;
  for(int i=0;i<8;i++){
   float a=float(i)*.785398;
   vec2 e=vec2(cos(a),sin(a))*pixel;
   c+=textureLod(haze,uv+e*4.7,0.).rgb*.065;
   c+=textureLod(haze,uv+e*11.85,0.).rgb*.04;
  }
  return c;
 }
 void main(){
  vec3 col=texture2D(master,vUv).rgb;
  float seed=fract(52.982*fract(.06711056*gl_FragCoord.x+.00583715*gl_FragCoord.y));
  float occ=1.;
  vec3 dust=vec3(0.);
  if(post){
   if(opticWeight>0.&&!noResolve)col=mix(col,localDetail(vUv,col),opticWeight);
   if(aoStrength>.01)occ=contact(vUv,positionAt(vUv),seed*6.2831853);
   col*=occ;
   if(airShare>.0001){
    dust=scatterAt(positionAt(vUv),vUv);
    col+=dust;
   }
   if(bloomStrength>.00001){
    vec3 halo=vec3(0.);
    if(opticWeight<1.)halo=spread(vUv);
    if(opticWeight>0.)halo=mix(halo,glare(vUv)*1.58,opticWeight);
    col+=halo*bloomStrength;
    float flux=lensY(col);
    col*=1.-opticWeight*bloomStrength*1.58*smoothstep(.59,1.62,flux)*max(0.,1.-.72/max(.001,flux));
   }
   vec2 p=2.*vUv-1.;
   col*=1.-.063*dot(p,p);
  }
  /*:dec.falling*/ /*:end*/
  float mult=texture2D(history,vec2(.5)).r;
  vec3 c=max(vec3(0.),col*mult);
  /*:dec.optics*/
  if(!manual&&post){
   // Compress only the adapted toe and shoulder, never the reference view
   // or the linear lighting passes. Keep colour ratios as gain rises.
   float mx=max(c.r,max(c.g,c.b));
   float k=smoothstep(1.5,3.6,log2(mult));
   float h=max(mx-1.24,0.);
   c*=1.-(h-h/(1.+.084*k*h))/max(.0001,mx);
   c*=1.+(.18+.14*k)*(1.-smoothstep(.001,.056,mx));
  }
  /*:end*/
  if(ungraded){
   float mx=max(c.r,max(c.g,c.b));float w=.74;
   if(mx>w){
    float h=1.-(1.-w)*(1.-w)/(mx+1.-2.*w);
    c*=h/mx;
    c=mix(c,vec3(h),1.-1./(1.+.22*(mx-h)));
   }
  }else{
   vec3 addr=clamp(log2(1.+c*64.)/log2(2049.),0.,1.);
   vec3 display=texture(response,(addr*47.+.5)/48.).rgb;
   c=opticWeight>0.?mix(display,restoreChromaticity(display,c),opticWeight):display;
  }
  if(debugContact)c=vec3(occ);
  else if(viewAir)c=dust*24.;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(seed-.5)*grain;
 }`
function target(width=1,height=1,opt={}){
 return new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,...opt})
}
export class CameraPipeline{
 constructor(env,renderer,cam,params){
  this.env=env;this.r=renderer;this.cam=cam;this.params=params
  this.geom=new T.BufferGeometry()
  this.geom.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  this.view=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  this.targets=[target(),target()]
  this.haze=target(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  this.air=target(1,1,{format:T.RGFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  this.a=0;this.cache=new Map()
  this.jitter=0;this.frame=0;this.valid=false;this.oldmode=-1
  this.buffers=[target(),target()]
  this.vp=new T.Matrix4();this.prevVP=new T.Matrix4();this.prevPos=new T.Vector3()
  this.prevDir=new T.Quaternion();this.back=new T.Matrix4()
  this.U={master:U(null),history:U(null),haze:U(this.haze.texture),depthMap:U(null),response:U(null),manual:U(params.has('fixed')),dt:U(.016),ev:U(Number(params.get('ev')||.52)),post:U(true),ungraded:U(false),debugContact:U(false),grain:U(.0058),aoStrength:U(1.46),bloomStrength:U(.018),pixel:U(new T.Vector2()),screenSlope:U(new T.Vector2()),nearPlane:U(cam.near),farPlane:U(cam.far)}
  const {mat0,mat1,sun,sm0,sm1,airShare}=env.U
  Object.assign(this.U,{opticWeight:U(0),noResolve:U(params.has('norenderdetail'))})
  Object.assign(this.U,{mat0,mat1,sun,sm0,sm1,airShare,eyeMatrix:U(cam.matrixWorld),pathMap:U(this.air.texture),viewAir:U(params.has('showair'))})
  Object.assign(this.U,{accum:U(null),backward:U(this.back),trust:U(0)})
  const screen=src=>{
   const mat=new T.ShaderMaterial({uniforms:this.U,vertexShader:vert,fragmentShader:src,depthTest:false,depthWrite:false})
   const mesh=new T.Mesh(this.geom,mat)
   mesh.frustumCulled=false
   return mesh
  }
  this.path=screen(rayIntegral)
  this.aa=screen(reprojection);this.expose=screen(exposure);this.final=screen(final);this.glow=screen(bloom)
  this.r.info.autoReset=false
 }
 async grade(name='base'){
  this.U.ungraded.value=name==='original'
  if(name==='original')name='medium'
  if(!this.cache.has(name)){
   const response=await fetch('assets/gi/agx-'+name+'.bin')
   if(!response.ok)throw Error('缺少显示变换 '+name)
   const data=new Uint16Array(await response.arrayBuffer())
   if(data.length!==48*48*48*4)throw Error('显示变换长度不匹配')
   const lut=new T.Data3DTexture(data,48,48,48)
   lut.format=T.RGBAFormat;lut.type=T.HalfFloatType;lut.minFilter=lut.magFilter=T.LinearFilter
   lut.needsUpdate=true;this.cache.set(name,lut)
  }
  this.U.response.value=this.cache.get(name)
 }
 resize(high){
  const size=this.r.getDrawingBufferSize(new T.Vector2())
  const {x,y}=size
  this.high=high;this.temporal=high&&!this.params.has('notaa');this.valid=false
  for(let t of this.buffers)t.setSize(this.temporal?x:1,this.temporal?y:1)
  this.main?.depthTexture?.dispose();this.main?.dispose()
  const depth=new T.DepthTexture(x,y,T.UnsignedIntType)
  this.main=target(x,y,{depthTexture:depth,depthBuffer:true,samples:high?4:2})
  this.U.pixel.value.set(1/x,1/y)
  this.U.master.value=this.main.texture;this.U.depthMap.value=depth
  this.haze.setSize(Math.max(1,x>>2),Math.max(1,y>>2))
  this.air.setSize(Math.ceil(x/3),Math.ceil(y/3))
  this.U.aoStrength.value=high&&!this.params.has('noao')?1.46:0.
  this.U.bloomStrength.value=high&&!this.params.has('nobloom')?(this.seasonGlow??.018):0
 }
 render(scene,dt){
  const r=this.r,cam=this.cam,u=this.U,mode=this.env.U.viewMode.value
  const useAA=this.temporal&&mode===0
  const sample=pattern[this.jitter]
  const proj=cam.projectionMatrix.elements,x=proj[8],y=proj[9]
  if(useAA){
   this.env.U.phase.value=this.jitter
   proj[8]+=1.65*u.pixel.value.x*sample[0];proj[9]+=1.65*u.pixel.value.y*sample[1]
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
   this.jitter=(this.jitter+1)%pattern.length
  }else this.env.U.phase.value=0
  u.airShare.value=!this.winter&&mode===0&&this.high&&!this.params.has('noair')&&!this.params.has('nopost')?this.env.U.chapelWeight.value:0
  this.env.U.linearPass.value=1
  r.setRenderTarget(this.main)
  const cuts=this.env.forest?.boles
  if(cuts){
   cuts.open(cam)
   try{r.render(scene,cam)}finally{cuts.close()}
  }else r.render(scene,cam)
  this.env.U.linearPass.value=0
  u.master.value=this.main.texture
  if(useAA){
   // Accumulation texels are centres on a stable output lattice.
   // Only the current raster samples are jittered. Including their phase in
   // the motion vector would drag the whole history with a stationary eye.
   proj[8]=x;proj[9]=y
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
   this.vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
   this.back.copy(this.vp).invert().premultiply(this.prevVP)
   const trusted=this.valid&&mode===this.oldmode&&this.prevPos.distanceTo(cam.position)<.9&&this.prevDir.angleTo(cam.quaternion)<.34
   u.trust.value=trusted?1.:0.
   const dest=this.buffers[1-this.frame]
   u.accum.value=this.buffers[this.frame].texture
   r.setRenderTarget(dest);r.render(this.aa,this.view)
   u.master.value=dest.texture
   this.prevVP.copy(this.vp);this.prevPos.copy(cam.position);this.prevDir.copy(cam.quaternion)
   this.frame=1-this.frame
  }
  this.env.U.phase.value=0
  this.valid=useAA;this.oldmode=mode
  u.screenSlope.value.set(1./cam.projectionMatrix.elements[0],1./cam.projectionMatrix.elements[5])
  u.dt.value=dt
  u.post.value=(mode===0||mode===3)&&!this.params.has('nopost')
  u.manual.value=mode!==0||this.params.has('fixed')||!!this.freezeExposure
  u.opticWeight.value=this.high&&u.post.value&&!u.manual.value&&!this.params.has('oldlens')&&!u.ungraded.value?(this.winter?1:this.env.U.chapelWeight.value):0
  let dst=this.targets[1-this.a],last=this.targets[this.a]
  this.a=1-this.a
  u.history.value=last.texture
  r.setRenderTarget(dst);r.render(this.expose,this.view)
  u.history.value=dst.texture
  if(u.post.value&&u.bloomStrength.value>0){r.setRenderTarget(this.haze);r.render(this.glow,this.view)}
  if(u.airShare.value>.0001){r.setRenderTarget(this.air);r.render(this.path,this.view)}
  if(this.flurries){
   u.snowOn.value=+(mode===0&&this.env.seasons.uniforms.stateChannels.value.w>.5)
   if(u.snowOn.value)this.flurries.draw(r,cam,useAA?sample:null)
  }
  r.setRenderTarget(null);r.render(this.final,this.view)
  u.airShare.value=0
 }
}

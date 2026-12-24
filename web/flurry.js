// December flurries. The world advances without any camera-dependent
// re-seeding. The visible sphere is smaller than each wrapped dimension,
// and fades well before its seam. Positions, angular lamp projections and
// the shelter test are in the same coordinates as the building receivers.
import * as T from 'three'
import {lookup} from './nocturne.js'
const V=value=>({value})
export const shielding=/*glsl*/`
 float rainShadow(vec3 p,vec3 a){
  float floorY=ceilingAt(a);
  if(p.y<floorY+.012)return 0.;
  float lip=underCover(a,p.y-.186);
  return (1.-smoothstep(.13,.79,lip))*smoothstep(.012,.28,p.y-floorY);
 }
`
export const windPath=/*glsl*/`
 // g contains fall speed, scale, initial phase and angular frequency.
 // These velocities describe a common moving air mass plus an individual
 // helical motion. The time is scene time, never the time of a film.
 vec3 movingCrystal(vec3 x,vec4 g,vec3 eye,float t,out vec3 velocity){
  float angle=t*g.w+g.z;
  float sway=.074+.046*g.y;
  float gust=.412*t+x.z*.143;
  float wobble=.306*t+x.x*.166+1.74;
  float k=angle*.681+1.65;
  vec3 drift=vec3(.176,-g.x,-.096);
  vec3 curl=vec3(sway*cos(angle)+.24*sin(gust),.043*sin(k),
                 sway*sin(angle)+.237*cos(wobble));
  velocity=drift+vec3(-sway*g.w*sin(angle)+.09888*cos(gust),.029283*g.w*cos(k),
       sway*g.w*cos(angle)-.072522*sin(wobble));
  vec3 box=vec3(64.,32.,64.);
  return eye+mod(x+t*drift+curl-eye+.5*box,box)-.5*box;
 }
`
const vertex=/*glsl*/`
 uniform float clockTime;
 uniform vec4 lightChannels;
 uniform vec3 sun;
 uniform vec2 px;
 attribute vec4 flutter;
 varying vec4 scattering,ellipse;
 varying vec2 streak;
 float sat(float a){return clamp(a,0.,1.);}
 ${lookup}
 ${shielding}
 ${windPath}
 vec3 floatingLight(vec3 p,vec3 eye,vec3 a){
  vec3 local=vec3(0.);
  ivec2 list=cluster(p);
  for(int j=list.x;j<list.x+list.y;j++){
   int id=int(recordAt(j>>2)[j&3]);
   int start=lampOffset+4*id;
   vec4 l=recordAt(start);
   vec3 delta=p-l.xyz;
   float d2=dot(delta,delta);
   if(d2>=l.w*l.w)continue;
   vec4 axis=recordAt(start+1),flux=recordAt(start+2);
   float d=sqrt(max(.00001,d2));
   vec3 dir=delta/d;
   float cone=photometry(axis,dir);
   float gain=1.-d2/(l.w*l.w);
   gain*=gain*cone/(d2+flux.w*flux.w);
   if(gain*flux.x<.00072)continue;
   float visibility=litFrom(id,dir,d,l.w,.77,-dir,flux.w);
   float scatter=.72+.64*pow(max(0.,dot(eye,dir)),3.);
   local+=flux.rgb*(gain*visibility*scatter);
  }
  float sky=smoothstep(.078,.77,skyCell(a).b);
  float lunar=.69+.284*pow(sat(dot(-eye,sun)),3.);
  vec3 ambient=vec3(.065,.102,.147)*lightChannels.x+lunarBeam*lunar*lightChannels.y;
  local=local*1.441/(vec3(1.)+.28*local);
  return ambient*(.678+.423*sky)+local*lightChannels.w;
 }
 void main(){
  gl_PointSize=1.;
  gl_Position=vec4(4.,4.,4.,1.);
  vec3 velocity;
  vec3 p=movingCrystal(position,flutter,cameraPosition,clockTime,velocity);
  vec3 delta=p-cameraPosition;
  float dist=length(delta);
  if(dist<.52||dist>=30.3||abs(delta.y)>15.68)return;
  vec3 view=mat3(viewMatrix)*delta;
  float d=-view.z;
  if(d<.34)return;
  vec4 clip=projectionMatrix*vec4(view,1.);
  if(any(greaterThan(abs(clip.xy),vec2(1.034)*d)))return;
  vec3 a=snowAddress(p.xz);
  float open=rainShadow(p,a);
  float hood=packedRegion(a).g;
  float opacity=open*(1.-.65*hood);
  opacity*=smoothstep(.52,1.67,dist)*(1.-smoothstep(15.8,30.3,dist));
  opacity*=1.-smoothstep(11.16,15.68,abs(delta.y));
  if(opacity<.008)return;
  // Project in metres. Aspect-neutral subpixel coverage, a short
  // exposure along the instantaneous direction, a defocus limit nearby.
  vec3 speed=mat3(viewMatrix)*velocity;
  float pixels=projectionMatrix[1][1]*.5/(px.y*d);
  vec2 path=(speed.xy+speed.z*view.xy/d)*pixels*.0093;
  float span=min(length(path),6.);
  vec2 direction=path/max(.00001,length(path));
  float extent=(.0036+.00684*flutter.y)*pixels;
  float radius=sqrt(.352+.117*extent*extent);
  float longR=sqrt(radius*radius+.095*span*span);
  float box=ceil(5.42*longR+.4);
  float ratio=extent*extent/max(.234,6.014*radius*longR);
  opacity*=clamp(ratio,.0,.938)*(.415+.371*flutter.y);
  if(opacity<.009)return;
  gl_PointSize=box;
  gl_Position=clip;
  ellipse=vec4(box,radius,longR,d);
  streak=vec2(direction.x,-direction.y);
  scattering=vec4(floatingLight(p,-delta/dist,a),opacity);
 }`
const fragment=/*glsl*/`
 varying vec4 scattering,ellipse;
 varying vec2 streak;
 uniform sampler2D depthMap;
 uniform vec2 px,subpixel;
 uniform float farPlane,nearPlane;
 void main(){
  vec2 delta=(gl_PointCoord-.5)*ellipse.x;
  vec2 axis=vec2(dot(delta,vec2(streak.y,-streak.x)),dot(delta,streak))/ellipse.yz;
  float gaussian=dot(axis,axis);
  if(gaussian>6.43)discard;
  float z=textureLod(depthMap,(gl_FragCoord.xy+subpixel)*px,0.).r;
  if(z<gl_FragCoord.z)discard;
  float stop=nearPlane*farPlane/((nearPlane-farPlane)*z+farPlane);
  float alpha=scattering.a*exp(-.5*gaussian)*smoothstep(.002,.079,stop-ellipse.w);
  gl_FragColor=vec4(scattering.rgb*alpha,alpha);
 }`
export const plate=/*glsl*/`
 uniform highp sampler2D flurry;
 uniform float snowOn;
`
export const blend=/*glsl*/`
 if(snowOn>.5){
  vec4 fall=texelFetch(flurry,ivec2(gl_FragCoord.xy),0);
  col=col*(1.-fall.a)+fall.rgb;
 }
`
export class Flurries{
 constructor({pipe,env,uniforms}){
  const n=43776
  let index=0x7a4c1f5d
  const random=()=>{index=(Math.imul(index,1664525)+1013904223)>>>0;return index/4294967296}
  const v=new Float32Array(3*n),f=new Float32Array(4*n)
  for(let i=0;i<n;i++){
   const a=3*i,b=4*i
   v[a]=random()*64;v[a+1]=random()*32;v[a+2]=random()*64
   const size=random()**1.771
   f[b]=.464+.437*size+.312*random()
   f[b+1]=size;f[b+2]=random()*6.283185;f[b+3]=1.272+1.45*random()
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(v,3))
  g.setAttribute('flutter',new T.BufferAttribute(f,4))
  const {pixel:px,nearPlane,farPlane,depthMap}=pipe.U
  const {sun,clockTime}=env.U
  const subpixel=this.subpixel=V(new T.Vector2())
  const material=new T.ShaderMaterial({name:'Snow through the lamps',depthWrite:false,depthTest:false,
    transparent:true,premultipliedAlpha:true,vertexShader:vertex,fragmentShader:fragment,
    uniforms:{...uniforms,sun,clockTime,nearPlane,farPlane,px,depthMap,subpixel}})
  this.cloud=new T.Points(g,material)
  this.cloud.frustumCulled=false
  // A transparent plate in linear light, composed after reprojection
  // and before photographic response. Never accumulate transient flakes
  // in the temporal history or bake them into static reflection probes.
  this.plate=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,
    magFilter:T.NearestFilter,minFilter:T.NearestFilter,generateMipmaps:false})
  this.colour=new T.Color()
  this.pipe=pipe
  this.pixels=0
  pipe.U.flurry=V(this.plate.texture)
  pipe.U.snowOn=V(0)
 }
 draw(r,cam,sample){
  const {pipe,plate}=this
  const {width,height}=pipe.main
  if(width!==plate.width||height!==plate.height)plate.setSize(width,height)
  this.pixels=width*height
  const sub=this.subpixel.value
  if(sample)sub.set(-.825*sample[0],-.825*sample[1])
  else sub.set(0,0)
  const old=r.getClearColor(this.colour),alpha=r.getClearAlpha()
  const clear=r.autoClear
  try{
   r.autoClear=false
   r.setClearColor(0,0);r.setRenderTarget(plate);r.clear(true,false,false)
   r.render(this.cloud,cam)
  }finally{r.setClearColor(old,alpha);r.autoClear=clear}
 }
 dispose(){
  this.plate.dispose();this.cloud.geometry.dispose();this.cloud.material.dispose()
 }
}

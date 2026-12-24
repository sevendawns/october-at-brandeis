// Winter at the inner notch of Chapel Pond. The mesh, light records and
// 128px octahedral occlusion maps share the surveyed tree's world frame.
import * as T from 'three'
import {air} from './light.js'
import {lookup,localFlux,veil} from './nocturne.js'

export async function readStar(request){
 const response=await request('pondstar.bin')
 const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const [version,seed,n,m,points,lights]=new Uint32Array(data,0,6)
 const bytes=24+4*(20*n+m+8*points+16*lights)+32768*lights
 if(version!==2||seed!==476337||data.byteLength!==bytes)throw Error('池畔树灯数据不匹配')
 let at=24
 function take(Type,count){
  const slice=new Type(data,at,count)
  at+=slice.byteLength
  return slice
 }
 return {rows:take(Float32Array,20*n),index:take(Uint32Array,m),points:take(Float32Array,8*points),
         lamps:take(Float32Array,16*lights),maps:take(Uint8Array,32768*lights)}
}

const sway=/*glsl*/`
 uniform float clockTime;
 vec3 carried(vec3 p){
  // Same leader deflection as forest.js, including the vertical scale.
  float s=clamp((p.y-3.22828)/9.53352,0.,1.)*.979834;
  float t=clockTime*.82;
  float gust=sin(t*1.81-6.55*.108-14.32*.156)+.63*sin(t*.67-14.32*.72);
  p.x+=.046*gust*s*s;
  p.z+=.032*sin(t-14.32*.91)*s;
  return p;
 }`
const vertex=/*glsl*/`
 ${sway}
 attribute vec3 pigment;
 attribute vec4 detail;
 attribute vec2 weave,openness;
 attribute vec3 incoming;
 varying vec3 pulse;
 varying vec2 sky;
 varying vec3 P,N,dye,coat;
 varying vec2 edge;
 void main(){
  P=carried(position);
  float t=clockTime*1.64+.71*P.y+.58*P.x;
  P.xz+=detail.w*vec2(sin(t)+.38*sin(1.67*t),.51*cos(.91*t));
  N=normal;
  pulse=incoming;sky=openness;
  dye=pigment;coat=detail.xyz;edge=weave;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const fragment=/*glsl*/`
 ${air.split('/*:dec.winterSky*/')[0]}
 uniform vec4 lightChannels;
 uniform highp samplerCube vicinity,earlierVicinity;
 uniform float localFade;
 ${lookup}
 ${localFlux}
 ${veil}
 varying vec3 pulse;
 varying vec2 sky;
 varying vec3 P,N,dye,coat;
 varying vec2 edge;
 // The cut is solid and depth writing. Use the same two live local probes
 // as the windows. Transmission is an environment approximation, so the
 // material adds no scene copies and can't sample its own bloom.
 vec3 crystalLight(vec3 dir,float lod){
  vec3 c=textureLod(vicinity,dir,lod).rgb;
  if(localFade<1.)c=mix(textureLod(earlierVicinity,dir,lod).rgb,c,localFade);
  return min(c,vec3(2.8));
 }
 // The crown and pavilion are symmetric about this plane. Trace one
 // inner reflection from the opposite cut, with a soft transition at
 // the critical angle. Bevels approximate the far side by a plane too.
 float miss(vec3 at,vec3 ray,float span){
  return length(at+ray*clamp(-dot(at,ray),0.,span));
 }
 vec3 brilliant(vec3 v,vec3 n,float nv){
  vec3 axis=normalize(vec3(sky.x,0.,sky.y));
  vec3 at=pulse;
  const float ior=1.54;
  vec3 R=reflect(-v,n),T=refract(-v,n,1./ior);
  vec3 farNormal=reflect(n,axis);
  float incidence=dot(T,farNormal);
  float span=clamp(dot(reflect(at,axis)-at,farNormal)/max(.017,incidence),.024,.52);
  vec3 exitPoint=at+T*span;
  vec3 bounced=reflect(T,farNormal);
  float tir=1.-smoothstep(.738,.797,incidence);
  vec3 escape=refract(T,-farNormal,ior);
  if(dot(escape,escape)<.01)escape=T;
  vec3 outside=crystalLight(R,.65);
  vec3 through=mix(crystalLight(escape,1.),crystalLight(bounced,1.1),tir);
  float f=.045+.955*pow(1.-nv,5.);
  vec3 absorb=exp(-vec3(1.71,.77,.19)*(span+.16*tir));
  vec3 room=mix(through*absorb,outside,f);
  vec3 moon=lunarBeam*(.14*sat(dot(n,sun))+2.12*pow(sat(dot(R,sun)),64.));
  float polish=smoothstep(.93,.993,edge.y);
  float r=miss(at,T,span),r2=miss(exitPoint,bounced,.54);
  float core=.86*exp(-74.*r*r)+tir*1.49*exp(-120.*r2*r2);
  // A narrow internal return from the silver mount, broadened at long
  // range to keep a slowly moving glint free of single-pixel sparkles.
  float width=max(.014,min(.063,fwidth(r2)*1.4));
  vec3 delta=(r2-vec3(.209,.205,.201))/width;
  vec3 flash=exp(-delta*delta)*(.06+.64*tir)*min(1.,.026/width);
  float skySide=smoothstep(-.33,.81,R.y);
  float beam=coat.y*(.46+.31*skySide+.18*nv)*(.6+.42*tir);
  vec3 internal=mix(dye*dye,vec3(.99,.995,1.),smoothstep(.18,1.08,coat.y));
  vec3 brilliance=internal*absorb*(beam+.056+core)+flash;
  vec3 rim=vec3(.82,.931,1.)*(polish*(.68+.83*skySide)+.35*f);
  return room*1.12+moon+lightChannels.w*(brilliance+rim);
 }
 void main(){
  vec3 eye=cameraPosition-P;
  float d=max(.001,length(eye));
  vec3 v=eye/d,n=normalize(N)*(gl_FrontFacing?1.:-1.);
  float nv=sat(dot(v,n));
  vec3 col;
  if(coat.x>5.5){
   col=brilliant(v,n,nv);
  }else if(coat.x>3.5){
   // Pearl bulbs and small paper pendants keep their original finish.
   float lamp=.73+.27*sqrt(nv);
   if(coat.x>4.5){
    lamp=(1.21-.58*edge.y)*(.71+.32*nv+.135*dot(n,sun));
   }
   col=dye*(coat.y*lightChannels.w*lamp+.03);
  }else{
   float cloth=1.-step(.4,abs(coat.x-1.));
   float trim=cloth*smoothstep(.884,.946,abs(edge.x));
   float metal=min(1.,trim+1.-step(.4,abs(coat.x-2.)));
   float gloss=1.-step(.4,abs(coat.x-3.));
   vec3 c=mix(dye,vec3(.824,.855,.883),trim*.87);
   float rough=.537-.258*metal-.327*gloss;
   vec3 ambient=limbSky(P,n)+lunarBeam*lightChannels.y*sat(dot(sun,n));
   vec3 direct,shine,dummy;
   onCampus(P,n,v,rough,direct,shine,dummy);
   float ao=gl_FrontFacing?sky.x:sky.y;
   ambient*=.113+.887*ao;
   vec3 toward=pulse/max(.0001,length(pulse));
   vec3 silver=vec3(.891,.954,1.);
   float cosine=dot(toward,n);
   float nl=.204+.809*max(cosine,0.)+.135*max(-cosine,0.);
   vec3 warm=silver*coat.z*nl*lightChannels.w;
   vec3 halfway=normalize(toward+v);
   float soft=pow(sat(dot(n,halfway)),14.);
   float spec=pow(sat(dot(n,halfway)),96.);
   shine+=warm*(soft*.15+spec*(.35+.78*gloss));
   col=c*(ambient+direct+warm)*(1.-.6*metal);
   vec3 f=mix(vec3(.035),c,metal);
   float grazing=pow(1.-nv,4.);
   f+=(1.-f)*grazing*(1.-.56*rough);
   col+=shine*clamp(f/.035,vec3(.17),vec3(14.));
   if(cloth>.5){
    float grain=noise(edge*vec2(49.,280.));
    col*=1.+.26*(grain-.5)*(1.-smoothstep(1.,6.,d));
    float nap=pow(sat(dot(n,normalize(sun+v))),12.);
    col+=sqrt(c)*(.026+.51*grazing)*(ambient+warm);
    col+=.171*sqrt(c)*nap*lunarBeam*ao;
   }
   if(metal+gloss>.02){
    vec3 rd=reflect(-v,n);
    float cone=1.3+rough*5.24;
    vec3 env=textureLod(vicinity,rd,cone).rgb;
    if(localFade<1.)env=mix(textureLod(earlierVicinity,rd,cone).rgb,env,localFade);
    col+=f*(ambient*.36+min(env,vec3(.88))*.81+warm*.47);
   }
  }
  gl_FragColor=vec4(aerial(col,-v,d),1.);
 }`

// The glass and paper are opaque solids in the depth buffer. Only the
// very soft optical spread uses additive quads. Never clear depth, never
// tint the frame, and keep the compositor's destination alpha.
const softVertex=/*glsl*/`
 ${sway}
 attribute vec4 radiance;
 attribute float kind;
 varying vec2 q;
 varying vec3 energy;
 varying float star;
 void main(){
  vec4 eye=viewMatrix*vec4(carried(position),1.);
  float d=max(.1,-eye.z),r=radiance.w;
  star=kind;
  q=uv;
  float apparent=max(r,.00183*d);
  float reserve=pow(r/apparent,1.36);
  eye.xy+=q*apparent*mix(7.6,5.4,star);
  eye.z+=r*.85;
  energy=radiance.rgb*reserve*(1.-smoothstep(90.,158.,d));
  gl_Position=projectionMatrix*eye;
 }`
const softFragment=/*glsl*/`
 uniform vec4 lightChannels;
 varying vec2 q;
 varying vec3 energy;
 varying float star;
 void main(){
  float t=dot(q,q);
  float halo=.071*exp(-18.*t)+.013*exp(-4.52*t);
  float spot=.55*exp(-118.*t);
  gl_FragColor=vec4(lightChannels.w*energy*(halo+spot*(1.-star))*(1.-smoothstep(.68,1.,t)),0.);
 }`

function halos(points){
 const n=points.length/8
 const data=new Float32Array(n*40)
 const ids=new Uint16Array(n*6)
 for(let j=0;j<n;j++){
  const src=j*8,k=j*4
  for(let i=0;i<4;i++){
   const at=10*(k+i)
   data.set(points.subarray(src,src+3),at)
   data[at+3]=(i&1)?1:-1;data[at+4]=(i&2)?1:-1
   data.set(points.subarray(src+4,src+7),at+5)
   data[at+8]=points[src+3];data[at+9]=points[src+7]
  }
  ids.set([k,k+1,k+2,k+1,k+3,k+2],j*6)
 }
 const g=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(data,10)
 for(const [name,n,at] of [['position',3,0],['uv',2,3],['radiance',4,5],['kind',1,9]]){
  g.setAttribute(name,new T.InterleavedBufferAttribute(buffer,n,at))
 }
 g.setIndex(new T.BufferAttribute(ids,1))
 return g
}

export function hangStar({env,uniforms,exhibit,star}){
 function add(name,geometry,material){
  const m=new T.ShaderMaterial({name,uniforms:{...env.U,...uniforms},...material})
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=1.72
  const mesh=new T.Mesh(geometry,m)
  mesh.name=name
  mesh.matrixAutoUpdate=false
  mesh.userData.noShadow=true
  exhibit.materials.set(name,m)
  exhibit.batch.add(mesh)
 }
 const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(star.rows,20)
 for(const [name,n,at] of [['position',3,0],['normal',3,3],['pigment',3,6],['detail',4,9],['weave',2,13],['incoming',3,15],['openness',2,18]]){
  g.setAttribute(name,new T.InterleavedBufferAttribute(data,n,at))
 }
 g.setIndex(new T.BufferAttribute(star.index,1))
 add('Pond • silk and paper',g,{side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment})
 add('Pond • diffusion',halos(star.points),{
  vertexShader:softVertex,fragmentShader:softFragment,transparent:true,depthWrite:false,depthTest:true,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
 })
}

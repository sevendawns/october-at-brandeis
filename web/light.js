import * as T from 'three'
import {plateGlass,sunBehindGlass,sunWindows} from './sheet.js'
import {pairFlux,insulated,aluminium,facing} from './insulation.js'
import {ambientCube} from './volume.js'
import {groundPair,westBed} from './west.js'
import {fieldPattern,districts} from './turf.js'
import {weathering} from './mineral.js'
import {octoberAir,skyInputs,chapelWeight} from './atmosphere.js'
import {bituminous} from './courts.js'
const V=T.Vector3
const val=value=>({value})
const options=new URLSearchParams(globalThis.location?.search)
const decodeAsync=typeof createImageBitmap==='function'&&!options.has('imgtag')
async function bitmap(t,path){
 try{
  const r=await fetch(path)
  if(!r.ok)return path
  // The A channel of a ground mask is independent of the other channels.
  // No premultiplication on decode. Source pixels already have the GL orientation.
  t.image=await createImageBitmap(await r.blob(),{imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'})
  t.needsUpdate=true
  return true
 }catch{
  try{
   t.image=await new T.ImageLoader().loadAsync(path)
   t.needsUpdate=true
   return true
  }catch{return path}
 }
}
export function image(path,srgb=false,repeat=true,aniso=8){
 const t=new T.Texture()
 t.userData.url=path
 t.sourceReady=decodeAsync?bitmap(t,path):new Promise(done=>{
  new T.ImageLoader().load(path,data=>{t.image=data;t.needsUpdate=true;done(true)},undefined,()=>done(path))
 })
 t.flipY=false
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 t.anisotropy=aniso
 if(srgb)t.colorSpace=T.SRGBColorSpace
 return t
}
export const vert=/*glsl*/`
#ifdef SCHOOL_FLAGS
// Vector offset from the surveyed hoist. Both eyelets are fixed.
// Downwind displacement is shortened when the fabric folds around the staff.
vec3 wave85(vec2 uv85,float id85,float sec85){
 float u=uv85.x,v=uv85.y;
 float phase=2.314*id85+.16*sin(id85*3.77);
 float gust=sin(.81*sec85+phase*.42)+.45*sin(1.14*sec85+phase);
 float limp=.34+.077*sin(phase)-gust*.081+.21*step(7.5,id85);
 float wave=6.85*u-3.12*sec85+phase+1.52*v+.38*gust;
 float fold=12.91*u+4.14*v-4.73*sec85+phase;
 float ruffle=21.4*u-4.78*v-5.36*sec85+phase;
 float wave1=sin(wave),wave2=sin(fold);
 float puff=(.153+.035*gust)*wave1+.072*wave2+.028*sin(ruffle);
 float transverse=u*(.325*sin(phase+.481*sec85)+puff+.248*wave1*(1.-.8*v))
                      +.149*sin(3.142*u)*sin(5.15*v+phase)\n                      +.094*sin(7.81*v+2.7*u-1.542*sec85+phase)*u;
 float drop=u*(.105+limp*(1.87-.75*v)+.158*u+.119*cos(wave)+.054*wave2)+.129*sin(u*3.14)*sin(phase+3.856*v-.59*sec85);
 float gather=u*(.115+.535*limp+v*(.215+limp*.614)+.039*wave1+.023*wave2)+.089*u*sin(phase+2.58*v+sec85);
 return vec3(.78488453,0.,-.61964205)*transverse
       -vec3(.61964205,0.,.78488453)*gather-vec3(0.,drop,0.);
}

#endif
attribute vec2 uv1;
#ifdef TONES
 attribute vec4 _tone;
 /*:dec.shrubVertex*//*:end*/
#endif
#ifdef PROBED
 ${ambientCube}
 attribute vec2 _support;
 varying vec3 volGI;
#endif
varying vec3 P,N;
varying vec2 Q,L;
varying vec3 tint;
varying float batchLimit;
uniform float clockTime;
void main(){
 vec3 v=position;
 vec3 n=normal;
 tint=vec3(1.);
 batchLimit=0.;
 #ifdef TONES
  tint=_tone.rgb;batchLimit=_tone.a;
  /*:dec.shrubFlag*//*:end*/
 #endif
 #ifdef USE_INSTANCING
  v=(instanceMatrix*vec4(v,1.)).xyz;
  n=normalize(mat3(instanceMatrix)*normal);
  #ifdef USE_INSTANCING_COLOR
   tint=instanceColor;
  #endif
 #endif
 P=(modelMatrix*vec4(v,1.)).xyz;
 N=normalize(mat3(modelMatrix)*n);
 Q=uv;L=uv1;
 #ifdef ANNUALS85
  float flower85=smoothstep(.045,.372,P.y-_support.x);
  float stir85=clockTime*1.87+.43*sin(clockTime*.61)+P.x*2.05+P.z*1.42;
  P.xz+=flower85*vec2(.011*sin(stir85),.0055*cos(1.37*stir85));
 #endif
 #ifdef PADS85
   float idp85=floor(.25*Q.x+.5);
   float turn85=dot(P.xz,vec2(1.98,.73))+.21*idp85;
   float oscill85=.829*clockTime+turn85;
   float stop85=1.-smoothstep(18.,40.,distance(cameraPosition,P));
   P.y+=stop85*.00239*sin(oscill85);
   P.xz+=stop85*.0081*vec2(sin(oscill85*.71),cos(oscill85*.61));
 #endif
 #ifdef SCHOOL_FLAGS
   float which85=floor(uv.x*.5+.01);
   vec2 cloth85=vec2(uv.x-2.*which85,uv.y);
   vec3 fly85=wave85(cloth85,which85,clockTime);
   P+=fly85;
   vec3 a85=vec3(1.27956,0.,1.62078)+250.*(wave85(cloth85+vec2(.004,0.),which85,clockTime)-fly85);
   vec3 b85=vec3(0.,-1.285,0.)+250.*(wave85(cloth85+vec2(0.,.004),which85,clockTime)-fly85);
   N=normalize(cross(a85,b85));
 #endif
 #ifdef KALE
  P.xz+=vec2(.004,.0023)*sin(P.x*1.88+P.z*2.67+clockTime*2.55+sin(clockTime*.89))*Q.x*Q.x;
 #endif
 #ifdef PROBED
  volGI=probe(P+.09*N,_support.x,N)*_support.y;
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
export const air=/*glsl*/`
uniform vec3 sun;
uniform float exposure;
uniform float airShare;
uniform float clockTime;
uniform int viewMode;
uniform int linearPass;
float sat(float a){return clamp(a,0.,1.);}
float hash(vec2 q){vec3 p=fract(vec3(q.xyx)*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 q){
 vec2 i=floor(q),p=fract(q);p=p*p*(3.-2.*p);
 return mix(mix(hash(i),hash(i+vec2(1,0)),p.x),mix(hash(i+vec2(0,1)),hash(i+1.),p.x),p.y);
}
float fbm(vec2 p){
 mat2 r=mat2(1.63,1.17,-1.17,1.63);
 float n=.5*noise(p);p=r*p;n+=.25*noise(p);p=r*p;n+=.125*noise(p);p=r*p;n+=.0625*noise(p);p=r*p;return n+.03125*noise(p);
}
/*:dec.winterSky*/
vec3 skyLight(vec3 d){
 float t=sat(d.y);
 float s=max(dot(d,sun),0.);
 vec3 b=mix(vec3(.94,1.09,1.32),vec3(.094,.295,.65),pow(t,.49));
 b+=vec3(1.,.83,.53)*(.48*pow(s,4.)+1.31*pow(s,28.)+3.9*pow(s,340.));
 return b;
}
/*:end*/
vec3 film(vec3 c){
 c=max(vec3(0.),c*exposure);
 vec3 v=c;
 // photographic shoulder, neutral whites with preserved very dark detail
 float mx=max(v.r,max(v.g,v.b));
 float w=.74;
 if(mx>w){
  float h=1.-(1.-w)*(1.-w)/(mx+1.-2.*w);
  v*=h/mx;
  v=mix(v,vec3(h),1.-1./(1.+.22*(mx-h)));
 }
 return v;
}
/*:dec.veil*/
vec3 aerial(vec3 c,vec3 d,float dist){
 // A clear October afternoon. Separate forward haze from the solar
 // disc so ground in the same direction never turns into the sun.
 float path=max(0.,dist-7.);
 // In the local volume the forward solar contribution is handled once
 // by the shadowed integral. Retain only ambient extinction and haze.
 float localPath=clamp(64.-7.,0.,path)*airShare;
 float depth=path*(.000146+.000103*smoothstep(610.,2240.,path))-.000095*localPath;
 float s=max(dot(d,sun),0.);
 vec3 sky=mix(vec3(.598,.676,.827),vec3(.226,.358,.622),sqrt(sat(d.y)));
 sky+=vec3(.487,.381,.259)*pow(s,9.)+.224*vec3(1.,.86,.63)*pow(s,88.);
 vec3 t=exp(-depth*vec3(.896,1.,1.156));
 return c*t+sky*(1.-t);
}
/*:end*/
`
export const output=/*glsl*/`
 #ifdef LINEAR_TARGET
  gl_FragColor=vec4(col,1.);
 #else
  gl_FragColor=vec4(linearPass==1?col:film(col),1.);
  #include <colorspace_fragment>
 #endif
`
export const occlusion=/*glsl*/`
uniform sampler2D sm0,sm1;
uniform mat4 mat0,mat1;
uniform vec2 sizePX,biasZ,spanMetres;
uniform vec2 farAnchor;
float pcf(sampler2D sm,vec3 s,float unit,float bias){
 vec2 uv=s.xy/unit-.5,base=floor(uv),t=fract(uv);
 float z=s.z-bias,v=0.,div=0.;
 // A compact, circular B-spline-like window. Its integral stays constant
 // as the receiver moves between samples. Isolated gaps can no longer
 // become a three-by-three flat-top rectangle on a distant wall.
 for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
  vec2 u=vec2(float(i),float(j));
  float w=max(0.,1.-.25*dot(u-t,u-t));
  w*=w;div+=w;
  v+=step(z,textureLod(sm,(base+u+.5)*unit,0.).r)*w;
 }
 return v/div;
}
#ifdef SOFT_PENUMBRA
uniform float phase;
#ifdef CLOSE_SUN
 uniform sampler2D sm2,smL;
 uniform float leafStep;
 uniform mat4 mat2Sun;
 uniform vec2 detailStep; // reciprocal size and projected width, metres
 uniform sampler2D leafMoments;
 // Filter a resolved disc in the projection of the sun using 19 nearly
 // equal-area cells. The centres and widths use world coordinates.
 float leafDisc(vec2 st,float radius){
  float m=log2(max(radius/(leafStep*9.36),1.));
  float share=textureLod(leafMoments,st,m).r;
  vec2 r=vec2(radius,0.);
  const mat2 spin=mat2(.8660254,.5,-.5,.8660254);
  for(int j=0;j<6;j++){
   share+=textureLod(leafMoments,st+.419*r,m).r;
   share+=textureLod(leafMoments,st+.828*r,m).r;
   r=spin*r;
   share+=textureLod(leafMoments,st+.753*r,m).r;
   r=spin*r;
  }
  return 1.-share/19.;
 }
 // Foliage is not the receiver. A ray through an opening in a crown
 // cannot terminate on the door frame in this layer. Keep the near
 // joinery sharp while its illumination from a tree is already diffuse.
 float throughCrown(vec3 s,vec2 plane){
  const mat2 rot=mat2(-.73736888,.67549029,-.67549029,-.73736888);
  float turn=fract(52.982*fract(dot(gl_FragCoord.yx+3.177*phase,vec2(.06711056,.00583715))));
  vec2 r=vec2(cos(turn*6.283185),sin(turn*6.283185));
  float u=leafStep,z=s.z-.0000022;
  vec4 env=textureLod(leafMoments,s.xy,2.45);
  float inv=1./max(.00001,env.r);
  float origin=284.-z*649.;
  float range=env.g*inv;
  float rel=range-origin;
  // A soft minimum accounts for discontinuous foreground branches.
  float margin=-log(max(.0000002,env.a*inv))/.237-origin;
  float accept=smoothstep(4.,9.,margin)*smoothstep(5.,11.,rel);
  float avg=1.;
  /*:dec.moonAverage*/
  if(accept>0.)avg=leafDisc(s.xy,.00466*clamp(rel,3.,52.)/detailStep.y);
  /*:end*/
  if(accept>.999)return avg;
  vec2 dir=rot*r;
  float den=0.,depth=0.;
  float spread=.16/detailStep.y;
  for(int j=0;j<14;j++){
   vec2 pt=(floor((s.xy+dir*(spread*float(j)/13.))/u)+.5)*u;
   float d=(z+dot(plane,pt-s.xy)-textureLod(smL,pt,0.).r)*649.;
   float w=smoothstep(.019,.132,d);
   den+=w;depth+=w*min(52.,d);
   dir=rot*dir;
  }
  float br=(depth+max(1.-den,0.)*13.)/max(1.,den);
  /*:dec.moonLeaf*/
  float rad=max(u*.998,.00466*br/detailStep.y);
  /*:end*/
  float sum=0.;
  for(int j=0;j<48;j++){
   vec2 pt=(floor((s.xy+rad*sqrt((float(j)+.5)/48.)*r)/u)+.5)*u;
   sum+=step(z+dot(plane,pt-s.xy),textureLod(smL,pt,0.).r);
   r=rot*r;
  }
  return mix(sum/48.,avg,accept);
 }
#endif
float penumbra(sampler2D sm,vec3 s,vec2 plane,float unit,float span,float bias) {
 // Solar radius as seen from Waltham. Both cascades share the same
 // angular disc and 649 m orthographic depth interval.
 const mat2 rot=mat2(-.73736888,.67549029,-.67549029,-.73736888);
 float rnd=fract(52.982*fract(dot(gl_FragCoord.xy+5.588*phase,vec2(.06711056,.00583715))));
 vec2 r=vec2(cos(rnd*6.283185),sin(rnd*6.283185));
 float den=0.,depth=0.,z=s.z-bias*.62;
 vec2 dir=vec2(.86,.5103);
 #ifdef CLOSE_SUN
 if(leafStep>0.&&span<22.)dir=rot*r;
 #endif
 /*:dec.spread*/
  float spread=max(.151/span,unit*2.82);
  /*:end*/
 for(int i=0;i<12;i++){
  vec2 pt=(floor((s.xy+dir*(spread*float(i)/11.))/unit)+.5)*unit;
  float d=(z+dot(pt-s.xy,plane)-textureLod(sm,pt,0.).r)*649.;
  float weight=smoothstep(.095,.48,d);
  den+=weight;depth+=weight*min(d,52.);
  dir=rot*dir;
 }
 float br=depth/max(1.,den);
 float narrow=1.97;
 #ifdef CLOSE_SUN
 if(leafStep>0.)narrow=1.04;
 #endif
 /*:dec.moonSpread*/
  float rad=max(.00466*br/span,unit*(span<22.?narrow:1.28));
  /*:end*/
 // Sample a disc in the receiver plane. Interleaving rotates the samples
 // without turning a single transmitted ray into a square of full sunlight.
 float sum=0.;
 for(int i=0;i<24;i++){
  vec2 D=rad*sqrt((float(i)+.5)/24.)*r;
  vec2 pt=(floor((s.xy+D)/unit)+.5)*unit;
  #ifdef SHORE
   // A displaced fragment cannot be extrapolated to a long plane
   // across a joint. Bound the receiver shift to 11.7 mm.
   sum+=step(z+clamp(dot(plane,pt-s.xy),-.000018,.000018),textureLod(sm,pt,0.).r);
  #else
   sum+=step(z+dot(plane,pt-s.xy),textureLod(sm,pt,0.).r);
  #endif
  r=rot*r;
 }
 return sum/24.;
}
#endif
float vis(vec3 p,vec3 n){
 vec3 a=(mat0*vec4(p+n*.026,1.)).xyz*.5+.5;
 float r=max(abs(a.x-.5),abs(a.y-.5));
 float v0=1.,useFine=0.;
 #ifdef SOFT_PENUMBRA
  #if defined(SHORE)||defined(SWARD)
  // The relief changes as fast as the receiver bias. Differentiating
  // p+26mm*n would change the penumbra at every triangle diagonal.
  // A grass blade has its own curvature. Use the receiving ground
  // normal for this slope instead of neighboring fragments of a blade.
  vec2 projected=(mat0*vec4(n,0.)).xy*(.5*spanMetres.x);
  vec2 dz=projected*(spanMetres.x/(649.*max(.302,dot(sun,n))));
  #else
  vec3 k=cross(dFdx(a),dFdy(a));
  vec2 dz=clamp(-k.xy*sign(k.z)/max(1.e-12,abs(k.z)),vec2(-.58),vec2(.58));
  #endif
  bool detailed=sizePX.x<.00028&&distance(p,cameraPosition)<68.&&dot(n,sun)>.022;
  #ifdef CLOSE_SUN
   // A narrow shadow camera resolves window bars and the edge of a
   // seat. Blend by receiver distance, not by the moving tile boundary.
   float jog=leafStep>0.?mix(.0045,.00165,smoothstep(.102,.36,dot(n,sun))):.0045;
   vec3 fine=(mat2Sun*vec4(p+n*jog,1.)).xyz*.5+.5;
   vec3 delta=p-walkingEye;
   useFine=(1.-smoothstep(5.18,7.,length(delta-dot(sun,delta)*sun)))*
                 (1.-smoothstep(16.,25.,length(delta)));
   if(detailStep.x<=0.||!detailed||max(abs(fine.x-.5),abs(fine.y-.5))>.487)useFine=0.;
   float local=1.;
   if(useFine>0.){
    vec2 slope=dz*(detailStep.y/spanMetres.x);
    local=penumbra(sm2,fine,slope,detailStep.x,detailStep.y,leafStep>0. ? .00000365 : .000009);
    if(leafStep>0.)local*=throughCrown(fine,slope);
   }
  #endif
  if(r<.496&&useFine<1.){
   if(detailed)v0=penumbra(sm0,a,dz,sizePX.x,spanMetres.x,biasZ.x);
   else v0=pcf(sm0,a,sizePX.x,biasZ.x);
  }
 #else
  if(r<.496)v0=pcf(sm0,a,sizePX.x,biasZ.x);
 #endif
 #ifdef CLOSE_SUN
  v0=mix(v0,local,useFine);
 #endif
 if(r>=.395){
 vec3 b=(mat1*vec4(p+n*.061,1.)).xyz*.5+.5;
 float m=max(abs(b.x-.5),abs(b.y-.5));
 // The light tile is cached. Its edge jumps every time we recentre.
 // Measure the fade about the moving eye in light space, including
 // for water and glass, never the centre of the cached depth image.
 vec2 extent=abs(b.xy-farAnchor);
 float reach=max(extent.x,extent.y);
 float v1=.8;
 if(m<.49&&reach<.441){
  #ifdef SOFT_PENUMBRA
   if(detailed)v1=penumbra(sm1,b,dz*(spanMetres.y/spanMetres.x),sizePX.y,spanMetres.y,biasZ.y);
   else v1=pcf(sm1,b,sizePX.y,biasZ.y);
  #else
   v1=pcf(sm1,b,sizePX.y,biasZ.y);
  #endif
 }
 v1=mix(v1,.8,smoothstep(.396,.441,reach));
 v0=mix(v0,v1,smoothstep(.395,.495,r));
 }
 return v0;
}
`
// The meadow between the southern podium and the walk follows the toe of
// the bank in the 2013 orthophoto. Shared between the ground and bent blades.
export const meadowBand=/*glsl*/`
float fescue(vec2 at){
 vec2 p=at-vec2(161.244714,271.331126);
 float x=dot(p,vec2(.992648,-.121038));
 float y=dot(p,vec2(-.121038,-.992648));
 // The western toe descends to the bend in the walk. Its top follows
 // the western return of the concrete podium at the fitted Brow station.
 float lip=22.92+8.44*smoothstep(10.,29.,-x);
 float edge=max(max(-35.12-x,x-44.),max(-44.02-.069*x+.0097*pow(max(-16.-x,0.),2.)-y,y+lip));
 float wave=.67*sin(x*1.28+y*.54)+.5*sin(1.68*y+.24*x)+.56*cos(.48*y+.2*x);
 return (1.-smoothstep(-1.94,.31,edge+.62*wave))*(.88+.09*wave);
}
`
// Local material axes from actual surface positions. The derivative of
// the UV plane sets the sign even for mirrored, two-sided leaves.
export const relief=/*glsl*/`
 vec3 mappedRelief(vec3 n,vec3 p,vec2 q,vec2 rg){
  vec3 a=dFdx(p),b=dFdy(p);
  vec2 c=dFdx(q),d=dFdy(q);
  float k=sign(c.x*d.y-c.y*d.x);
  vec3 t=(a*d.y-b*c.y)*k,u=(b*c.x-a*d.x)*k;
  t-=n*dot(t,n);u-=n*dot(u,n);
  t*=inversesqrt(max(dot(t,t),1.e-26));
  u*=inversesqrt(max(dot(u,u),1.e-26));
  return normalize(n*sqrt(max(.09,1.-dot(rg,rg)))+t*rg.x+u*rg.y);
 }`
// The root chart and the small t25 fallback share one sampler on the
// terrain material. Direct texel loads for the 25 cm cell descriptors;
// only the actual linear irradiance charts receive bilinear filtering.
export const grounding=/*glsl*/`
#ifdef ROOT_LIGHT
 uniform sampler2D rootMap;
 vec3 landCoarse(vec2 uv){
  vec2 p=vec2(800.,2048.)+clamp(uv*640.,vec2(.5),vec2(639.5));
  return textureLod(rootMap,p/vec2(2048.,2688.),0.).rgb;
 }
 vec4 rootLight(vec2 xz){
  vec2 p=(vec2(xz.x,-xz.y)+vec2(96.,80.))*4.;
  if(min(p.x,p.y)<0.||p.x>=768.||p.y>=640.)return vec4(0.);
  vec3 patchID=round(255.*texelFetch(rootMap,ivec2(p)+ivec2(0,2048),0).rgb);
  if(patchID.x<.5)return vec4(0.);
  int idx=int(patchID.x)-1;
  float density=round(texelFetch(rootMap,ivec2(1600+idx,2048),0).r*255.);
  vec2 point=(fract(p)*8.+patchID.yz-128.)*(density/32.);
  float weight=1.-smoothstep(68.,78.5,max(abs(point.x),abs(point.y)));
  if(weight<=0.)return vec4(0.);
  vec2 origin=vec2(idx%12,idx/12)*168.+84.;
  vec3 d=textureLod(rootMap,(origin+point)/vec2(2048.,2688.),0.).rgb;
  return vec4((exp(d*4.17438727)-1.)*.125,weight);
 }
#endif
`
export const frag=/*glsl*/`
 ${weathering}
 ${meadowBand}
 ${air}
 /*:dec.lighting*/
 /*:end*/
 uniform vec3 walkingEye;
 #define SOFT_PENUMBRA
 ${occlusion}
 ${bituminous}
 ${grounding}
 ${fieldPattern}
 varying vec3 P,N,tint;
 varying vec2 Q,L;
 varying float batchLimit;
 uniform vec3 base;
 uniform vec2 meter;
 #ifdef COURSES
 uniform sampler2D courseMap;
 #endif
 #ifdef FIELD_WORK
 uniform sampler2D sports;
 // Recover the width of the narrow stripes from their metric design
 // curves in tools/sports_marks.py. Beyond a few metres the same lines
 // are integrated into anisotropic mipmaps. No coplanar decal geometry.
 float halfStroke(float d,float r,float scale){
  float w=clamp(scale*.586,.00143,.051);
  return clamp((min(d+w,r)-max(d-w,-r))/(2.*w),0.,1.);
 }
 vec3 preciseStripe(vec2 p,vec3 c){
  vec2 s=fwidth(p);
  float w=max(s.x,s.y);
  float nearLine=1.-smoothstep(.024,.067,w);
  if(nearLine<=.0001)return c;
  if(p.x< -146.){
   vec2 d=p-vec2(-246.63221,46.61423);
   vec2 q=mat2(0.69681197,-0.71725385,0.71725385,0.69681197)*d;
   float radial=length(vec2(max(abs(q.x)-44.082,0.),q.y));
   bool chute=q.x> -72.87&&q.x<69.86&&q.y>34.67;
   float r=chute?q.y:radial;
   if(r<34.71||r>44.59)return c;
   float j=clamp(floor((r-34.875)/1.193+.5),0.,8.);
   float edge=abs(r-(34.875+1.193*j));
   if(chute&&radial<44.603){
    float k=clamp(floor((radial-34.875)/1.193+.5),0.,8.);
    edge=min(edge,abs(radial-(34.875+1.193*k)));
   }
   if(chute&&q.y<44.37){
    float v=min(min(abs(q.x-45.945),abs(q.x-43.511)),abs(q.x+43.05));
    edge=min(edge,v);
   }
   if(edge>.174)return c;
   vec3 rubber=vec3(.389,.079,.058)*(.953+.068*fract(j*.496));
   if(radial<34.875&&q.x> -56.868&&q.x<57.028)rubber=vec3(.037,.114,.062);
   vec3 line=vec3(.732,.665,.553);
   float ink=halfStroke(edge,.028,w);
   return mix(c,mix(rubber,line,ink),nearLine*(1.-smoothstep(.115,.173,edge)));
  }
  if(p.y>= -19.8||p.x< -90.||p.x>132.)return c;
  vec4 site;
  float n;float yaw;
  if(p.x< -34.){site=vec4(-64.909,-40.939,22.68,14.64);n=3.;yaw=-4.420;}
  else if(p.x<29.){site=vec4(-3.435,-45.496,22.02,13.643);n=3.;yaw=-4.150;}
  else if(p.x<94.41){site=vec4(64.238,-49.558,29.54,13.797);n=4.;yaw=-4.272;}
  else{site=vec4(113.278,-53.233,16.43,14.666);n=2.;yaw=-4.345;}
  float a=radians(yaw);
  vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*(p-site.xy);
  float i=clamp(floor(q.x/site.w+.5*n),0.,n-1.);
  q=abs(q-vec2(site.w*(i-.5*(n-1.)),0.));
  if(q.x>5.674||q.y>12.058)return c;
  float side=abs(q.x-5.486);
  float corner=abs(q.y-11.887);
  float paint=0.;
  if(q.y<11.887){
   paint=max(halfStroke(side,.028,w),halfStroke(abs(q.x-4.115),.028,w));
   if(q.y<6.402)paint=max(paint,halfStroke(q.x,.0265,w));
   if(q.y>11.765)paint=max(paint,halfStroke(q.x,.025,w));
  }
  if(q.x<4.115)paint=max(paint,halfStroke(abs(q.y-6.402),.029,w));
  if(q.x<5.486)paint=max(paint,halfStroke(corner,.0465,w));
  vec3 blue=mix(vec3(.058,.102,.178),vec3(.047,.088,.151),min(i,1.));
  vec3 base= q.x>5.486||q.y>11.887? vec3(.134,.182,.121):blue;
  float neutral=smoothstep(.161,.26,c.r);
  float outside=max(q.x-5.486,q.y-11.887);
  float replace=max(max(neutral,paint),1.-smoothstep(.089,.134,min(side,corner)));
  vec3 target=mix(base,vec3(.821,.799,.697),paint);
  return mix(c,target,nearLine*replace*(1.-smoothstep(.093,.168,outside)));
 }
 #endif
 uniform sampler2D albedo,relief,mask,roadColor,walkColor,mulch,lightmap,roadNormal,walkNormal,fieldTex,chaff,contactTex;
 #ifdef WEST_BED
  ${westBed}
 #elif defined(GARDEN_MAP) || defined(OUTCROP)
  uniform highp sampler2DArray loamLayers;
 #endif
 #ifdef TURF_ECOLOGY
  uniform sampler2D fieldNormal;
  vec3 fieldColour(vec2 p){return texture(loamLayers,vec3(p,3.)).rgb;}
  vec3 leafLitter(vec2 p){return texture(loamLayers,vec3(p,4.)).rgb;}
 #else
  vec3 fieldColour(vec2 p){return texture2D(fieldTex,p).rgb;}
  vec3 leafLitter(vec2 p){return texture2D(mulch,p).rgb;}
 #endif
 uniform float strength;
 uniform float mapSign;
 uniform float gloss;
 uniform float giScale;
 #ifdef LOCAL_TILE
 uniform sampler2D farGI;
 uniform float maskRatio;
 #ifdef FIELD_WORK
 uniform float sportRatio;
 #endif
 // Widen the short pixel footprint continuously to the resolution of the
 // resident tile, while retaining anisotropic filtering at grazing angles.
 vec4 gradeTex(sampler2D src,vec2 uv,float stride,float fade){
  vec2 size=vec2(textureSize(src,0));
  vec2 dx=dFdx(uv)*size,dy=dFdy(uv)*size;
  float w=fade*stride;
  dx*=max(1.,w/max(length(dx),.00001));
  dy*=max(1.,w/max(length(dy),.00001));
  return textureGrad(src,uv,dx/size,dy/size);
 }
 #endif
 #ifdef SHORE
 uniform sampler2D pores;
 uniform float shoreGutter,shoreTop;
 #endif
 #ifdef WALTHAM
 uniform sampler2D heightField,pores;
 #endif
 uniform float useBake;
 #ifdef PROBED
 varying vec3 volGI;
 uniform float enableProbes;
 #endif
 #if defined(GLASS)||defined(PANE)
 uniform samplerCube reflections,secondFace;
 #endif
 #if defined(GLASS)||defined(PANE)||defined(ENAMEL)||defined(BOG)||defined(STORM)||defined(SATIN)||defined(ANODIZED)||defined(ESCUTCHEON)||defined(OPAL_DOME)||defined(FOUNDRY)||defined(ARMILLARY)||defined(DUALITY)||defined(FOLDED84)||defined(STELE84)
 uniform samplerCube vicinity,earlierVicinity;
 uniform float localFade;
 uniform sampler2D glint;
 uniform vec2 reflectExtent;
 uniform vec2 reflectOffset;
 uniform float liveGlass;
 uniform vec3 frontProbe,rearProbe;
 uniform mat4 glassMatrix;
 uniform vec4 pane;
 #if defined(GLASS)||defined(IGU)
  uniform sampler2D returnImage;
  uniform vec2 returnOffset,returnExtent;
  uniform float returnAmount;
  uniform mat4 returnMatrix;
  uniform vec4 returnPlane;
 #endif
 #endif
 #if defined(GLASS)||defined(IGU)
 ${plateGlass}
 ${insulated}
 #endif
 ${sunBehindGlass}
 mat3 cotangentFrame(vec3 norm, vec3 p, vec2 uv){
  vec3 a=dFdx(p), b=dFdy(p);
  vec2 c=dFdx(uv),d=dFdy(uv);
  vec3 x=cross(b,norm), y=cross(norm,a);
  vec3 t=x*c.x+y*d.x, u=x*c.y+y*d.y;
  float w=inversesqrt(max(max(dot(t,t),dot(u,u)),1.e-10));
  return mat3(t*w,u*w,norm);
 }
 #ifdef RAKED_BEDS
  // Running-bond mortar. Dimensions match tools/bricks.py, including the
  // alternating half unit. The small waviness of the real atlas remains
  // in albedo and normals. One height model spans the address boundaries.
  float groutDepth(vec2 mm){
   vec2 cell=vec2(.2032,.06773);
   vec2 b=mm/cell;
   b.x+=.5*mod(floor(b.y),2.);
   vec2 rim=cell*(.5-abs(fract(b)-.5));
   return 1.-smoothstep(.0006,.0093,min(rim.x+.0005,rim.y));
  }
 #endif
 #ifdef LIBRARY_APRON
  float footfall(vec2 x,vec2 a,vec2 b){
   vec2 u=x-a,v=b-a;
   return length(u-v*clamp(dot(u,v)/dot(v,v),0.,1.));
  }
 #endif
 void main(){
  vec3 v=cameraPosition-P;
  float dist=max(length(v),.01);v/=dist;
  #ifdef TONES
   if(batchLimit>.5){
    // Same world-space range in the main and mirror passes. No alpha
    // blending or duplicate surfaces. Limit only the additive trim.
    float ratio=distance(walkingEye.xz,P.xz)/batchLimit;
    if(ratio>.695){
     float bayer=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     if(bayer<smoothstep(.695,1.,ratio))discard;
    }
   }
  #endif
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  vec3 bn=n;
  vec3 c=base*tint;
  float rough=gloss;
  float cavity=1.;
  #ifdef PADS85
   float leaf85=floor(.25*Q.x+.5);
   vec2 p85=vec2(Q.x-leaf85*4.,Q.y);
   float r85=max(length(p85),.00001);
   float t85=atan(p85.x,p85.y+.00001);
   float near85=1.-smoothstep(.019,.078,max(length(dFdx(p85)),length(dFdy(p85))));
   float grime85=noise(p85*9.3+vec2(leaf85,leaf85*3.));
   float rust85=noise(p85*22.7+grime85*.54+leaf85);
   float bloom85=noise(p85*54.1+rust85*.72+vec2(1.67,.431)*leaf85);
   float scar85=.51*rust85+.196*bloom85+.298*grime85;
   float sour85=step(68.5,leaf85);
   float edge85=smoothstep(.56,1.015,r85+grime85*.12);
   float sick85=smoothstep(.668,.848,scar85+.112*sour85+.061*edge85);
   float bite85=smoothstep(.75,.935,scar85+.119*sour85+.111*edge85);
   float vein85=abs(sin(7.4*t85+.50*sin(t85*2.73)+.18*sin(r85*6.14+t85)));
   float line85=1.-smoothstep(.014,.11+.14*(1.-r85),vein85);
   float small85=1.-smoothstep(.0,.19,abs(sin(34.6*t85+5.56*r85+grime85)));
   float wax85=(.163*line85+.053*small85)*near85+.16*(grime85-.416);
   c*=1.042+.416*grime85+.123*(bloom85-.41)*near85;
   c=mix(c,vec3(.61,.513,.139),.226*smoothstep(.374,.661,grime85));
   c+=wax85*vec3(.374,.391,.143);
   c=mix(c,vec3(.243,.093,.029)*(.78+.556*bloom85),sick85*.814);
   c=mix(c,vec3(.036,.024,.011),bite85*.93);
   c*=mix(.60,1.,smoothstep(.016,.24,r85));
   c+=.126*edge85*vec3(.32,.21,.08);
   rough=clamp(.332+.143*grime85+.263*sick85-.048*line85*near85,.28,.72);
   n=normalize(n+vec3(.149*(rust85-.5),0.,.106*(bloom85-.5))*near85);
  #endif
  #ifdef SCHOOL_FLAGS
   const vec3 ink85[10]=vec3[10](vec3(0.830770,0.846873,0.896269), vec3(0.814847,0.806952,0.846873), vec3(0.806952,0.485150,0.070360), vec3(0.016807,0.090842,0.039546), vec3(0.904661,0.838799,0.871367), vec3(0.564712,0.015996,0.034340), vec3(0.896269,0.814847,0.791298), vec3(0.846873,0.768151,0.768151), vec3(0.768151,0.814847,0.863157), vec3(0.791298,0.485150,0.076185));
   float id85=floor(Q.x*.5+.01);
   vec2 cloth85=vec2(Q.x-2.*id85,Q.y);
   vec2 panel85=vec2(mod(id85,2.),floor(id85*.5));
   vec2 st85=(panel85*vec2(768.,480.)+vec2(32.,24.)+cloth85*vec2(704.,432.))/vec2(1536.,2400.);
   float l85=texture2D(albedo,st85).r;
   float limit85=max(fwidth(cloth85.x),fwidth(cloth85.y));
   float stripe85=1.-smoothstep(.019,.022+limit85,cloth85.x);
   vec2 border85=min(cloth85,1.-cloth85)*vec2(2.065,1.285);
   float seam85=1.-smoothstep(.001,.006+.77*limit85,abs(min(border85.x,border85.y)-.013));
   float wrinkle85=sin(cloth85.x*147.+cloth85.y*29.)*.018+sin(cloth85.y*312.)*.009;
   float foldshade85=.865+.135*sin(10.31*cloth85.x+2.51*cloth85.y-2.98*clockTime+2.314*id85+.37*sin(8.5*cloth85.y));
   c=mix(c,ink85[int(id85)],l85);
   c=mix(c,vec3(.76,.729,.65),stripe85);
   c*=foldshade85+wrinkle85-.117*seam85*(1.-smoothstep(.015,.08,limit85));
   rough=.794+.042*seam85;
  #endif
  #ifdef ARMILLARY
   float robe84=Q.x;
   vec2 center84=P.xz-vec2(6.697,215.079);
   float dist84=length(center84);
   float damp84=noise(P.zx*21.37+P.y*17.);
   float grit84=noise(P.xz*183.292+P.zy*96.12);
   float tooth84=noise(P.xz*vec2(244.51,227.13)+P.y*vec2(112.51,-137.18));
   if(robe84<.5){
    // Baked black enamel on iron.
    float scrape84=smoothstep(1.32,1.72,damp84+grit84);
    c*=.866+.213*damp84+.09*grit84;
    c+=vec3(.026,.019,.007)*scrape84;
    rough=.432+.156*grit84+.07*scrape84;
    if(P.y<.067)c*=.79+.22*smoothstep(.157,.236,dist84);
   }else if(robe84<1.5){
    float pepper84=smoothstep(.337,.506,grit84+noise(P.zy*237.7+P.xy*98.51)*.38);
    float salt84=smoothstep(.757,1.05,grit84+.32*noise(P.yz*215.3+P.x*117.39));
    float chip84=noise(P.xz*88.91+P.y*121.3);
    pepper84=smoothstep(.22,.45,.58*tooth84+.297*chip84+.22*grit84);
    salt84=smoothstep(.58,.743,.767*tooth84+.245*grit84);
    float heel84=1.-smoothstep(-.5,-.27,P.y+damp84*.067);
    c*=mix(1.,.627,heel84)*(.44+.48*pepper84+.34*salt84+.16*chip84);
    c*=.64+.36*smoothstep(.26,.307,dist84);
    rough=.722+.136*grit84;
   }else if(robe84<2.5){
    float recess84=1.-smoothstep(.371,.928,.74*damp84+.26*grit84);
    c*=vec3(1.,.945,.762)*(.942+.151*grit84-.203*recess84);
    rough=.193+.123*recess84+.064*grit84;
   }else{
    // South-facing pavers bound the disk. Keep the joints prefiltered in the distance.
    vec2 x84=center84+vec2(.104,.131);
    float r84=length(x84);
    vec2 rot84=mat2(.873,.488,-.488,.873)*x84;
    vec2 pq84=rot84/vec2(.092,.186);
    vec2 d84=fwidth(pq84);
    pq84.y+=.5*mod(floor(pq84.x),2.);
    vec2 q84=abs(fract(pq84)-.5);
    vec2 cut84=smoothstep(vec2(.452,.475)-.37*d84,vec2(.489,.497)+.37*d84,q84);
    float tile84=noise(floor(pq84)*4.397);
    float mask84=1.-smoothstep(.128,.764,max(d84.x,d84.y));
    float seam84=max(cut84.x,cut84.y)*mask84;
    float panel84=1.-smoothstep(.006,.014,abs(sin(atan(x84.y,x84.x)*4.217))*r84);
    vec3 disk84=vec3(.377,.359,.326)*(.893+.15*mask84*(tile84-.5)-.61*seam84);
    float a84=atan(x84.y,x84.x)*48./6.28318531;
    vec2 trim84=vec2(a84,(r84-1.35)*4.854);
    vec2 bevel84=abs(fract(trim84)-.5);
    float bind84=smoothstep(.464,.496,max(bevel84.x,bevel84.y))*(1.-smoothstep(.03,.4,length(fwidth(trim84))));
    vec3 stone84=vec3(.132,.122,.116)*(.883+.18*noise(floor(trim84))+.053*damp84-.496*bind84);
    vec3 apron84=vec3(.485,.453,.399)*(.925+.089*damp84-panel84*.34);
    c=mix(mix(disk84,stone84,smoothstep(1.345,1.369,r84)),apron84,smoothstep(1.733,1.782,r84));
    c*=.874+.214*grit84+.037*damp84;
    c*=.39+.61*smoothstep(.301,.523,dist84+.038*damp84);
    rough=.801+.113*grit84;
   }
  #endif
  #ifdef DUALITY
   float facet84=floor(.5*Q.x+.5)*2.;
   float ax84=Q.x-facet84;
   float by84=Q.y;
   float xx84=abs(ax84-.22765)<abs(ax84+.22765)?ax84-.22765:ax84+.22765;
   float zz84=P.y-4.459;
   float uv84=(zz84-.6191)/1.2078;
   float work84=.454*noise(P.xz*29.+P.y*.93)+.335*noise(P.zx*6.1+P.y*1.58)+.211*noise(P.xy*85.);
   float clean84=0.;
   if(facet84<.1){
    // Sawn white block, chipped coating and dirt at its lower lip.
    float mark=(1.-smoothstep(-.02,.146,zz84+work84*.158-.118));
    vec2 chalk=vec2(ax84-1.72*by84,zz84);
    float pit=noise(chalk*vec2(68.,73.))+noise(chalk*13.675+1.47)*.87;
    float scuff=(1.-smoothstep(.251,.394,pit))*mix(.48,1.,mark);
    float wear=smoothstep(1.613,1.776,pit);
    c*=1.-.43*scuff-.24*wear;
    c*=mix(vec3(.991),vec3(.47,.422,.358),mark*.742);
    c*=1.-.282*max(bn.y,0.)*(1.-smoothstep(.07,.177,abs(xx84)))*(1.-smoothstep(.031,.157,abs(by84)));
    rough=.644+.21*work84;
   }else if(facet84<5.){
    // Repeated shape: dark inlay on otherwise pale cut edges, not an empty hole.
    float t=uv84;
    float fw=clamp(fwidth(xx84)*.647,.0015,.04);
    float hand=xx84+.101+.019*cos(16.*t+.185);
    float width=.043-.011*cos(t*18.41-1.823)+.026*(1.-smoothstep(.0,.073,t));
    float left=(1.-smoothstep(width-fw,width+fw,abs(hand)))*(1.-smoothstep(.257,.327,t));
    float rWidth=.064+.019*sin(29.*t);
    float right=(1.-smoothstep(rWidth-fw,rWidth+fw,abs(xx84-.082-.016*cos(17.386*t))));
    right*=smoothstep(.012,.158,t)*(1.-smoothstep(.707,.824,t));
    float front=smoothstep(-.023,.016,by84);
    float mask=max(left,right)*front;
    float shoulder=.073+.014*sin(t*23.)-.088*smoothstep(.632,.969,t);
    mask=max(mask,smoothstep(shoulder-fw,shoulder+fw,xx84)*(smoothstep(.333,.434,t)-smoothstep(.715,.827,t))*front);
    // Two dark stripes echo one another across the bends and curl toward the head.
    float x0=mix(-.056,-.159,smoothstep(.393,.739,t))+.005*sin(45.*t);
    float x1=x0+.062+.01*cos(29.*t);
    float m0=min(abs(xx84-x0),abs(xx84-x1));
    float waist=smoothstep(.31,.521,t)*(1.-smoothstep(.72,.811,t));
    float m1=min(abs(xx84-.055),abs(xx84-.118));
    float outboard=smoothstep(.784,.841,t)+1.-smoothstep(.14,.242,t);
    float stripe=max(waist*(1.-smoothstep(.003-fw,.006+fw,m0)),outboard*(1.-smoothstep(.003-fw,.006+fw,m1)));
    float collar=1.-smoothstep(.005,.012,abs(t-(.839-.042*xx84)));
    float throat=1.-smoothstep(.031,.049,abs(xx84-.008+.043*sin(18.*t)));
    mask=max(mask,.97*collar*(1.-smoothstep(.081,.11,abs(xx84))));
    mask=max(mask,.89*throat*smoothstep(.808,.889,t)*smoothstep(-.029,.023,by84));
    mask=max(mask,stripe*mix(.34,1.,1.-smoothstep(.013,.07,fw)));
    c=mix(c*(.922+.101*work84),vec3(.008,.012,.017),mask);
    rough=.424+.19*mask+.11*work84;
    float thin=1.-smoothstep(.012,.069,fwidth(zz84));
    clean84=(1.-mask)*.27;
    float contact=mix(.908,.478,smoothstep(.00,.146,by84))*thin;
    cavity*=mix(1.,contact,.44);
   }
  #endif
  #ifdef STELE84
   {
    vec3 facet=abs(bn);
    vec2 g=(facet.y>.70?P.xz:(facet.x>facet.z?P.zy:P.xy));
    float speck=noise(g*246.18);
    float vein=noise(g*674.59+speck);
    float incision=texture2D(relief,Q).r;
    float edge=length(vec2(dFdx(incision),dFdy(incision)));
    float nearRock=1.-smoothstep(.655,2.2,length(fwidth(g)*308.));
    c*=(1.-nearRock)+nearRock*(.393+.432*vein+.44*speck+.971*smoothstep(.61,.919,speck));
    c=mix(c,vec3(.828,.822,.773),incision);
    rough=mix(.329+.119*speck*nearRock,.717,incision);
    cavity*=1.-.257*min(1.,edge);
   }
  #endif
  #ifdef FOLDED84
   float sheetKey=2.*floor(Q.x*.5+.214);
   vec2 foldedUV=Q-vec2(sheetKey,0.);
   vec4 plateMap=texture2D(relief,foldedUV);
   vec2 brushNorm=(plateMap.xy*2.-1.)*vec2(.829,-.829);
   vec3 nmSheet=vec3(brushNorm,sqrt(max(.051,1.-dot(brushNorm,brushNorm))));
   n=normalize(cotangentFrame(n,P,foldedUV)*nmSheet);
   float contactPlate=smoothstep(.021,.982,plateMap.a);
   cavity*=.36+.64*contactPlate;
   float alloy=1.;
   float millAxis=dot(P.xz,vec2(1.087,1.64));
   float brush=noise(vec2(millAxis*252.,P.y*4.47));
   float warp84=noise(vec2(millAxis*3.86,P.y*5.13)+brush*.109);
   float flake84=noise(P.xy*127.64+P.z*91.91+warp84*.537);
   float grain84=noise(P.zy*387.+P.x*342.);
   rough=plateMap.z;
   float far84=1.-smoothstep(4.,19.,dist);
   float naturalGrade=P.y-12.439;
   #ifdef KATZEN_RIBBON
    vec2 plinth84=P.xz-vec2(194.022,328.327);
    float shortWing=step(2.73,length(plinth84));
    vec2 arm84=plinth84+vec2(4.486,-3.874)*shortWing;
    float height84=P.y+7.097-.019*shortWing;
    naturalGrade=height84+.226+shortWing*.283+arm84.y*.087+.029*arm84.x;
   #endif
   if(sheetKey==2.){
    float closeSoil=1.-smoothstep(.007,.105,naturalGrade+(.97-brush)*.042);
    float trace=smoothstep(.537,.812,brush*.335+warp84*.379+flake84*.287+.072*grain84);
    float pinhole=smoothstep(.768,.933,.57*grain84+flake84*.43);
    float crust=smoothstep(.574,.93,.68*flake84+.24*warp84+.1*brush+.15*closeSoil);
    c*=.75+.16*warp84+.095*brush+.113*grain84-.318*trace-.31*pinhole;
    c=mix(c,vec3(.086,.092,.069),.61*crust+.194*trace);
    c*=1.-.363*closeSoil;
    cavity*=.871+.129*contactPlate-.219*closeSoil;
    rough=.836+.115*grain84-.071*brush;
    alloy=0.;
   }
   #ifdef KATZEN_RIBBON
   else if(sheetKey==6.){
    // Weathering steel base. Runoff has its own broad, gravity-aligned field.
    float tide=noise(P.xz*13.92+P.y*2.303)*.524+warp84*.245+brush*.179+.052*grain84;
    float fleck=smoothstep(.614,.8,tide+.107*flake84);
    float soil=1.-smoothstep(-.035,.203,naturalGrade+warp84*.043);
    c=mix(c*vec3(.736,.718,.786),vec3(.462,.124,.047),fleck);
    c*=(.619+.63*tide+.143*grain84)*(1.-.343*soil);
    rough=clamp(rough+.179*flake84-.08,.55,.892);alloy=.187;
    cavity*=.903+.097*contactPlate-.351*soil;
   }else{
    // Wide planished outer face, honed core and inner pass of the roller.
    float radius84=max(.017,length(arm84));
    float radial=dot(bn.xz,arm84/radius84);
    float outside=smoothstep(-.13,.46,radial);
    if(sheetKey==10.)outside=.046;
    if(sheetKey==4.)outside=smoothstep(-.35,.21,dot(bn.xz,vec2(-.7,-.714)));
    vec2 field=vec2(millAxis*.941+height84*.419,P.y*1.234);
    float rivulet=noise(P.xz*4.892+P.y*7.455);
    float cut84=noise(P.xz*43.32+P.y*38.79+flake84*.37);
    float cloud=noise(field*18.672+.753*rivulet)*.403+noise(P.zy*27.52+P.x*24.)*.247+flake84*.098+cut84*.252;
    float mottle=smoothstep(.313,.661,cloud+.163*(warp84-.5));
    float daub=smoothstep(.33,.986,rivulet*.413+cloud*.538+grain84*.12);
    vec2 dimple=vec2(mottle-.5,daub-.46);
    float hammer=clamp(1.-smoothstep(13.,44.,dist),.06,1.);
    vec3 ripple84=vec3(dimple.x-.15*dimple.y,.726*dimple.y,.56*dimple.x-.764*dimple.y);
    vec3 hoop84=normalize(vec3(arm84.y+.0001,0.,-arm84.x));
    float sweep84=atan(arm84.y,arm84.x);
    float rib84=sweep84*3.+height84*22.4;
    float inside84=1.-outside;
    float swath=cos(rib84+.077*warp84);
    float grind84=sin((rib84+swath*.19)*8.+cloud*.496);
    float narrow84=1.-smoothstep(.321,1.25,fwidth(rib84*8.));
    // Offset circular passes in rows on the inward-facing ribbon of the low section.
    vec2 feed=vec2(dot(arm84,vec2(.756,-.654)),height84);
    float curve84=sin(feed.y*10.47+.171*cloud);
    float stripe84=feed.x*76.3+6.64*curve84+.44*cut84+warp84;
    float ridged=sin(stripe84);
    float hairline=cos(stripe84*2.3);
    float cuts=(1.-smoothstep(1.35,3.91,fwidth(stripe84)))*shortWing;
    vec3 bend84=hoop84*(.067*ridged+.019*hairline)*cuts+vec3(0.,.021*swath+.012*grind84*narrow84,0.);
    n=normalize(n+(.306*ripple84+vec3(.046,.033,-.032)*(cut84-.5))*outside*hammer+bend84*inside84);
    float bross=inside84*(.124*swath+.078*grind84*narrow84+.071*(brush-.5)+cuts*(.126*ridged+.078*hairline));
    rough=clamp(rough*.612+.157+outside*(.152-.271*mottle+.054*daub)+bross*.482,.221,.494);
    c*=1.+bross+.062*(grain84-.5)+outside*(.604*mottle-.285*daub-.077)*hammer;
    alloy=.947-.136*cloud-.124*inside84;
    cavity*=.91+.09*contactPlate;
   }
   #endif
   #ifdef TROVA_STEEL
   else {
    float bloom=warp84*.53+flake84*.287+grain84*.105+.088*brush;
    float breast=smoothstep(.27,.39,abs(P.y-13.36));
    float spot=smoothstep(.688,.803,bloom+breast*.031+max(0.,bn.y)*.033);
    float oxideSheet=smoothstep(.39,.768,bloom+max(0.,bn.y)*.049);
    alloy=(1.-spot*.953)*(.978-.397*oxideSheet);
    c*=mix(vec3(.86,.868,.904),vec3(.556,.584,.462),oxideSheet);
    c=mix(c,vec3(.681,.663,.569),spot);
    rough=clamp(.853*rough+.105*oxideSheet+.084*brush+.228*spot,.258,.752);
    c*=1.+(.077*(brush-.5)+.092*(grain84-.5))*far84;
    c*=1.-.146*smoothstep(.493,.57,warp84)*(.75+.25*grain84);
    cavity*=.91+.09*contactPlate;
   }
   #endif
  #endif
  #if defined(WELL_EDGE) || defined(BLACK_GRANITE)
   vec2 hx=P.xz-vec2(287.99,77.34);
   vec3 hw=vec3(dot(hx,vec2(-.96254,-.27113)),dot(hx,vec2(-.27113,.96254)),P.y-12.261);
   float rockNear=1.-smoothstep(3.66,13.89,dist);
   float zoneNoise=noise(hw.xy*19.+hw.z*22.36);
   float stripe=noise((hw.xz-1.31*hw.y)*47.7);
   float basin=noise(hw.xz*5.78+hw.y*4.378);
   float silt=noise(hw.zy*119.62-hw.x*97.);
   float flen=max(length(dFdx(hw)),length(dFdy(hw)));
   float flag=1.-smoothstep(.0028,.009,flen);
   float fineZone=noise(hw.xy*224.37-hw.z*271.4);
   float pore=mix(.473,noise(hw.xz*277.+vec2(106.3,-244.2)*hw.y+fineZone*.386),flag);
   float vein=dot(vec3(stripe,silt,pore),vec3(.16,.33,.51));
   float glitter=smoothstep(.629,.774,vein+.077*zoneNoise)*flag;
   float mineral=(.412+.428*vein+.423*basin+.32*zoneNoise);
   #ifdef WELL_EDGE
    if(Q.x>2.8){
     // Grate of rolled plates over a deep, unlit opening. Filter the subgrid.
     vec2 well=hw.xy*vec2(25.43,9.82);
     vec2 dW=fwidth(well);
     vec2 line=smoothstep(vec2(.043),vec2(.084)+dW*.51,abs(fract(well)-.5));
     line=mix(line,vec2(.824,.883),smoothstep(.42,1.92,dW));
     float openW=line.x*line.y;
     c*=mix(.866+.271*silt+.166*stripe,.13+.124*zoneNoise,openW);
     rough=.647;
    }else if(Q.x>1.8){
     // Header and stretcher courses use the actual alignment of the pit.
     float top=step(.538,hw.z);
     float run84=abs(bn.x)*.96254+abs(bn.z)*.27113;
     float vertical=mix(hw.y,hw.x,step(run84,.79));
     vec2 course=vec2(vertical,hw.z-.54);
     vec2 tile84=mix(vec2(.2022,.0667),vec2(.073,.2051),top);
     if(bn.y>.61){course=hw.xy-vec2(0.,1.38);tile84=vec2(.073,.244);}
     vec2 lattice=course/tile84;
     lattice.x+=.5*mod(floor(lattice.y),2.)*(1.-top);
     vec2 fw=fwidth(lattice);
     float clink=noise(floor(lattice)*4.1167);
     vec2 joints=min(fract(lattice),1.-fract(lattice))*tile84;
     float gJoint=min(joints.x,joints.y);
     float mortar=1.-smoothstep(.0018,.0051,gJoint+silt*.0016);
     float edge=smoothstep(.002,.011,gJoint-.00248*vein);
     mortar=mix(mortar,.095,smoothstep(.173,1.,max(fw.x,fw.y)));
     float fade=1.-smoothstep(.034,.31,hw.z-.032*basin);
     vec3 clay=mix(vec3(.118,.047,.034),vec3(.241,.097,.063),clink)*(.57+.212*stripe+.31*silt+.18*zoneNoise);
     clay*=1.+.12*top;
     c=mix(clay*(.744+.274*edge),vec3(.135,.117,.093)*(.731+.407*vein),mortar)*(1.-.47*fade);
     rough=.814+.144*stripe;
    }else if(Q.x>.8){
     float damp=1.-smoothstep(.01,.194,hw.z+.039*basin);
     float runW=noise((hw.xy*18.+hw.z*1.527)+zoneNoise*.195);
     float pit=smoothstep(.701,.884,pore+.08*silt);
     c*=.48+.364*zoneNoise+.438*runW+.165*silt-.435*pit;
     c=mix(c,vec3(.051,.048,.032),.29*damp+.172*smoothstep(.44,.81,runW));
     rough=.787+.104*silt;
    }else{
     c*=min(1.55,mineral+.145*glitter);
     rough=.37+.24*stripe;
    }
   #endif
  #endif
  #ifdef FOUNDRY
   #ifdef BOWED_BRONZE
    vec2 deltaB=P.xz-vec2(-29.31090,456.92851);
    vec3 castB=vec3(dot(deltaB,vec2(.43804,-.89896)),dot(deltaB,vec2(-.89896,-.43804)),P.y+8.92733);
    vec3 baseB=c;
    vec3 plainB=n;
   #endif
   vec4 chisel=texture2D(relief,Q);
   if(Q.y<-.5)chisel=vec4(.5,.5,Q.x,-1.-Q.y);
   vec2 bindNormal=(chisel.xy*2.-1.)*vec2(.74,-.74);
   #ifdef BOWED_BRONZE
    bindNormal*=.691;
   #endif
   vec3 nm=vec3(bindNormal,sqrt(max(.042,1.-dot(bindNormal,bindNormal))));
   n=normalize(cotangentFrame(n,P,Q)*nm);
   float openCast=smoothstep(.073,.93,chisel.a);
   float mill=noise(P.xy*117.+P.z*59.);
   #ifdef PAINT_BLITT
    vec2 songSpace=vec2(P.x+15.3935,664.4764-P.z);
    float uSong=dot(songSpace,vec2(.96529,-.261176));
    float vSong=dot(songSpace,vec2(.261176,.96529));
    float zSong=P.y+21.291;
    float groove=noise(vec2(31.*uSong,336.*zSong)+vSong*162.);
    float rainSong=noise(vec2(uSong*151.,zSong*23.92)+.273*mill);
    float runoff=abs(uSong-.354+.011*(groove-.5));
    float rimOx=1.-smoothstep(.002,.017,runoff+.103*max(0.,.962-zSong));
    rimOx*=smoothstep(.837,.988,zSong)*(1.-smoothstep(1.037,1.084,zSong));
    rimOx*=.33+.67*rainSong;
    rimOx+=.18*(1.-smoothstep(.001,.012,abs(uSong+.532)))*smoothstep(1.516,1.612,zSong)*(1.-smoothstep(1.671,1.702,zSong));
    float dried=mix(.108,.82,smoothstep(.147,.181,-vSong));
    float dirt=(1.-smoothstep(-.033,.17,zSong))*(.682+.313*mill);
    c*=.914+.072*groove+.087*mill-.327*dirt;
    c=mix(c,vec3(.187,.071,.017),clamp(rimOx*dried+.151*dirt,0.,1.));
    rough=clamp(.398+.25*chisel.z-.096*mill+.247*dirt+.103*rimOx,.335,.73);
    cavity*=.54+.46*openCast;
   #elif defined(BLACK_GRANITE)
    float pitting=smoothstep(.61,.93,1.-vein);
    float backing=.711+.258*mineral+.111*stripe;
    vec3 stoneTone=c*backing*(.627+.731*vein+.227*silt-.32*pitting);
    c=mix(stoneTone,c*(.765+.541*vein),1.-rockNear*.71);
    c+=vec3(.142,.143,.146)*glitter*rockNear;
    rough=clamp(.339+.094*stripe+.156*chisel.z-.042*glitter,.368,.548);
    cavity*=.53+.47*openCast;
   #elif defined(QUARRY_STONE)
    float streak=noise(P.xz*27.51+P.y*73.);
    float speck=noise(P.xy*261.72+P.z*181.);
    float glints=smoothstep(.77,.91,speck+.14*streak);
    #ifdef WEST_FIGURE
     vec3 wp85=P-vec3(-39.51,5.47,-8.87);
     float mm85=max(length(dFdx(wp85)),length(dFdy(wp85)));
     vec2 stone85=wp85.xz+vec2(.38,1.11)*wp85.y;
     float salt85=noise(stone85*48.+mill*.72);
     float grain85=noise(stone85*164.+vec2(1.18*salt85));
     float vein85=noise(vec2(stone85.x*16.65,stone85.y*68.37)+salt85+.221*grain85);
     float flint85=smoothstep(.75,.932,grain85*.34+speck*.66+vein85*.164);
     float pits85=1.-smoothstep(.124,.205,grain85*.57+vein85*.22+speck*.21);
     float stain85=(1.-smoothstep(.162,.28,salt85*.527+vein85*.473))*(.52+.39*openCast);
     float close85=1.-smoothstep(.002,.008,mm85);
     c*=1.-min(.79,(flint85*.71+.67*pits85+.18*grain85)*close85+stain85*.48);
     c*=mix(vec3(.549,.565,.554),vec3(1.),smoothstep(.21,.9,openCast+.13*streak));
     n=normalize(n+vec3(grain85-.48,salt85-.5,vein85-.52)*(.115*close85));
    #endif
    c*=(.77+.20*mill+.23*speck+.068*streak+.31*glints);
    rough=clamp(.12+chisel.z*.846-.088*streak,.488,.856);
    cavity*=.54+.46*openCast;
   #else
   float castRub=.52*openCast+.23*max(0.,bn.y)+.22*mill;
   {
    vec3 weight=pow(abs(bn),vec3(3.15));
    weight/=max(.001,dot(weight,vec3(1.)));
    vec3 oxPos=vec3(P.x,-P.y,-P.z)*1.75;
    vec3 oxide=texture2D(albedo,oxPos.zy).rgb*weight.x+texture2D(albedo,oxPos.xz).rgb*weight.y+texture2D(albedo,oxPos.xy).rgb*weight.z;
    float patina=clamp(dot(oxide,vec3(5.22,10.47,3.86)),.395,2.19);
    float rinse=noise(vec2(dot(P.xz,vec2(81.61,48.39)),P.y*6.53)+mill*.137);
    float grain=noise(P.xy*316.52+P.z*149.4);
    float rain=smoothstep(.599,.91,rinse+.12*(patina-.95))*(1.-smoothstep(.57,.925,abs(bn.y)));
    float castWear=smoothstep(.33,.905,castRub+.08*patina+.197*(grain-.51));
    castWear*=1.-rain*.55;
    c*=mix(.889,1.21,castWear)*mix(1.,patina,.624)*(.874+.182*grain);
    c=mix(c,vec3(.122,.326,.311),rain*(.163+.282*mill)*openCast);
    c*=mix(vec3(.887,.894,.934),vec3(1.16,1.08,1.005),castWear);
    rough=clamp(chisel.z+.108-.241*castWear+.079*(patina-1.)-.05*mill,.271,.764);
    #ifdef BOSTON_ROCK
     c=mix(c,c*vec3(.93,.745,.59),.78);
     c=mix(c,vec3(.047,.037,.032),rain*.737);
     rough=min(.793,rough+.089);
    #endif
    #ifdef LAMENT_CAST
     c=mix(c,c*vec3(.72,.788,.711),openCast*.44);
     c*=.712+.289*grain+.144*mill;
     c=mix(c,vec3(.035,.047,.043),rain*.52);
     rough=clamp(rough+.186+.072*grain,.46,.763);
    #endif
    #ifdef WING_CAST
     float ribbonNoise=noise(vec2(dot(P.xz,vec2(38.8,83.4)),P.y*9.6)+grain*.136);
     float runoff=pow(smoothstep(.238,.94,ribbonNoise+.22*rinse),3.);
     float salt=smoothstep(-.278,.97,bn.y+runoff*.714+.351*(patina-.985));
     c=mix(c*vec3(.658,.896,.978),vec3(.296,.48,.458),salt*openCast*.938);
     float fillet=smoothstep(.27,.91,openCast+.16*bn.y);
     c*=mix(vec3(.34,.411,.394),vec3(.879,1.061,.96),fillet)*(.543+patina*.369);
     c=mix(c,vec3(.375,.546,.499),.355*salt*fillet*(.43+.57*grain));
     rough=min(.784,rough+.088-.061*fillet);
    #endif
    #ifdef BOWED_BRONZE
     float fineB=1.-smoothstep(.0023,.0083,length(fwidth(castB)));
     float stainB=noise(castB.xy*22.17+castB.z*8.463);
     float poresB=noise(castB.xz*224.2+castB.y*vec2(194.04,-228.34));
     float toothB=mix(.53,.578*poresB+.422*grain,fineB);
     if(Q.x>1.5){
      // Suppress normal texture influences on the unbaked horizontal mount.
      openCast=1.;
      n=plainB;
      float freckleB=smoothstep(.753,.895,toothB);
      float rimB=max(abs(castB.x)-.40,abs(castB.y-.0374)-.319);
      if(Q.x<2.5){
       c=baseB*(.523+.256*stainB+.439*toothB+.083*mill-.486*freckleB);
       c*=.39+.61*smoothstep(-.026,.068,rimB);
       c*=.58+.42*smoothstep(-.22,-.047,castB.z+.037*stainB);
       rough=.822+.081*mill;
      }else{
       float leakB=smoothstep(.091,.188,max(abs(castB.x)-.098,abs(castB.y+.014))+.037*stainB);
       c=baseB*(.739+.523*toothB+.283*stainB-.47*freckleB)*(.49+.51*leakB);
       c=mix(c,vec3(.095,.203,.139),.62*smoothstep(.28,.67,stainB));
       c*=.66+.34*smoothstep(-.01,.021,abs(rimB));
       rough=.494+.154*toothB;
      }
     }else{
      // Dark tracks washed down the bronze from the two upturned edges.
      float fluteB=noise(vec2(castB.x*139.09+toothB*.411,castB.z*7.99));
      float hardB=noise(vec2(castB.x*302.5+.17*stainB,castB.z*27.1));
      float trailB=mix(.504,fluteB*.63+hardB*.37,.338+.662*fineB);
      float dustB=smoothstep(.517,.866,trailB+.172*stainB);
      c=mix(c,baseB*vec3(.846,1.023,.879),.508);
      c=mix(c,vec3(.136,.316,.215),.21*dustB);
      c*=(.424+.392*toothB+.76*trailB)*(.89+.19*stainB);
      c*=.65+.35*openCast;
      rough=clamp(.652+.107*chisel.b-.097*mill+.103*(toothB-.572),.49,.78);
     }
    #endif
    cavity*=.53+.47*openCast;
   }
   #endif
  #endif
  #ifdef ASSEMBLY
   vec4 shaped=texture2D(relief,Q);
   c*=texture2D(albedo,Q).rgb;
   vec2 slope=(shaped.xy*2.-1.)*.864;
   n=normalize(cotangentFrame(n,P,Q)*vec3(slope,sqrt(max(.06,1.-dot(slope,slope)))));
   rough=clamp(shaped.b,.289,.978);
  #endif
  #ifdef CURVED_SEAT
   float powder=noise(P.xz*44.86+vec2(P.y*15.96));
   float wear=smoothstep(.36,.87,noise(P.xy*vec2(1.6,18.)+P.z*3.)+.118*powder);
   float rub=smoothstep(.808,.955,noise(P.xz*21.+vec2(P.y*218.))+powder*.118);
   float nick=1.-smoothstep(.001,.011,abs(bn.y-.76));
   c=c*(.875+.063*powder+.117*wear)+(.022+.042*nick)*rub*vec3(1.,.73,.55);
   rough=.565+.103*powder-.124*wear;
  #endif
  #ifdef RAKED_BEDS
   float bedLight=1.;
  #endif
  #ifdef WALTHAM
   float localSun=1.;
  #endif
  #ifdef KALE
   // UV.x follows the midrib, UV.y goes from edge to edge.
   float f=abs(Q.y-.5);
   float curl=noise(vec2(Q.x*28.,f*14.));
   float aa=max(.003,fwidth(f));
   float vein=1.-smoothstep(.007,.018+aa,f);
   float diagonal=Q.x-.313*f+.038*curl;
   float ribs=1.-smoothstep(.021,.083+aa,abs(fract(diagonal*6.91)-.5));
   float speckle=fbm(Q*49.);
   c*=mix(.57,1.07,smoothstep(.04,.619,Q.x));
   c*=.751+.276*speckle+.181*curl;
   c+=c*vec3(.73,.55,.26)*max(vein,.27*ribs)*(1.-smoothstep(.027,.079,aa));
   rough=.644+.151*curl;
  #endif
  #ifdef LAPPED
   // An integral of the exposed shadow under a lap. Compensate for
   // subpixel courses on the hillside and in the reflected image.
   float t=(P.y+11.137)/.116;
   float w=max(fwidth(t),.005);
   float q0=t-.5*w,q1=t+.5*w;
   float seam=((floor(q1)-floor(q0))*.129+
     min(fract(q1),.129)-min(fract(q0),.129))/w;
   float k=1.-smoothstep(.32,1.2,w);
   float sc=fract(t);
   vec2 grain=vec2(P.x+P.z*.813,P.y*5.76);
   float tone=noise(grain*vec2(.88,.487)+.022*noise(P.xz*7.33));
   float drizzle=noise(grain*vec2(2.13,.057));
   float stain=smoothstep(.44,.84,drizzle*.572+.428*noise(grain*vec2(.493,.14)));
   c*=mix(vec3(1.),vec3(.847,.866,.826),stain);
   c*=(.88+.194*tone)*(1.-.356*seam+.069*k*(sc-.5));
   cavity*=1.-.145*seam;
   n=normalize(n+vec3(0.,-.047+.21*seam,0.));
   rough=.673+.167*tone;
  #endif
  #ifdef COURSEROOF
   // Bands follow the downslope direction of each measured roof.
   vec2 slope=normalize(n.xz+vec2(.0001,.00013));
   vec2 grain=vec2(dot(P.xz,vec2(-slope.y,slope.x))/.386,dot(P.xz,slope)/.157);
   vec2 w=fwidth(grain);
   float vis0=1.-smoothstep(.28,1.1,max(w.x,w.y));
   grain.x+=.43*floor(grain.y);
   float cell=noise(floor(grain)+.17);
   float edge=1.-smoothstep(.042,.131,fract(grain.y));
   float aging=noise(vec2(dot(P.xz,vec2(-slope.y,slope.x)),P.y*.23));
   c*=(.827+.312*aging+.37*(cell-.5)*vis0)*(1.-.21*edge*vis0);
   rough=.794+.111*aging;
  #endif
  #ifdef DISTANT
   float groundNoise=fbm(P.xz*.093+P.y*.316);
   c*=.748+.424*groundNoise;
   if(batchLimit<-.5 && dist<490.){
    // Invariant in world space, even in tilted and reflected views.
    vec2 knot=P.xz+P.y*vec2(.636,-.793);
    float gap=fbm(knot*1.042);
    float weight=1.-smoothstep(188.,490.,dist);
    float grain=fbm((P.zy-P.x*vec2(.212,1.472))*3.85+12.24);
    float rim=1.-abs(dot(v,n));
    if(.624*gap+.376*grain < weight*(.366+.113*rim))discard;
    c*=mix(1.,.03+gap*.81+1.09*grain,weight);
    n=normalize(n+weight*vec3(gap-.46,grain-.302,noise(knot*2.71)-.5));
   }
   rough=.92;
  #endif
  #ifdef SEDGE
   c*=mix(.28,1.19,smoothstep(.03,.94,Q.x));
   n=normalize(vec3(n.x,n.y+.364,n.z));
   rough=.827;
  #endif
  #ifdef BOG
   vec2 m=P.xz*vec2(3.6,7.2);
   n=normalize(vec3(.047*(noise(m+clockTime*.31)-.5),1.,.056*(noise(m*.64-clockTime*.271)-.5)));
   rough=.294;
  #endif
  #ifdef STRIPE
   float coat=noise(P.xz*54.7)+.54*noise(P.xz*13.5)-.32*noise(P.xz*2.85);
   if(coat<.098)discard;
   c*=mix(.26,.86,smoothstep(.14,.97,coat));
   rough=.87;
  #endif
  #ifdef GROUND
   vec2 mp=P.xz;
   vec2 around=(vec2(noise(mp*4.47),noise(mp.yx*3.31))-.5)*.174;
   #ifdef GREEN_PATH
    // Registered distance to the physical cut, in metres. Keep the
    // broad breakup in the grass but don't move a kerb by 9 cm.
    vec2 keyUV=Q+around*.079/vec2(192.,160.);
   #else
    vec2 keyUV=Q+around/vec2(192.,160.);
   #endif
   #ifdef LOCAL_TILE
   float rangeFade=smoothstep(142.,190.,distance(walkingEye.xz,P.xz));
   vec4 f=gradeTex(mask,keyUV,maskRatio,rangeFade);
   #else
   vec4 f=texture2D(mask,keyUV);
   #endif
   vec3 edging=texture2D(contactTex,keyUV).rgb;
   #ifdef OLD_GROVE
    float courtMask=courtEdge(mp);
    vec2 bitPos=mp+.034*vec2(noise(mp*.86),noise(mp*1.34+187.));
    vec2 dxBit=dFdx(bitPos),dyBit=dFdy(bitPos);
    vec2 tiny=vec2(noise(mp*21.),noise(mp.yx*19.7+7.))-.5;
    vec2 mineralUV=Q+(tiny*.022+.032*vec2(noise(mp*6.7),noise(mp.yx*4.1)))/vec2(192.,160.);
    vec2 crA=texture2D(contactTex,mineralUV).ra;
    float sharpness=max(.021,fwidth(crA.y));
    float fracture=smoothstep(.655-sharpness*.42,.925+sharpness*.23,crA.g);
   #endif
   float paving=f.r;
   #ifdef GREEN_PATH
    float offsetM=(paving-.5)*.4;
    float wearFine=noise(mp*14.51)+.51*noise(mp.yx*36.5)-.755;
    float edgeM=offsetM+.013*wearFine;
    float stepM=max(.004,.58*fwidth(edgeM));
    float resolveM=1.-smoothstep(.049,.194,length(fwidth(mp)));
    float cutM=smoothstep(-.009-stepM,.009+stepM,edgeM);
    paving=mix(paving,cutM,resolveM);
    float edgeMask=(1.-smoothstep(.006+stepM,.031+stepM,abs(edgeM+.005)))*resolveM;
    vec2 uvx=dFdx(mp),uvy=dFdy(mp);
    float detP=uvx.x*uvy.y-uvy.x*uvx.y;
    vec2 dpM=mat2(uvy.y,-uvy.x,-uvx.y,uvx.x)*vec2(dFdx(offsetM),dFdy(offsetM));
    dpM*=sign(detP)/max(abs(detP),1.e-10);
   #endif
   #ifdef WEST_BED
    vec2 west=bedCoord(mp);
    float zone=1.-smoothstep(.414,.485,max(abs(west.x-.5),abs(west.y-.5)));
    vec4 state=vec4(0.);
    vec3 earthy=vec3(0.);
    vec2 soildx=dFdx(mp),soildy=dFdy(mp);
    // Resolve the rough cut onto the existing paved walk. Carry the same
    // mineral grains onto its worn edge. The broad vegetation mask alone
    // used to project entire leaf photographs onto this narrow shoulder.
    if(zone>.0001){
     state=bedParams(west);
     earthy=bedColor(mp,soildx,soildy);
    }
    float soilMix=zone*state.y;
    float shoulder=zone*(1.-smoothstep(1.108,1.266,length(mp-vec2(-18.49,3.49))));
    paving=mix(paving,1.,shoulder);
   #endif
   float lane=f.g*(1.-paving);
   float wet=f.b*(1.-max(paving,f.g));
   float macro=fbm(mp*.17)+.052*(noise(mp*8.)-.5);
   float edge=abs(paving-.5);
   float debris=noise(mp*19.);
   #ifndef GREEN_PATH
    paving=clamp(paving+(.4*debris+.35*noise(mp*5.)-.375)*(1.-2.*edge),0.,1.);
   #endif
   #ifdef LIBRARY_APRON
    // The red survey channel is a distance to the 2013 paths in
    // this rectangle. Smooth only over the pixel's actual footprint.
    vec2 zone=min(mp-vec2(156.,59.),vec2(224.,105.)-mp);
    float imprint=smoothstep(0.,2.,min(zone.x,zone.y));
    float footprint=length(fwidth(mp));
    float closeEdge=imprint*(1.-smoothstep(.048,.217,footprint));
    float gapM=.4*(f.r-.5)+.018*(debris-.5);
    float widthM=max(.006,.472*fwidth(gapM));
    paving=mix(paving,smoothstep(-widthM-.005,widthM+.005,gapM),closeEdge);
    float shoulderM=closeEdge*(1.-smoothstep(.003,.028+widthM,abs(gapM+.006)));
   #endif
   #ifdef BROWN_WALK
    vec2 yardEdge=min(mp-vec2(260.,98.),vec2(350.,151.)-mp);
    float yardFoot=length(fwidth(mp));
    float yardCut=smoothstep(.05,1.14,min(yardEdge.x,yardEdge.y))*(1.-smoothstep(.064,.28,yardFoot));
    float yardGap=.40*(f.r-.5)+.021*(debris-.5);
    float footprintEdge=max(.01,.489*fwidth(yardGap));
    paving=mix(paving,smoothstep(-footprintEdge,footprintEdge,yardGap),yardCut);
   #endif
   vec2 grassUV=lawnUV(mp);
   float dry=drying(mp,macro);
   vec3 meadow=groundGrass(texture2D(albedo,grassUV).rgb,texture2D(albedo,grainUV(mp)).rgb,
     fieldColour(fieldUV(mp,around)),macro,dry);
   #ifdef WEST_BED
    vec3 earth=texture(loamLayers,vec3(mat2(.88,.47,-.47,.88)*mp/2.45,0.)).rgb;
    earth=mix(earth,earthy,shoulder);
   #elif defined(GARDEN_MAP)
    vec3 earth=texture(loamLayers,vec3(mat2(.88,.47,-.47,.88)*mp/2.45,0.)).rgb;
   #else
    vec3 earth=texture2D(chaff,mat2(.88,.47,-.47,.88)*mp/2.45).rgb;
   #endif
   #ifdef TURF_ECOLOGY
    vec4 cohort=growthAt(loamLayers,mp);
    float vitality=yardWeight(mp);
    vec3 surveyed=swardColor(mp,cohort,texture2D(albedo,lawn1(mp)).rgb,
         texture2D(albedo,lawn2(mp)).rgb,fieldColour(field1(mp)),macro,dry);
    meadow=mix(meadow,surveyed,vitality);
    meadow=mix(meadow,condition(meadow,cohort,dry,debris),vitality);
    vec3 intact=meadow;
    vec3 mineralSample=vec3(.5,.5,.81);
    float bareWeight=0.;
    float courtField=vitality*exterior(mp);
   #endif
   float pocket=(wet+.17*noise(mp*9.1)+.23*macro-.12);
   meadow=mix(meadow,earth,smoothstep(.21,.91,pocket)*.91);
   meadow=mix(meadow,leafLitter(mp/2.42),smoothstep(.48,1.13,pocket)*.82);
   meadow=mix(meadow,earth,smoothstep(.52,.96,edging.g)*(.36+.44*debris));
   #ifdef TURF_ECOLOGY
    float season=exposedBand(cohort,wet,edging.g);
    float transition=courtField*smoothstep(.012,.211,season+wet*.51);
    // Work with the physical footprint. The noisy edge can be narrower
    // than a quad, so gradients are evaluated before the branch.
    vec2 peat=peatUV(mp),granule=gritUV(mp);
    vec2 fdx=dFdx(peat),fdy=dFdy(peat);
    vec2 gdx=dFdx(granule),gdy=dFdy(granule);
    if(transition>.0001){
     vec2 heights=vec2(textureGrad(loamLayers,vec3(peat,9.),fdx,fdy).r,
                       textureGrad(loamLayers,vec3(granule,9.),gdx,gdy).g);
     vec2 amount=mixCut(mp,cohort,season,edging.g,macro,heights,debris);
     vec3 peatBase=textureGrad(loamLayers,vec3(peat,5.),fdx,fdy).rgb;
     vec3 sandBase=textureGrad(loamLayers,vec3(granule,6.),gdx,gdy).rgb;
     vec3 plinth=earthMix(cohort,amount,peatBase,sandBase);
     bareWeight=amount.y*transition*(1.-paving)*(1.-lane);
     meadow=mix(meadow,mix(intact,plinth,amount.y),transition);
     #ifdef TURF_ECOLOGY
      vec3 a=textureGrad(loamLayers,vec3(peat,7.),fdx,fdy).rgb;
      vec3 b=textureGrad(loamLayers,vec3(granule,8.),gdx,gdy).rgb;
      a.xy=transpose(peatTurn)*(a.xy-.5)+.5;
      b.xy=transpose(gritTurn)*(b.xy-.5)+.5;
      mineralSample=mix(a,b,amount.x);
      mineralSample.z=clamp(mineralSample.z-.051*(1.-cohort.y),.352,.982);
     #endif
    }
   #endif
   #ifdef FESCUE
    float longGrass=fescue(mp);
    float gold=clamp(.28+.36*dry+.45*noise(mp*.34),.1,1.);
    meadow*=mix(vec3(1.),mix(vec3(1.42,1.05,.84),vec3(2.29,1.405,1.39),gold),longGrass);
   #endif
   vec3 path=texture2D(walkColor,mp/2.7).rgb;
   path*=mix(.72,1.14,macro);
   float court=(1.-smoothstep(30.,44.,length(mp)))*smoothstep(-2.,8.,mp.y+36.);
   path=mix(path,path*vec3(.82,.865,.94),court);
   path*=.84+.22*noise(mp*vec2(1.7,1.9))+.055*debris;
   #ifdef OLD_GROVE
    // A shaded path loses binder at the earth edge. The lighter grit
    // and the dull repair compound react differently to the same sun.
    vec3 pitch=vec3(0.);
    float newWalk=courtMask*(1.-smoothstep(.025,.242,f.a));
    float aged=0.;
    float soak=0.;
    if(newWalk*paving>.002){
     pitch=aggregate(bitPos,dxBit,dyBit);
     float chips=smoothstep(.07,.331,pitch.r);
     float foot=noise(mp*.36+.5*macro+3.);
     float rust=smoothstep(.43,.84,noise(mp*2.33+21.)*.46+.64*macro);
     float crease=smoothstep(.33,.73,crA.g);
     aged=clamp(.17+foot*.36+.26*macro+.173*debris+.26*chips,0.,1.);
     float dapple=noise(mp*6.67)*.073+noise(mp*1.52)*.116;
     float grit=clamp(.366+.613*pitch.r+.091*aged+.012*chips,.14,.874);
     vec3 tarColour=vec3(grit*grit)*vec3(.912,.866,.786);
     tarColour*=mix(vec3(.917,.958,.996),vec3(1.057,.969,.867),rust);
     tarColour*=.645+.329*macro+.129*foot+dapple;
     soak=clamp(.47*edging.r+.66*edging.b*(1.-.3*foot)+.429*crease,0.,1.);
     tarColour*=1.-.237*soak;
     tarColour*=1.-.59*fracture*(.71+.29*debris);
     tarColour+=vec3(.0077,.0064,.0047)*crease*(1.-fracture)*chips;
     float sand=smoothstep(.19,.61,edging.g+.21*debris+.077*noise(mp*77.));
     tarColour=mix(tarColour,earth,sand*.42);
     path=mix(path,tarColour,newWalk);
    }
   #endif
   // Exterior slabs under arcades and on civic walks. Distances are metres.
   // The alpha code below 0.3 is reserved for light paving. Its joints get
   // narrower in screen space, with filtered falloff rather than black lines.
   float slab=smoothstep(.041,.209,f.a)*(1.-smoothstep(.257,.35,f.a));
   vec2 paveAxis=mat2(.98617,.16571,-.16571,.98617)*mp;
   vec2 cuts=vec2(1.793,1.471);
   #ifdef GREEN_PATH
    // Smaller granite courses on the forecourt only. Axes follow the
    // bookstore wall and return to the campus paving outside the beds.
    vec2 apronXY=paveAxis-vec2(-56.58,321.68);
    float apronRange=max(abs(apronXY.x)-20.131,abs(apronXY.y)-4.085);
    float apronMask=1.-smoothstep(-.083,.054,apronRange);
    float apronCourse=1.-step(0.,apronRange);
    vec2 unitCell=mix((paveAxis+vec2(.819,.908))/cuts,(apronXY+vec2(20.131,4.085))/vec2(1.219,.817),apronCourse);
    cuts=mix(cuts,vec2(1.219,.817),apronCourse);
   #else
    vec2 unitCell=(paveAxis+vec2(.819,.908))/cuts;
   #endif
   vec2 inCell=fract(unitCell);
   vec2 metres=min(inCell,1.-inCell)*cuts;
   vec2 pixelM=max(vec2(.00126),fwidth(paveAxis));
   vec2 band=1.-smoothstep(vec2(.003)-.54*pixelM,vec2(.0064)+.54*pixelM,metres);
   band*=vec2(1.)-smoothstep(vec2(.036),vec2(.19),pixelM);
   float scored=max(band.x,band.y);
   vec2 ct=floor(unitCell);
   float variations=noise(ct*5.91)*.133+.91;
   float lichen=exp(-min(metres.x,metres.y)*17.)*pow(noise(mp*6.2),2.1);
   vec3 lime=vec3(.123,.109,.086)+path*vec3(1.17,1.148,1.068);
   lime*=variations*(1.-.49*scored-.18*lichen);
   #ifdef GREEN_PATH
    // A cut through gravel and thin turf leaves sandy fines outside the
    // lip and subdued dark particles in expansion joints. No sun term.
    float pollen=clamp(.19+edging.r*.34+edging.b*.31+wearFine*.093,0.,.71);
    float grainFine=noise(mp*62.4+ct*.13)-.5;
    float edgeSmear=exp(-min(metres.x,metres.y)*9.23)*pollen;
    vec3 sparkle=vec3(.046,.044,.039)*grainFine*resolveM;
    vec3 dalle=lime*(.928+.091*noise(ct*3.4+31.))*(vec3(.968,.97,1.)+sparkle);
    lime=mix(lime,dalle,apronMask);
    lime*=1.-.26*(1.-smoothstep(.002,.009+.49*pixelM.y,abs(apronRange)))*resolveM;
    lime*=1.-.18*edgeSmear-.093*pollen;
    float leach=(1.-smoothstep(.16,.52,abs(offsetM)*2.45))*(1.-paving);
    meadow=mix(meadow,earth,.29*leach);
   #endif
   path=mix(path,lime,slab);
   #ifdef CLAYPATH
   // Alternating two-by-one clay pavers, actual modules ~8 x 4" incl bed.
   // Evaluate the same lattice across the -80 m boundary. Integrate joints to
   // a medium average albedo as the footprint of a fragment exceeds a paver.
   float redwalk=smoothstep(.282,.712,f.a)*smoothstep(.16,.86,paving);
   #ifdef LIBRARY_APRON
    float courtClay=0.,clayRough=.81;
   #endif
   #ifdef LIBRARY_APRON
    float bw=max(.022,.554*fwidth(f.a));
    float fired=smoothstep(.494-bw,.494+bw,f.a);
    redwalk=mix(redwalk,fired*smoothstep(.146,.651,paving),closeEdge);
   #endif
   mat2 kilna=mat2(.8660254,.5,-.5,.8660254);
   vec2 bed=kilna*mp;
   vec2 proj=max(vec2(.00011),fwidth(bed));
   float pxm=max(proj.x,proj.y);
   float sharp=1.-smoothstep(.018,.113,pxm);
   vec2 tilt=vec2(0.);
   if(redwalk>.001){
    #ifdef BUSINESS
    // At Lemberg the cast pavers are laid in concentric courses.
    // Quantize the circumference to an integer block count in every
    // course, so there is no discontinuity across the angular seam.
    vec2 r=mp-vec2(-325.69,443.65);
    float radius=length(r),index=floor(radius/.128);
    float count=max(4.,floor((index+.5)*.128*6.2831853/.214+.5));
    float theta=atan(r.y,r.x);
    vec2 uvcell=vec2((theta*.15915494+.5)*count+mod(index,2.)*.5,radius/.128);
    vec2 id=vec2(mod(floor(uvcell.x),count),index);
    vec2 coord=fract(uvcell)*vec2(.214,.128);
    vec2 sizeM=vec2(.214,.128);
    vec2 e=r/max(.001,radius);
    mat2 radial=mat2(-e.y,e.x,e.x,e.y);
    #else
    vec2 pitch=bed/.1016;
    vec2 id=floor(pitch);
    float cycle=mod(id.x+id.y,4.);
    vec2 axis=cycle<2.?vec2(1.,0.):vec2(0.,1.);
    id-=axis*mod(cycle,2.);
    vec2 coord=(pitch-id)*.1016;
    vec2 sizeM=(1.+axis)*.1016;
    #endif
    vec2 d0=min(coord,sizeM-coord);
    vec2 grad=1.-smoothstep(vec2(.0007)-proj*.44,vec2(.0046)+proj*.54,d0);
    float seamC=mix(.086,max(grad.x,grad.y),sharp);
    float grey=hash(id+31.);
    float tone=hash(id*1.764);
    float mottle=hash(id*.477+8.);
    float kilndark=(.79+.387*tone)*mix(1.,.68,smoothstep(.91,1.,mottle));
    vec3 clay=mix(vec3(.293,.101,.061),vec3(.223,.13,.086),smoothstep(.54,.95,grey));
    clay=mix(vec3(.265,.109,.069),clay*kilndark,sharp);
    #ifdef BUSINESS
    vec3 arcStone=mix(vec3(.326,.277,.208),vec3(.212,.221,.212),smoothstep(.31,.84,grey));
    arcStone=mix(arcStone,vec3(.349,.165,.109),smoothstep(.91,.999,grey)+.284*mod(floor(index/9.),2.));
    clay=mix(vec3(.261,.209,.149),arcStone*kilndark,sharp);
    #endif
    #ifdef YAKUS
    vec3 bleached=mix(vec3(.35,.28,.214),vec3(.216,.241,.239),smoothstep(.38,.87,grey));
    clay=mix(vec3(.29,.262,.231),bleached*kilndark,sharp);
    #endif
    clay=(clay*.712+clay*path*1.47)*(.792+.484*macro)*(.933+.135*debris);
    #ifdef LIBRARY_APRON
     // Work on the surveyed clay mask. The drain positions and openings
     // are shared with library_plaza.py, farber.py and goldfarb.py.
     // Pale bloom and polishing are inferences. No screen-space pattern.
     vec2 bounds=abs(mp-vec2(181.,77.))*vec2(1./27.,1./29.);
     courtClay=redwalk*(1.-smoothstep(.864,1.,max(bounds.x,bounds.y)));
     if(courtClay>.001){
      vec2 mouth=vec2(177.81,64.07),elbow=vec2(174.27,77.16);
      vec2 chamfer=vec2(167.65,73.98);
      float worn=min(footfall(mp,mouth,elbow),footfall(mp,elbow,vec2(171.67,89.11)));
      worn=min(worn,footfall(mp,chamfer,mouth));
      worn=min(worn,footfall(mp,mouth,vec2(192.45,79.87)));
      worn=min(worn,footfall(mp,elbow,vec2(201.59,80.91)));
      vec2 distA=mp-vec2(174.12,75.129);
      vec2 distB=mp-vec2(190.325,76.584);
      vec2 trap=dot(distA,distA)<dot(distB,distB)?distA:distB;
      float tide=length(trap);
      float granite=noise(mp*2.14);
      float groups=noise(bed*vec2(.719,1.214)+.159*granite);
      float shuffle=sharp*(mottle-.5);
      float shine=1.-smoothstep(.308,2.027,worn+.35*(groups-.5)+.14*shuffle);
      // Fine grains disappear with the paver. Wider rain and salt marks
      // follow the laid bed at all distances and straddle tile borders.
      float small=(debris-.5)*sharp;
      float bloom=noise(bed*vec2(.743,4.014)+.157*granite);
      float weather=smoothstep(.613,.942,.35*groups+.33*bloom+.32*granite+.14*small+.071*shuffle);
      float rim=1.-smoothstep(.021,.217,abs(tide-.56+.084*granite));
      float rubbed=clamp(shine*.613+.381*rim+weather*.512,0.,1.);
      float inlay=seamC*(.16+.415*weather);
      float joint=smoothstep(.47,.86,bloom+.27*small)*inlay;
      float older=smoothstep(.27,.74,groups+.096*shuffle);
      vec3 unitClay=clay*(.879+.219*granite+.238*shuffle+.125*small-.122*older);
      unitClay=mix(unitClay,vec3(dot(unitClay,vec3(.253,.625,.122))),.176*older);
      vec3 salt=vec3(.434,.351,.286)*(.841+.241*granite+.11*small);
      unitClay=mix(unitClay,salt,clamp(.192*weather+.081*shine+.137*rim+joint,0.,.454));
      // A dark sediment margin next to the cast-iron frame. Keep the
      // weathered sections dry. The broad highlight comes from the roughness below.
      unitClay*=.849+.151*smoothstep(.281,1.194,tide+.137*small);
      clay=mix(clay,unitClay,courtClay);
      clayRough=clamp(.818+.094*older-.205*rubbed+.117*seamC+.073*shuffle+.15*small,.528,.947);
     }
    #endif
    path=mix(path,mix(clay,clay*.452+vec3(.017,.014,.01),seamC),redwalk);
    #ifdef BUSINESS
    tilt=radial*(4.*grad*(1.-grad)*sign(coord-.5*sizeM)+vec2(grey-.5,tone-.5)*.31)*redwalk*sharp;
    #else
    tilt=transpose(kilna)*(4.*grad*(1.-grad)*sign(coord-.5*sizeM)+vec2(grey-.5,tone-.5)*.31)*redwalk*sharp;
    #endif
   }
   #endif
   // Separate aggregate and repaired fissures. Two slow warp fields keep
   // the photographed bitumen from repeating every 4.8 metres across a lot.
   vec2 roadXY=mp+vec2(noise(mp*.198),noise(mp.yx*.163))*.47;
   mat2 skew=mat2(.357,.934,-.934,.357);
   vec2 along=roadXY/4.8,across=skew*roadXY/5.37+.432;
   float seam=smoothstep(.318,.725,noise(mp*.191)+.062*noise(mp*1.331));
   vec3 road=mix(texture2D(roadColor,along).rgb,texture2D(roadColor,across).rgb,seam);
   float chalk=fbm(mp*.237);
   road*=.684+.492*chalk+.162*noise(mp*.53);
   road*=mix(vec3(.936,.963,.997),vec3(1.07,.967,.868),noise(mp*.173));
   #ifdef BROWN_WALK
    // Steep soil faces shed turf before the mapped cliff boundary.
    // Blend weathered debris on the measured slopes. Preserve the
    // actual rock and the grassy crest, including all walking grades.
    vec2 shore=min(mp-vec2(279.,144.),vec2(331.,158.59)-mp);
    float scarp=smoothstep(0.,2.24,min(shore.x,shore.y))*(1.-smoothstep(.558,.863,n.y));
    if(scarp>.001){
     vec2 scuff=vec2(mp.x*.834-mp.y*.552,.34*(mp.x*.552+mp.y*.834)+P.y);
     float furrow=noise(scuff*vec2(1.81,7.33));
     float cuts=smoothstep(.26,.862,.53*noise(scuff*1.84)+.32*macro+.27*furrow);
     vec3 earthFace=mix(.83*earth,vec3(.107,.089,.071)*(.38+.685*furrow+.69*debris),cuts);
     meadow=mix(meadow,earthFace,scarp*(.507+.44*cuts));
    }
   #endif
   c=mix(mix(meadow,path,paving),road,lane);
   #ifdef LIBRARY_APRON
    c*=1.-(.234+.087*debris)*shoulderM*(1.-lane);
   #endif
   #ifdef GREEN_PATH
    c*=1.-(.285+.106*debris)*edgeMask*(1.-lane);
   #endif
   c*=1.-.22*smoothstep(.77,.98,f.b)*(.74+.26*macro);
   c=mix(c,earth,edging.b*.295*debris);
   #ifdef OLD_GROVE
    // The unpaved opening of each trunk and the low banks collect
    // small fragments even in the gaps between the individual leaves.
    #ifdef WEST_BED
     float treeWell=length(mp-vec2(-17.586,17.58))-1.108;
    #else
    float treeWell=min(length(mp-vec2(-18.49,3.49))-.815,length(mp-vec2(-17.586,17.58))-1.108);
    #endif
    treeWell-=.23*(noise(mp*3.16)-.5)+.165*(debris-.5);
    float pit=1.-smoothstep(.012,.401,treeWell);
    float chips=smoothstep(.38,.92,.67*noise(mp*54.)+.41*debris);
    float matting=smoothstep(.28,.92,edging.r+.274*(chips-.27));
    float litter=sat(max(pit,.84*matting*chips));
    vec3 remnants=leafLitter(mp/1.53+around*.077);
    remnants=mix(earth*vec3(.78,.687,.583),remnants,clamp(.47*debris+.46*macro+.31*chips,0.,1.));
    #ifdef WEST_BED
     litter*=1.-shoulder;
     #ifdef TURF_ECOLOGY
      litter*=1.-courtField*(.15+.85*smoothstep(.04,.74,cohort.z));
     #endif
    #endif
    c=mix(c,remnants,litter*(.71+.28*debris));
    // t25 only. Weathered chips, feathered into the preexisting duff.
    vec2 bank85=mp-vec2(-39.51,-8.87);
    float edge85=length(bank85*vec2(.665,.923))+.23*(debris-.5)+.32*(macro-.54);
    float warm85=1.-smoothstep(.33,1.19,edge85);
    c=mix(c,mix(remnants,earth,.185)*vec3(1.21,.91,.74),warm85*.968);
    vec2 b85=bank85+vec2(.025,.003);
    float sole85=length(vec2(max(abs(b85.x)-.257,0.),b85.y));
    float shade85=1.-smoothstep(.107,.393,sole85+.016*chips);
    c*=1.-.56*shade85-.115*(1.-smoothstep(.21,.54,sole85));

   #endif
   #ifdef TURF_ECOLOGY
    c*=1.-edging.r*(.34+debris*.19)*(1.-.865*bareWeight);
   #else
    c*=1.-edging.r*(.34+debris*.19);
   #endif
   #ifdef WEST_BED
    vec2 attenuation=vec2(1.);
    vec3 textureSoil=vec3(.5,.5,.82);
    if(zone>.0001){
     c=mix(c,earthy,soilMix);
     vec4 sublayer=bedRelief(west);
     textureSoil=sublayer.rgb;
     #ifdef FINE_GROUND
      float presence=1.-smoothstep(7.2,13.6,dist);
      attenuation=mix(attenuation,vec2(sublayer.a,state.a),presence*zone);
     #endif
     // The packed slopes are not mipmapped. Integrate away the fine
     // structure once the screen footprint exceeds the chart pitch.
     float size=max(length(soildx),length(soildy));
     textureSoil=mix(textureSoil,vec3(.5,.5,.762),smoothstep(.0041,.016,size));
    }
   #endif
   #ifdef FIELD_WORK
   // A 2016 playing surface on the *same* metric triangles as the walk
   // grid. The origin and direction match tools/sports_frame.py exactly.
   vec2 dCourt=vec2(mp.x,-mp.y)-vec2(447.456,-458.34);
   vec2 cCourt=mat2(.78488453,-.61964205,.61964205,.78488453)*dCourt;
   vec2 sportUV=(cCourt*vec2(1.,-1.)+vec2(351.,144.))/vec2(512.,224.);
   #ifdef LOCAL_TILE
   vec4 marks=gradeTex(sports,sportUV,sportRatio,rangeFade);
   #else
   vec4 marks=texture2D(sports,sportUV);
   #endif
   if(marks.a>.875)marks.rgb=preciseStripe(cCourt,marks.rgb);
   float game=smoothstep(.047,.261,marks.r-marks.g);
   float rug=smoothstep(.012,.061,marks.g-max(marks.b,marks.r));
   float shine=smoothstep(.33,.85,min(marks.g,marks.r));
   float abrasion=noise(mp*22.2);
   float trackScale=.715+.291*macro+.18*chalk+.186*(debris-.5)+.136*(abrasion-.5);
   vec3 granular=vec3(.836)+path*.32+road*.69;
   vec3 grit=mix(granular*trackScale,meadow*vec3(4.68,3.98,6.75)*.58+vec3(.461),rug);
   float scuff=game*(.5-.5*cos(cCourt.y*.881+.049*cCourt.x))*.048;
   vec3 coating=marks.rgb*(grit-scuff)*(1.-shine*(.094+.142*noise(mp*12.3)));
   c=mix(c,max(vec3(.005),coating),marks.a);
   #elif !defined(CLAYPATH)
   if(f.a>.301)c=mix(c,f.a>.76?vec3(.29,.09,.058):vec3(.061,.12,.218),.88);
   #endif
   vec3 na=texture2D(roadNormal,along).xyz;
   vec3 nb=texture2D(roadNormal,across).xyz;
   nb.xy=transpose(skew)*(nb.xy-.5)+.5;
   vec3 walkDepth=texture2D(walkNormal,mp/2.7).xyz;
   #ifdef OLD_GROVE
    walkDepth.xy=mix(walkDepth.xy,vec2(.5)+pitch.yz*vec2(.96,-.96),newWalk);
   #endif
   vec3 lawnDetail=texture2D(relief,grassUV).xyz;
   #ifdef TURF_ECOLOGY
    vec3 slopeA=texture2D(relief,lawn1(mp)).rgb;
    vec3 slopeB=texture2D(relief,lawn2(mp)).rgb;
     // Texture rows run downward. Flip V on both sides of the inverse
     // tangent transform, which gives the forward 2D rotation here.
     vec3 slopeC=texture2D(fieldNormal,field1(mp)).rgb;
     slopeB.xy=.5+turfShift*(slopeB.xy-.5);
     slopeC.xy=.5+fieldShift*(slopeC.xy-.5);
     vec2 recipe=mosaic(mp,cohort,macro,dry);
     vec3 turfSurface=mix(mix(slopeA,slopeB,recipe.x),slopeC,recipe.y);
     float leafy=vitality*(1.-smoothstep(.123,.917,pocket));
     lawnDetail=mix(lawnDetail,turfSurface,leafy);
   #endif
   vec3 m=mix(mix(lawnDetail,walkDepth,paving),mix(na,nb,seam),lane);
   #ifdef FIELD_WORK
   m=mix(m,mix(na,nb,seam),marks.a*(.89-.77*rug));
   #endif
   vec2 lip=(4.*band*(vec2(1.)-band))*sign(inCell-.5)*slab*paving;
   #ifdef GREEN_PATH
    lip=mat2(.98617,-.16571,.16571,.98617)*lip;
    vec2 cutSlope=clamp(dpM,vec2(-1.),vec2(1.))*edgeMask*(.184+.061*wearFine)*(1.-lane);
    n=normalize(n-vec3(cutSlope.x,0.,cutSlope.y));
   #endif
   lip*=1.-smoothstep(.003,.035,max(pixelM.x,pixelM.y));
   #ifdef CLAYPATH
   lip+=tilt;
   #endif
   #ifdef WEST_BED
    vec2 terrainSlope=(m.xy-.5)*vec2(1.,-1.)*(1.02-.37*slab)+.18*lip;
    vec2 micro=1.65*(textureSoil.xy-.5);
    #ifdef TURF_ECOLOGY
     terrainSlope=mix(terrainSlope,1.28*(mineralSample.xy-.5),bareWeight);
    #endif
    vec2 slope=mix(terrainSlope,micro,soilMix);
    n=normalize(n+vec3(slope.x,0.,slope.y));
   #elif defined(GARDEN_MAP)
    vec2 terrainSlope=(m.xy-.5)*vec2(1.,-1.)*(1.02-.37*slab)+.18*lip;
    vec2 slope=mix(terrainSlope,1.28*(mineralSample.xy-.5),bareWeight);
    n=normalize(n+vec3(slope.x,0.,slope.y));
   #else
   n=normalize(n+vec3(m.x-.5,0.,.5-m.y)*(1.02-.37*slab)+.18*vec3(lip.x,0.,lip.y));
   #endif
   rough=.81;
   #ifdef LIBRARY_APRON
    rough=mix(rough,clayRough,courtClay);
   #endif
   #ifdef GREEN_PATH
    float stoneSheen=clamp(.763-.079*apronMask+.078*scored+.04*wearFine+.081*walkDepth.b-.069*pollen,.53,.91);
    rough=mix(rough,stoneSheen,paving*slab*(1.-lane));
   #endif
   #ifdef TURF_ECOLOGY
    // Return to the unresolved dry roughness as the texture shrinks.
    float sampled=clamp(.064+turfSurface.b*.932,.484,.987);
    rough=mix(rough,sampled,leafy*(1.-paving)*(1.-lane));
   #endif
   #ifdef OLD_GROVE
    if(newWalk*paving>.002){
     float sheen=clamp(.614+.14*aged-.232*soak+.115*pitch.r-.13*fracture,.365,.914);
     rough=mix(rough,sheen,paving*newWalk);
    }
   #endif
   #ifdef TURF_ECOLOGY
    rough=mix(rough,mineralSample.b,bareWeight);
   #endif
   #ifdef WEST_BED
    rough=mix(rough,textureSoil.b,soilMix);
   #endif
  #endif
  #ifdef SURFACE
   vec2 st=vec2(Q.x,Q.y-1.)/meter;
   // Bank relief has a matched 3D profile and full-period UVs. No independent shader warp.
   #ifdef WALTHAM
    // Metric intersection against the clast surface. Preserve derivatives
    // from the continuous wall, not from adjacent ray termination depths.
    vec2 smoothX=dFdx(st),smoothY=dFdy(st);
    mat3 slopeBasis=cotangentFrame(n,P,st*meter);
    vec3 vt=v*slopeBasis;
    float massFade=1.-smoothstep(9.2,20.,dist);
    float depthFade=massFade*smoothstep(.07,.39,vt.z);
    if(depthFade>0.){
     vec2 stepRay=vt.xy*(.054*depthFade/max(.23,vt.z))/meter;
     // The wall plane is 12 mm in front of the nominal bed datum.
     vec2 c0=st+stepRay*(.034/.054);
     float last=1.;
     for(int j=0;j<=19;j++){
      float layer=float(j)/19.;
      vec2 pos=c0-stepRay*layer;
      float here=1.-layer-textureGrad(heightField,pos,smoothX,smoothY).r;
      if(here<=0.){st=pos+stepRay*(clamp(-here/(last-here+.00001),0.,1.)/19.);break;}
      last=here;
     }
    }
    vec3 bed=textureGrad(heightField,st,smoothX,smoothY).rgb;
    // Only the missing sub-stone hemisphere. The static mesh already
    // casts and receives the architecture-scale Cycles sky and bounce.
    cavity*=mix(.25,1.,bed.g);
    vec3 sunWall=sun*slopeBasis;
    if(massFade>.0 && sunWall.z>0. && sunWall.z<.997){
     vec2 along=sunWall.xy/max(.012,length(sunWall.xy));
     float incline=sunWall.z/max(.012,length(sunWall.xy));
     float obstruction=0.;
     float path=.005;
     for(int j=0;j<8;j++){
      vec2 test=st+along*(path/meter);
      float stepUp=.054*(textureGrad(heightField,test,smoothX,smoothY).r-bed.r);
      obstruction=max(obstruction,smoothstep(.0014,.0056+.031*path,stepUp-path*incline));
      path=path*1.38+.003;
     }
     localSun*=1.-obstruction*massFade*smoothstep(0.,.074,sunWall.z);
    }
   #endif
   #ifdef OXIDE
   {
    // Sample in metres on three planes. A single oblique UV would stretch
    // along the sleeve, forehead and wingtips. Combine slope vectors in world space.
    vec3 wt=pow(abs(n),vec3(3.37));wt/=max(.001,wt.x+wt.y+wt.z);
    vec3 g=vec3(P.x,P.y,-P.z);
    vec2 ex=vec2(g.z,-g.y)/meter,up=vec2(g.x,-g.z)/meter,sz=vec2(g.x,-g.y)/meter;
    vec3 colx=texture2D(albedo,ex).rgb,coly=texture2D(albedo,up).rgb,colz=texture2D(albedo,sz).rgb;
    vec3 rx=texture2D(relief,ex).rgb,ry=texture2D(relief,up).rgb,rz=texture2D(relief,sz).rgb;
    vec3 baseOxide=colx*wt.x+coly*wt.y+colz*wt.z;
    float rub=fbm(vec2(g.x+.853*g.z,g.y+.172*g.z)*vec2(5.7,1.82));
    float exposed=clamp(.33*bn.y+.76*rub+.08,0.,1.);
    c*=baseOxide*mix(vec3(.784,.711,.676),vec3(1.082,1.073,1.106),exposed);
    vec3 slope=vec3(0.,rx.g-.5,.5-rx.r)*wt.x+vec3(ry.r-.5,0.,.5-ry.g)*wt.y+vec3(rz.r-.5,rz.g-.5,0.)*wt.z;
    n=normalize(n+(slope-n*dot(slope,n))*1.66);
    rough=clamp(dot(vec3(rx.b,ry.b,rz.b),wt)+.078*(rub-.512),.389,.92);
   }
   #elif defined(CLIFF)
   {
    vec3 wt=pow(abs(n),vec3(3.95));wt/=max(.0001,wt.x+wt.y+wt.z);
    vec3 g=vec3(P.x,-P.z,P.y)/meter.x;
    vec2 eUV=vec2(g.y,-g.z),uUV=vec2(g.x,-g.y),sUV=vec2(g.x,-g.z);
    vec3 ca=texture2D(albedo,eUV).rgb,cb=texture2D(albedo,uUV).rgb,cc=texture2D(albedo,sUV).rgb;
    vec3 ra=texture2D(relief,eUV).rgb,rb=texture2D(relief,uUV).rgb,rc=texture2D(relief,sUV).rgb;
    c*=ca*wt.x+cb*wt.y+cc*wt.z;
    float seams=fbm(g.xy*.76+g.z*.96);
    c*=.66+.71*seams;
    vec3 tn=vec3(0.,ra.y-.5,.5-ra.x)*wt.x+vec3(rb.x-.5,0.,.5-rb.y)*wt.y+vec3(rc.x-.5,rc.y-.5,0.)*wt.z;
    float lichen=smoothstep(.48,.81,seams*.47+noise(g.xy*12.42+g.z*7.13)*.286+.265*max(0.,bn.y));
    #ifdef LIBRARY_STONE
     c=mix(c,vec3(dot(c,vec3(.263,.631,.106))),.767)*vec3(1.26,1.35,1.473);
    #else
    c*=mix(vec3(1.),vec3(.699,.917,.46),lichen);
    #endif
    n=normalize(n+(tn-n*dot(tn,n))*1.53);
    rough=ra.b*wt.x+rb.b*wt.y+rc.b*wt.z;
   }
   #else
   #ifdef WALTHAM
    c*=textureGrad(albedo,st,smoothX,smoothY).rgb;
    vec3 t=textureGrad(relief,st,smoothX,smoothY).rgb;
    // Vary fine mineral grain on top of the larger fractured bed.
    vec2 q=st*meter;
    vec3 crystals=textureGrad(pores,q/.931,smoothX*meter/.931,smoothY*meter/.931).rgb-.5;
    float glint=.74+.26*bed.b;
    c*=1.+crystals.r*glint*.91;
    t.xy+=glint*.34*crystals.gb;
    t.z=clamp(t.z+.088*crystals.r,.36,.97);
   #else
    #ifdef COURSES
     // Metric address of a real full-size unit. Right and left hand
     // returns use one continuous surface UV across the corner.
     vec2 scale=meter/vec2(.2032,.06773);
     vec2 placeUV=st*scale;
     vec2 sx=dFdx(st),sy=dFdy(st);
     #ifdef RAKED_BEDS
      vec2 mm=st*meter;
      mat3 tangentWall=cotangentFrame(n,P,mm);
      vec3 eyeWall=v*tangentWall;
      float focus=(1.-smoothstep(.0035,.0112,max(length(sx*meter),length(sy*meter))))*
          smoothstep(.11,.46,eyeWall.z)*(1.-smoothstep(6.,12.,dist));
      if(focus>.001){
       float depth=groutDepth(mm);
       if(depth>.001){
        vec2 ray=eyeWall.xy*(focus*.00435/max(.26,eyeWall.z));
        float prev=depth;
        for(int i=1;i<=6;i++){
         float t=float(i)/6.;
         float d=groutDepth(mm-t*ray)-t;
         if(d<=.000001){
          mm-=(t-clamp(-d/max(.00001,prev-d),0.,1.)/6.)*ray;
          break;
         }
         prev=d;
        }
        depth=groutDepth(mm);
        cavity*=1.-.315*depth*focus;
        // The top edge of a brick casts sub-centimetre shadows in a
        // sunlit bed. Leave the building shadow map in charge elsewhere.
        vec3 sunWall=sun*tangentWall;
        if(sunWall.z>.001){
         vec2 step0=sunWall.xy*(.00435*depth/max(.105,sunWall.z));
         float gap=depth*.57-groutDepth(mm+.43*step0);
         gap=max(gap,depth*.24-groutDepth(mm+.76*step0));
         bedLight-=.837*focus*smoothstep(.015,.223,gap);
        }
        placeUV=mm/vec2(.2032,.06773);
       }
      }
     #endif
     placeUV.x+=.5*mod(floor(placeUV.y),2.);
     ivec2 key=ivec2(mod(floor(placeUV),vec2(1024.,512.)));
     vec2 addr=floor(texelFetch(courseMap,key,0).rg*255.+.5)*vec2(.5,1.);
     // Supply the analytic local footprint. Derivatives of discontinuous
     // random UVs would force the coarsest mip on every mortar joint.
     vec2 inBrick=(addr+fract(placeUV))/scale;
     vec3 tile=textureGrad(albedo,inBrick,sx,sy).rgb;
     vec3 t=textureGrad(relief,inBrick,sx,sy).rgb;
     c*=tile;
    #else
     c*=texture2D(albedo,st).rgb;
     vec3 t=texture2D(relief,st).rgb;
    #endif
   #endif
   #ifdef SHORE
    // Close grain does not scale with the 121 m long low-frequency relief.
    // Both faces continue across the curved crest, including tangent slope.
    float run=meter.x-2.*shoreGutter;
    float chart=floor(st.y*2.);
    vec2 mm=vec2(Q.x-shoreGutter+chart*run,Q.y-1.-chart*meter.y*.5);
    float scale=(2.*run)/83.;
    vec2 chipUV=mm/scale;
    mat2 twirl=mat2(.767952,.640508,-.640508,.767952);
    // Repeat an integer number of pitches at the closing station.
    mat2 secondary=mat2(73.,61.,-61.,73.)/(2.*run);
    vec3 poresA=texture2D(pores,chipUV).rgb-.5;
    vec3 poresB=texture2D(pores,secondary*mm).rgb-.5;
    float grain=poresA.r+.543*poresB.r;
    c*=1.+grain*.58;
    t.xy+=.29*poresA.gb+.128*transpose(twirl)*poresB.gb;
    t.z=clamp(t.z+.15*grain,.32,.98);
    // At the shoulder the lip extends farther than the mortar. Evaluate
    // the higher-frequency weathering in metres on the actual rock.
    vec3 gritPos=vec3(P.x,-P.z,-P.y);
    vec3 weight=pow(abs(bn),vec3(3.24));
    weight/=max(.0001,dot(weight,vec3(1.)));
    vec3 gx=texture2D(pores,gritPos.yz/2.357,.24).rgb-.5;
    vec3 gy=texture2D(pores,gritPos.xy/2.747,.24).rgb-.5;
    vec3 gz=texture2D(pores,gritPos.xz/2.432,.24).rgb-.5;
    float facet=dot(weight,vec3(gx.r,gy.r,gz.r));
    vec3 crystalline=vec3(weight.y*gy.g+weight.z*gz.g,weight.x*gx.b+weight.z*gz.b,-weight.x*gx.g+weight.y*gy.b);
    c*=1.+facet*.929;
    t.z=clamp(t.z+.14*facet,.32,.98);
   #endif
   vec2 xy=(t.xy*2.-1.)*vec2(strength,-strength);
   n=normalize(cotangentFrame(n,P,vec2(Q.x,Q.y-1.))*vec3(xy,sqrt(max(.03,1.-dot(xy,xy)))));
   #ifdef SHORE
    n=normalize(n+.49*(crystalline-bn*dot(bn,crystalline)));
   #endif
   rough=clamp(t.z,.29,.97);
   #endif
   c*=.92+.145*noise(P.xy*.47+P.z*.21);
   #ifdef WALTHAM
    vec2 ws=vec2(dot(P.xz,vec2(.821,.761)),P.y);
    float stain=fbm(ws*vec2(.89,.14)+37.)+.23*noise(ws*vec2(5.,.22));
    float flux=smoothstep(.22,.98,stain);
    c*=mix(vec3(.517,.501,.473),vec3(.903,.879,.844),flux);
    float wetRock=fbm(vec2(dot(P.xz,vec2(-.637,.923)),P.y)*vec2(.631,.264)+vec2(113.,-28.));
    float russet=smoothstep(.535,.844,wetRock);
    c=mix(c,vec3(dot(c,vec3(.264,.595,.141))),.116+russet*.124);
    c*=mix(vec3(.985,1.,1.),vec3(.846,.771,.702),russet);
    c*=1.-.19*pow(noise(ws*vec2(5.6,.28)),3.);
    rough=min(.954,rough+.032);
   #endif
   #ifdef BRONZE
    float aged=smoothstep(.012,.058,c.g-c.r);
    c=mix(c,vec3(.075,.046,.033),aged*.787)*vec3(.967,.875,.812);
    rough=min(.88,rough+.094);
   #endif
   #ifdef NETTING
    // Charcoal protective netting visible on the two large towers.
    // Separate tie wires are geometry. Fine weave is integrated over
    // the footprint of the pixel to suppress crawling horizontal lines.
    vec2 weave=Q*vec2(32.5,41.);
    vec2 fade=1.-smoothstep(vec2(.09),vec2(.75),fwidth(weave));
    vec2 threads=.5+.5*cos(6.2831853*weave);
    float dark=.07*dot(fade,threads);
    float stain=noise(Q*vec2(5.8,1.2)+P.xz*.54);
    c*=vec3(.625,.65,.72)*(.887+.261*stain-dark);
    rough=.908;
   #endif
   #ifdef BANK
    // The two ponds have independent level datums in the common ENU frame.
    #ifdef SHORE
    // Narrow meniscus, damp band and receding lime. Do not use a uniform
    // dark stripe or a wet cap all the way around the wall.
    float ripple=noise(P.xz*63.58);
    float wade=P.y-2.065-.089*(noise(P.xz*3.7)-.5)-.039*(noise(P.xz*19.1)-.5)-.01*ripple;
    float tide=1.-smoothstep(.013,.241,wade);
    float submerged=1.-smoothstep(-.023,.028,P.y-2.065);
    float biofilm=smoothstep(.13,.93,noise(P.xz*4.7)+.28*noise(P.xy*18.+P.z));
    vec3 wetColour=mix(vec3(.505,.486,.471),vec3(.368,.426,.283),biofilm);
    c*=mix(vec3(1.),wetColour,tide);
    c*=mix(vec3(1.),vec3(.51,.65,.66),submerged);
    float residue=exp(-abs(wade-.081)*72.)*(1.-biofilm)*ripple;
    c+=residue*vec3(.051,.042,.031);
    rough*=1.-.336*tide;
    // Only the walking side is seated in soil. This height comes from
    // the registered bank terrain; the water side keeps the tide above.
    float outward=smoothstep(.244,.371,shoreTop-mm.y);
    if(outward>0.&&dist<57.){
     vec2 sampleXY=(P.xz+bn.xz*.021)*vec2(1.,-1.);
     float lift=P.y-atToe(sampleXY);
     float splash=.52*noise(P.xz*7.9+vec2(P.y))+.28*noise(P.xz*26.8)+.20*noise(P.xy*78.+P.z);
     float dirt=1.-smoothstep(.008,.124,lift-(splash-.36)*.123);
     float wear=1.-smoothstep(.0,.019,lift+.008*facet);
     float deep=outward*(1.-smoothstep(42.,57.,dist));
     float wetZone=deep*max(wear,dirt*(.73+.21*splash));
     c*=mix(vec3(1.),vec3(.545,.522,.433),wetZone);
     c*=1.-.31*deep*wear;
     rough=clamp(rough-.087*wetZone,.27,.98);
    }
    #else
    bool kane=P.z>126.&&P.z<177.&&P.x>-87.&&P.x< -36.;
    bool chapel=P.z> -22.4&&P.z<23.8&&P.x> -20.2&&P.x<17.8;
    float level=kane?-5.44:2.065;
    float shore=(kane||chapel)?smoothstep(level+.006,level+.575,P.y+.096*noise(P.xz*6.3)+.043*noise(P.xz*33.)):1.;
    c*=mix(vec3(.49,.59,.52),vec3(1.),shore);
    rough*=.66+.34*shore;
    #endif
   #endif
   ${facing}
   #ifdef MASONRY
    vec2 onWall=vec2(dot(P.xz,vec2(.824,.715)),P.y);
    float wash=fbm(onWall*vec2(2.92,.47))+.31*noise(onWall*13.);
    c*=.82+.269*wash;
    float stripe=pow(noise(onWall*vec2(6.3,.15)),5.);
    c*=1.-.076*stripe;
    #ifndef BANK
     if(dist<78.&&abs(bn.y)<.76){
      // Sample on this side of the wall. No band at a common elevation
      // across the slope, and no stain applied to freestanding coping.
      vec2 q=(P.xz+bn.xz*.069)*vec2(1.,-1.);
      float baseY=atToe(q);
      float rise=P.y-baseY;
      vec2 side=vec2(dot(P.xz,vec2(-bn.z,bn.x)),P.y);
      float trace=fbm(side*vec2(3.11,1.31)+vec2(.41*P.y,19.1));
      float fragment=noise(side*vec2(36.,41.));
      float tide=trace*.172+fragment*.042+.068*stripe;
      float soil=1.-smoothstep(.009,.239,rise-tide+.062);
      float splash=(1.-smoothstep(.021,.48,rise))*
         smoothstep(.47,.93,.66*noise(side*10.)+.57*fragment);
      float extent=(1.-smoothstep(51.,78.,dist))*smoothstep(-.35,-.065,rise);
      float wet=extent*sat(.64*soil+.50*splash);
      #ifdef FORECOURT_CAST
       // Allow the base of a bench in a sheltered loggia to dry out.
       float shelterCast=smoothstep(.317,.741,noise(P.xz*1.83)+.23*noise(P.xz*.244));
       wet*=.243+.738*shelterCast;
      #endif
      vec3 film=mix(vec3(.66,.517,.393),vec3(.428,.527,.355),smoothstep(.32,.82,trace));
      c*=mix(vec3(1.),film,wet);
      float salt=(1.-smoothstep(.006,.039,abs(rise-tide-.052)))*fragment*trace;
      c+=vec3(.051,.042,.031)*salt*extent;
      rough=mix(rough,.64,wet);
     }
    #endif
   #endif
  #endif
  #ifdef CANOPY
   float h=sat(dot(n,v));
   c*=.95;
  #endif
  #ifdef OUTCROP
   // Two measured rock cuts. The stored signal contains base colour
   // and mineral cover only. A continuous soil shoulder spans the old
   // per-triangle boundary and is evaluated by both material groups.
   {
    vec2 site=vec2(P.x,-P.z);
    #ifdef FELLOWS_CUT
     vec2 address=(site-vec2(24.,-238.))/34.;
     vec2 texel=address;
    #else
     bool east=site.x>387.;
     vec2 scale=east?vec2(1./23.,1./25.):vec2(1./37.,1./31.);
     vec2 address=(site-(east?vec2(409.,-190.):vec2(317.,-193.)))*scale;
     vec2 texel=vec2(address.x,.5*address.y+(east?.5:0.));
    #endif
    vec2 sDx=dFdx(texel),sDy=dFdy(texel);
    if(min(min(address.x,1.-address.x),min(address.y,1.-address.y))>0.){
     vec4 outcrop=textureGrad(loamLayers,vec3(texel,float(OUTCROP)),sDx,sDy);
     if(outcrop.a>.008){
      float spread=max(length(sDx),length(sDy));
      float crisp=1.-smoothstep(.0024,.018,spread);
      float grit=noise(site*18.73+P.y*.897)-.5;
      float amount=smoothstep(.104,.938,outcrop.a+crisp*grit*.232);
      vec3 deposit=outcrop.rgb;
      // Preserve high frequency grain on exposed bedrock. In thin
      // ground cover let real grit and soil break up the contact edge.
      #ifdef CLIFF
       vec3 fragment=clamp(c/vec3(.136,.119,.103),vec3(.32),vec3(2.49));
       vec3 stratum=deposit*(.486+.514*fragment);
       c=mix(c,stratum,.887*amount);
       rough=mix(rough,clamp(.839+.074*grit,.63,.97),.32*amount);
      #else
       float chip=clamp(dot(c,vec3(1.8,5.1,1.1)),.41,1.73);
       vec3 scree=deposit*(.734+.35*chip+.25*grit*crisp);
       c=mix(c,scree,amount*.94);
       rough=mix(rough,.796+.13*grit*crisp,.686*amount);
      #endif
     }
    }
   }
  #endif
  /*:dec.onStone*/
  float nv=sat(dot(n,v));
  float nd=dot(n,sun);
  float lit=vis(P,bn);
  #ifdef RAKED_BEDS
   lit*=bedLight;
  #endif
  #ifdef WALTHAM
   lit*=localSun;
  #endif
  #ifdef LIT_WINDOWS
   if(lit>.0001&&nd>0.) lit*=daylightThrough(P);
  #endif
  vec3 amb=mix(vec3(.205,.184,.143),vec3(.319,.417,.593),bn.y*.48+.52);
  if(useBake>.1 && viewMode!=3){
   vec3 enc=texture2D(lightmap,L).rgb;
   amb=(exp(enc*4.17438727)-1.)*.125*giScale;
   #ifdef LOCAL_TILE
    #ifdef ROOT_LIGHT
     vec3 farLight=(exp(landCoarse(L)*4.17438727)-1.)*.125*giScale;
    #else
     vec3 farLight=(exp(texture2D(farGI,L).rgb*4.17438727)-1.)*.125*giScale;
    #endif
    amb=mix(amb,farLight,smoothstep(142.,190.,distance(walkingEye.xz,P.xz)));
   #endif
   #ifdef ROOT_LIGHT
    if(dist<54.){
     vec4 v0=rootLight(P.xz);
     amb=mix(amb,v0.rgb*giScale,v0.a*(1.-smoothstep(26.,54.,dist)));
    }
   #endif
  }
  #ifdef PROBED
  if(viewMode!=3&&enableProbes>.5)amb=volGI;
  #ifdef DEEP
   amb*=.46;
  #endif
  #endif
  #ifdef FINE_GROUND
   lit*=attenuation.x;amb*=attenuation.y;
  #endif
  float s=sat(nd);
  vec3 diffuse=c*amb*cavity;
  vec3 direct=c*vec3(2.95,2.28,1.53)*s*lit;
  #ifdef CANOPY
   direct+=c*vec3(1.15,.75,.28)*pow(max(0.,dot(-v,sun)),2.5)*lit;
  #endif
  #ifdef KALE
   direct+=lit*c*vec3(1.41,1.28,.596)*max(0.,-nd);
   diffuse+=c*vec3(.061,.093,.057);
  #endif
  vec3 H=normalize(sun+v);
  float nh=sat(dot(n,H)),a2=rough*rough*rough*rough;
  float spec=a2/max(.0001,pow(1.+(a2-1.)*nh*nh,2.));
  float g=.5/(mix(nv,1.,rough*.54)+mix(s,1.,rough*.54)+.0001);
  vec3 refl=vec3(2.95,2.28,1.53)*s*lit*.029*spec*g;
  /*:end*/
  #if defined(GLASS)||defined(PANE)
   vec3 rd=reflect(-v,n);
   #ifdef PRESSED
    vec2 jig=vec2(noise(P.xy*12.44+P.z*7.),noise(P.yz*8.119+P.x*12.33))-.5;
    rd=normalize(rd+vec3(jig.y,.47*jig.x,jig.x)*.36);
   #endif
   rd+=vec3(.0012*sin(P.y*1.7+P.x),.002*noise(P.xz*3.),0.);
   #ifdef PANE
   #ifdef IGU
    vec2 wave=paneWave(P,bn);
    rd=normalize(rd+vec3(-bn.z*wave.x*2.,wave.y*1.2,bn.x*wave.x*2.));
    // A local cubemap is coarser than projected glass. Prefilter only
    // its fallback, never the live planar return.
    float mip=.369+.279*smoothstep(39.,65.,dist);
    vec3 env=textureLod(vicinity,rd,mip).rgb;
    if(localFade<1.)env=mix(textureLod(earlierVicinity,rd,mip).rgb,env,localFade);
   #else
    vec3 env=textureCube(vicinity,rd,.6).rgb;
    if(localFade<1.)env=mix(textureCube(earlierVicinity,rd,.6).rgb,env,localFade);
   #endif
   /*:dec.localGlass*/
   vec3 baseLight=mix(vec3(.046,.057,.047),skyLight(rd),smoothstep(.014,.27,rd.y));
   env=mix(baseLight,env,.73);
   /*:end*/
   #else
   bool back=distance(P,rearProbe)<distance(P,frontProbe);
   vec3 env=back?textureCube(secondFace,rd).rgb:textureCube(reflections,rd).rgb;
   #endif
   if(liveGlass>.005 && abs(dot(pane,vec4(P,1.)))<.039 && dot(n,pane.xyz)>.991){
    vec4 coords=glassMatrix*vec4(P,1.);
    vec2 z=coords.xy/coords.w;
    float distortion=.0008*noise(P.xy*2.8+P.z);
    vec2 sampleAt=z+vec2(distortion-.0004,.0007*sin(P.y*1.03));
    #ifdef IGU
     sampleAt+=wave;
    #endif
    vec2 margin=min(sampleAt-reflectOffset,reflectOffset+reflectExtent-sampleAt);
    float useMirror=coords.w>.01?smoothstep(.0018,.006,min(margin.x,margin.y)):0.;
    env=mix(env,texture2D(glint,sampleAt).rgb,liveGlass*useMirror);
   }
   #if defined(GLASS)||defined(IGU)
    if(returnAmount>.005 && abs(dot(returnPlane,vec4(P,1.)))<.039 && dot(n,returnPlane.xyz)>.991){
     vec4 coords=returnMatrix*vec4(P,1.);
     vec2 z=coords.xy/coords.w;
     float distortion=.0008*noise(P.xy*2.8+P.z);
     vec2 sampleAt=z+vec2(distortion-.0004,.0007*sin(P.y*1.03));
     #ifdef IGU
      sampleAt+=wave;
     #endif
     vec2 margin=min(sampleAt-returnOffset,returnOffset+returnExtent-sampleAt);
     float useMirror=coords.w>.01?smoothstep(.0018,.006,min(margin.x,margin.y)):0.;
     env=mix(env,texture2D(returnImage,sampleAt).rgb,returnAmount*useMirror);
    }
   #endif
   #if (defined(GLASS)&&!defined(PLY_OLD))||defined(IGU)
    #ifdef IGU
     vec2 flux=pairFlux(nv);
    #else
     vec2 flux=windowFlux(nv);
    #endif
    float soil=clamp(.52*noise(P.xy*.87+P.z*.76)+.34*noise(P.xy*7.31+P.z*6.1)+.14*noise(P.xy*31.+P.z*18.),0.,1.);
    // Non-premultiplied HDR blending. A is 1-T so the incoming radiance
    // is R times the reflection, not an arbitrary percentage of it.
    float haze=(soil-.5)*.048*(1.-flux.x);
    float alphaSheet=clamp(1.-flux.y+haze,.008,1.);
    diffuse=(env*flux.x+vec3(.00135,.00147,.00157)*soil)/alphaSheet;
    refl*=.026/alphaSheet;
   #else
    /*:dec.singleGlass*/
    diffuse=env*vec3(.71,.81,.87)+vec3(.008,.011,.014);
    /*:end*/
    refl*=.22;
   #endif
   #ifdef SMOKED
    diffuse=env*vec3(.192,.217,.232)+vec3(.004,.007,.007);
    #ifdef KEEP_VEHICLES
     // Tinted laminated glass. Maintain the bright grazing return and
     // absorb more light along long paths through the interior.
     float coatF=.072+.725*pow(1.-nv,4.);
     float carT=exp(-.704/sqrt(max(.55,.57+.43*nv*nv)));
     float opacity=1.-(1.-coatF)*carT;
     diffuse=(env*vec3(.926,.961,.972)*coatF+vec3(.002,.0025,.0026))/max(.01,opacity);
     refl*=.46/opacity;
    #endif
   #endif
   direct=vec3(0.);
  #endif
  #ifdef BOG
   vec3 reflection=reflect(-v,n);
   vec3 sceneTint=textureCube(vicinity,reflection,1.15).rgb;
   if(localFade<1.)sceneTint=mix(textureCube(earlierVicinity,reflection,1.15).rgb,sceneTint,localFade);
   float grazing=.045+.833*pow(1.-nv,4.78);
   diffuse=diffuse*.567+sceneTint*grazing;
   direct*=.43*(1.-grazing);
  #endif
  #ifdef STORM
   // A closed sash with a shaded backing, not a hole in the lighting
   // shell. Include its reflection even in the front door's mirror.
   vec3 rd=reflect(-v,n);
   vec2 warp=vec2(noise(P.xy*1.71+P.z*.637),noise(P.yz*1.027+P.x*.72))-.5;
   rd=normalize(rd+vec3(0.,warp.x,warp.y)*.013);
   vec3 env=textureCube(vicinity,rd,.93).rgb;
   if(localFade<1.)env=mix(textureCube(earlierVicinity,rd,.93).rgb,env,localFade);
   float coat=.086+.618*pow(1.-nv,4.36);
   // Q.y is sash height in units of the opening, shifted up or down
   // by each opaque blind. Diffuse light is the local Cycles chart.
   float h=max(fwidth(Q.y),.009);
   float blind=smoothstep(.493-h*.46,.493+h*.46,Q.y);
   float edge=smoothstep(.01,.22,min(Q.x,1.-Q.x));
   vec3 under=mix(c*.293,mix(vec3(.185,.155,.112),c,.53),blind);
   diffuse=amb*under*(.446+.514*edge);
   direct*=mix(.047,.219,blind);
   refl=refl*.24+coat*mix(vec3(.81,.88,.95),vec3(1.),coat)*min(env,vec3(3.1));
  #endif
  #ifdef OPAL_DOME
   // Opaque diffusion approximation for aged opal sheet seen from
   // outdoors. The continuous curved surface receives baked irradiance.
   // Only its top coat sees the local reflection, increasingly at grazing.
   vec3 hDome=reflect(-v,n);
   float alphaDome=1.17+4.19*rough;
   vec3 bounced=textureLod(vicinity,hDome,alphaDome).rgb;
   if(localFade<1.)bounced=mix(textureLod(earlierVicinity,hDome,alphaDome).rgb,bounced,localFade);
   float skin=.03872+.934*pow(1.-nv,5.)*(1.-rough*.62);
   float occlusion=clamp(.29+dot(amb,vec3(.423,1.246,.181)),.2,1.);
   diffuse*=1.-skin;
   direct*=1.-skin;
   refl=refl*1.21+min(vec3(3.6),bounced)*skin*occlusion;
  #endif
  ${aluminium}
  #if defined(ESCUTCHEON)||defined(SATIN)
   // A rough local reflection. Integrate the lacquer over the same
   // solid angle at all distances. A dark recess occludes the wider sky.
   vec3 rc=reflect(-v,n);
   float cone=1.59+5.24*rough;
   vec3 room=textureLod(vicinity,rc,cone).rgb;
   if(localFade<1.)room=mix(textureLod(earlierVicinity,rc,cone).rgb,room,localFade);
   vec3 masked=min(room,vec3(2.16))*clamp(amb*2.17+.084,.052,1.);
   float edge=pow(1.-nv,4.73);
   #ifdef ESCUTCHEON
    float rub=1.-smoothstep(.31,.606,rough);
    #ifdef KICK
     vec3 f=mix(vec3(.043,.040,.036),vec3(.133,.112,.083),rub);
    #else
     vec3 f=mix(vec3(.061,.051,.047),vec3(.48,.354,.187),.255+.745*rub);
    #endif
    vec3 rim=f+(1.-f)*edge*(1.-rough*.51);
    refl=refl*min(vec3(12.),rim/.033)*.741+masked*rim*.831;
    direct*=.719-rub*.32;
    diffuse*=.797-rub*.27;
   #else
    float clear=.036+(.873-.783*rough)*edge;
    refl+=masked*clear*.689;
    direct*=1.-clear*.897;
    diffuse*=1.-clear*.794;
   #endif
  #endif
  #ifdef ENAMEL
   vec3 rc=reflect(-v,n);
   float coat=.043+.282*pow(1.-nv,4.23);
   /*:dec.enamel*/
   vec3 sheen=mix(vec3(.19,.194,.184),vec3(.51,.624,.746),smoothstep(-.17,.471,rc.y));
   /*:end*/
   vec3 roadView=textureCube(vicinity,rc,1.72).rgb;
   if(localFade<1.)roadView=mix(textureCube(earlierVicinity,rc,1.72).rgb,roadView,localFade);
   sheen=mix(sheen,min(vec3(2.),roadView),.806);
   #ifdef KEEP_VEHICLES
    // Reflection and sky remain visible in the cast shadow of the hill.
    // The IBL estimate already contains the obstruction at the visitor.
    float grazing=.042+.72*pow(1.-nv,4.64);
    refl+=sheen*grazing*clamp(amb*1.06+.57,.59,1.);
    diffuse*=1.-grazing;
    direct*=1.-grazing;
   #else
    refl+=sheen*coat*clamp(amb*2.+.14,.18,1.);
   #endif
  #endif
  #ifdef OXIDE
   vec3 r=reflect(-v,n);
   float rubbed=1.-smoothstep(.33,.667,rough);
   vec3 f0=mix(vec3(.039,.042,.041),vec3(.203,.157,.091),.53*rubbed*rubbed);
   vec3 fres=f0+(1.-f0)*pow(1.-nv,4.99);
   vec3 hemi=mix(vec3(.059,.054,.043),vec3(.427,.53,.66),smoothstep(-.24,.72,r.y));
   refl*=min(fres/.041,vec3(5.))*.861;
   diffuse=diffuse*(1.-rubbed*.206)+fres*hemi*amb*.481;
   direct*=1.-rubbed*.189;
  #endif
  #if defined(BRONZE) || (defined(FOUNDRY) && !defined(BLACK_GRANITE) && !defined(PAINT_BLITT))
   vec3 r=reflect(-v,n);
   float burnish=mix(.16,.66,1.-smoothstep(.257,.66,rough));
   vec3 f0=mix(vec3(.047),vec3(.464,.301,.158),burnish);
   vec3 rim=f0+(1.-f0)*pow(1.-nv,4.51);
   vec3 hemi=mix(vec3(.079,.058,.034),vec3(.462,.535,.656),smoothstep(-.29,.79,r.y));
   refl*=min(rim/.029,vec3(14.))*.607;
   diffuse=diffuse*(1.-burnish*.42)+rim*hemi*amb*.612;
   direct*=1.-burnish*.39;
  #endif
  #ifdef FOUNDRY
   {
    vec3 ray=reflect(-v,n);
    float glossMetal=1.-smoothstep(.238,.734,rough);
    float mip=1.23+5.41*rough;
    vec3 castEnv=textureLod(vicinity,ray,mip).rgb;
    if(localFade<1.)castEnv=mix(textureLod(earlierVicinity,ray,mip).rgb,castEnv,localFade);
    float spec=(.027+.183*glossMetal+.194*pow(1.-nv,4.18))*cavity;
    refl+=min(castEnv,amb*3.92+.037)*spec*vec3(.977,.976,.914);
    diffuse*=.918+.094*glossMetal;
    #ifdef PAINT_BLITT
     refl*=.253;diffuse*=.984;
    #endif
    #ifdef BLACK_GRANITE
     float fresnelRock=.016+.314*pow(1.-nv,4.9);
     vec3 skyRock=castEnv*.542+dot(castEnv,vec3(.253,.626,.121))*.458;
     refl=.107*refl+min(skyRock,amb*2.41+.049)*cavity*fresnelRock;
     direct*=.978;
    #endif
    #ifdef QUARRY_STONE
     refl*=.235;
    #endif
    #ifdef BOWED_BRONZE
     refl*=Q.x>1.5?.139:.276;
    #endif
    #ifdef LAMENT_CAST
     refl*=.417;direct*=.942;
    #endif
    #ifdef BOSTON_ROCK
     refl *=vec3(.416,.278,.165);
     diffuse*=vec3(.913,.79,.592);
     direct*=vec3(.844,.753,.654);
    #endif
   }
  #endif
  #ifdef FOLDED84
   {
    float clean=(1.-smoothstep(.506,.813,rough))*alloy;
    vec3 rc=reflect(-v,n);
    float cone=.872+rough*5.232;
    vec3 room=textureLod(vicinity,rc,cone).rgb;
    if(localFade<1.)room=mix(textureLod(earlierVicinity,rc,cone).rgb,room,localFade);
    #ifdef KATZEN_RIBBON
     // Let the honed inner side gather a wider cone, with distinct mill-pass highlights.
     if(sheetKey!=2. && sheetKey!=6.){
      float passes=smoothstep(.18,.46,rough);
      float shine=clamp(.69+3.5*(.39-rough),.43,1.35);
      room=mix(room,clamp(amb*1.9,vec3(.0),vec3(.817)),passes*.446)*shine;
     }
    #endif
    vec3 clipped=min(room,amb*4.32+vec3(.022));
    float grazing=pow(1.-nv,4.52);
    vec3 finish=mix(vec3(.041),mix(vec3(.527,.519,.495),vec3(.751),grazing),clean);
    refl=refl*min(vec3(9.5),finish/.042)+clipped*(finish+grazing*(.273-.173*clean))*cavity;
    direct*=1.-.692*clean;
    diffuse*=1.-.564*clean;
   }
  #endif
  #ifdef STELE84
   {
    vec3 ray=reflect(-v,n);
    vec3 mirrored=textureLod(vicinity,ray,1.716).rgb;
    if(localFade<1.)mirrored=mix(textureLod(earlierVicinity,ray,1.716).rgb,mirrored,localFade);
    refl+=min(amb*3.2+.018,mirrored)*(.027+.113*pow(1.-nv,4.73))*(1.-smoothstep(.34,.577,rough));
   }
  #endif
  #ifdef DUALITY
   if(clean84>.001){
    vec3 rc=reflect(-v,n);
    vec3 sky84=textureLod(vicinity,rc,3.92).rgb;
    if(localFade<1.)sky84=mix(textureLod(earlierVicinity,rc,3.92).rgb,sky84,localFade);
    refl+=cavity*clean84*min(sky84,amb*3.15+.014)*(.287+.34*pow(1.-nv,4.16));
   }
  #endif
  #ifdef ARMILLARY
   if(robe84<.5||abs(robe84-2.)<.5){
    bool gold84=robe84>1.;
    vec3 ray84=reflect(-v,n);
    float gloss84=1.32+rough*5.31;
    vec3 lit84=textureLod(vicinity,ray84,gloss84).rgb;
    if(localFade<1.)lit84=mix(textureLod(earlierVicinity,ray84,gloss84).rgb,lit84,localFade);
    float edge84=pow(1.-nv,4.);
    vec3 tint84=gold84?vec3(1.,.632,.158):vec3(.92,.958,1.);
    if(gold84){diffuse*=.818;refl*=tint84;}
    refl+=tint84*min(lit84,amb*3.32+.018)*(gold84?.364+.237*edge84:.026+.156*edge84);
   }
  #endif
   #ifdef SCHOOL_FLAGS
    // Two-sided woven cloth, with a little transmitted sunlight.
    diffuse+=c*amb*(.515+.50*max(0.,dot(-n,sun)));
    refl*=.53;
   #endif
   #ifdef ANNUALS85
    float bud85=smoothstep(.103,.48,c.r);
    diffuse+=c*amb*(.261+.23*bud85);
    refl*=.61;
   #endif
   vec3 col=diffuse+direct+refl;
  /*:dec.emit*/
   #define FALL_VISIT84

  #ifdef FIXTURE
   // Only the luminous surface. Its contribution to other surfaces is
   // included in the sky + non-solar direct pass and diffuse bounces.
   col+=base*tint*float(FIXTURE);
  #endif
  /*:end*/
  #ifdef FORUM84
   // Shared clock, one phase per suspended linear diffuser. The luma travels
   // independently of the colour. Paired, slow waves rather than flashing.
   if(Q.x>.91){
    float phi=tint.x*6.2831853;
    float localTime=.57*clockTime-4.8*tint.y;
    float wave=sin(localTime+.7*sin(.23*clockTime+phi));
    float depth=sin(.36*clockTime+phi)+.53*cos(.81*clockTime+2.16*tint.y);
    vec3 hue=mix(vec3(.102,.367,1.),vec3(.535,.202,1.),smoothstep(-.41,1.,wave));
    hue=mix(hue,vec3(.05,.952,.81),smoothstep(-.29,1.09,depth));
    hue=mix(hue,vec3(.995,.253,.373),smoothstep(.64,.95,sin(.153*clockTime+.18*phi+wave*.41))*.81);
    float drive=(.577+.423*smoothstep(-.783,.91,wave+.58*depth))*(.86+.14*nv);
    #ifdef FALL_VISIT84
     col=mix(col,vec3(.534,.599,.635),.44)+mix(vec3(.95),hue,.31)*drive*.976;
    #else
     col+=mix(hue,vec3(1.),.074)*drive*2.64;
    #endif
   }else{
    float timber=step(.35,Q.x)*(1.-step(.52,Q.x));
    float line=noise(vec2((P.x-P.z*.5)*18.2,P.y*2.3));
    vec3 tone=c*mix(1.,.843+.264*line,timber);
    col*=mix(1.,.85+.256*line,timber);
    #ifdef FALL_VISIT84
     if(Q.x>.59)col+=vec3(.375,.27,.14);
     col+=tone*.039;
    #else
     // Only the recessed interior receives this wash. No lights on the exterior.
     vec2 uvf=vec2(P.x-198.84375,-P.z-121.9476);
     vec2 sr=vec2(dot(uvf,vec2(.397943,-.91741)),dot(uvf,vec2(.91741,.397943)));
     float lift=smoothstep(.2,6.91,sr.y);
     float up=smoothstep(22.45,23.97,P.y);
     float panel=step(.15,Q.x)*(1.-step(.25,Q.x));
     float low=1.-smoothstep(24.4,26.22,P.y);
     float cone=.317+.79*pow(max(0.,sin(dot(sr,vec2(2.253,.694)))),4.);
     float pool=(.091+.45*cone)*(.46+.54*lift)*low;
     vec3 warm=vec3(1.,.563,.261);
     float wrap=smoothstep(30.1,33.27,P.y);
     float change=.42+.36*sin(.57*clockTime-.41*sr.x);
     vec3 blue=mix(vec3(.18,.49,1.),vec3(.61,.28,1.),change);
     float skywell=smoothstep(0.,2.1,sr.y)*(1.-smoothstep(5.72,10.1,sr.y));
     vec3 bounce=mix(vec3(.01,.004,.002),vec3(.009,.012,.043)+blue*skywell*.104,up);
     vec3 litRoom=warm*(.026+lift*(.081+.038*line)+pool*1.17)+bounce*(1.+wrap);
     col+=tone*litRoom*(.67+.33*abs(bn.y));
     col+=panel*warm*(.018+smoothstep(-.52,.83,sin(sr.x*2.+sr.y*.5+floor(P.y/3.46)))*.203);
     if(Q.x>.59)col+=warm*.94;
    #endif
   }
  #endif
  if(viewMode==1)col=diffuse;
  if(viewMode==2)col=direct;
  if(viewMode==4)col=amb;
  if(viewMode==5)col=vec3(lit);
  if(viewMode==0||viewMode==3)col=aerial(col,-v,dist);
  ${output}
  #ifdef NETTING
   // Preserve the shadow of the merlons through the dark screen.
   gl_FragColor.a=clamp(.759+.106*stain+dark+.092*pow(1.-nv,3.),.75,.963);
  #endif
  #ifdef WIRE_GRID
   // A periodic set of strips integrated over the pixel footprint.
   // For very small projected cells this tends to area coverage instead
   // of full opacity or an unstable sequence of isolated bright wires.
   vec2 span=max(fwidth(Q),vec2(.0001));
   vec2 f0=Q+.0225-.5*span, f1=f0+span;
   vec2 area=(floor(f1)-floor(f0))*.045+
      min(fract(f1),vec2(.045))-min(fract(f0),vec2(.045));
   vec2 coverage=clamp(area/span,vec2(0.),vec2(1.));
   gl_FragColor.a=1.-(1.-coverage.x)*(1.-coverage.y);
  #endif
  #if defined(GLASS)||defined(PANE)
   float grime=.035*noise(P.xy*.8+P.z*.52)+.016*noise(P.xy*5.+P.z*3.6);
   #if defined(GLASS)&&!defined(PLY_OLD)
    gl_FragColor.a=alphaSheet;
   #else
    gl_FragColor.a=.104+grime+.71*pow(1.-nv,3.7);
   #endif
   #ifdef IGU
    gl_FragColor.a=alphaSheet;
   #elif defined(PANE)
    // Reflections across an insulated glazing unit. Keep a view
    // through the glass at normal incidence, even under bright sky.
    gl_FragColor.a=clamp(.133+grime+.725*pow(1.-nv,3.34),0.,.969);
    #ifdef PRESSED
     gl_FragColor.a=clamp(.335+grime+.339*pow(1.-nv,2.66),0.,.912);
    #endif
    #ifdef SMOKED
     gl_FragColor.a=clamp(.395+grime+.529*pow(1.-nv,3.34),0.,.973);
     #ifdef KEEP_VEHICLES
      gl_FragColor.a=clamp(opacity+grime*.55,0.,.985);
     #endif
    #endif
   #endif
  #endif
 /*:dec.transparent*/
 /*:end*/
 }`
// A canopy texel stores only intercepted directions, so holes in the
// leaves carry zero moment even if the building is close behind them.
function leafField(px,crown){
 const target=new T.WebGLRenderTarget(px/4,px/4,{type:T.HalfFloatType,depthBuffer:false,
   minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true})
 const mat=new T.ShaderMaterial({
  uniforms:{raw:{value:crown.depthTexture}},depthTest:false,depthWrite:false,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform highp sampler2D raw;
  void main(){
   ivec2 pos=ivec2(gl_FragCoord.xy)*4;
   vec4 m=vec4(0.);
   for(int j=0;j<4;j++)for(int i=0;i<4;i++){
    float v=texelFetch(raw,pos+ivec2(i,j),0).r;
    float d=clamp(284.-v*649.,-38.,76.);
    m+=vec4(1.,d,0.,exp(-.237*d))*(v<.999?.0625:0.);
   }
   gl_FragColor=m;
  }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 quad.frustumCulled=false
 return {target,quad,dispose(){quad.geometry.dispose();mat.dispose();target.dispose()}}
}
export class Environment{
 constructor(scene,renderer,cfg,mats,quality){
  this.renderer=renderer;this.scene=scene
  this.params=mats;this.maps={};this.cache=new Map()
  this.sun=new V(...cfg.sunWeb)
  this.U={walkingEye:val(new V()),farAnchor:val(new T.Vector2(.5,.5)),sun:val(this.sun),clockTime:val(0),exposure:val(.995),viewMode:val(0),linearPass:val(0),mat0:val(new T.Matrix4()),mat1:val(new T.Matrix4()),sm0:val(null),sm1:val(null),spanMetres:val(new T.Vector2()),sizePX:val(new T.Vector2()),biasZ:val(new T.Vector2(.000045,.00011))}
  Object.assign(this.U,{returnImage:val(null),returnPlane:val(new T.Vector4()),returnOffset:val(new T.Vector2()),
   returnExtent:val(new T.Vector2(1,1)),returnAmount:val(0),returnMatrix:val(new T.Matrix4())})
  Object.assign(this.U,{mat2Sun:val(new T.Matrix4()),sm2:val(null),smL:val(null),leafMoments:val(null),leafStep:val(0),detailStep:val(new T.Vector2()),phase:val(0),vicinity:val(null),earlierVicinity:val(null),localFade:val(1),glint:val(null),pane:val(new T.Vector4()),reflectOffset:val(new T.Vector2()),reflectExtent:val(new T.Vector2(1,1)),liveGlass:val(0),glassMatrix:val(new T.Matrix4())})
  this.U.airShare=val(0)
  this.U.chapelWeight=val(1)
  this.U.skyBlend=val(options.has('oldsky')?0:1)
  Object.assign(this.U,skyInputs(image))
  this.shadowDepth=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  this.shadows(quality)
  this.sky=new T.Mesh(new T.SphereGeometry(1250,40,22),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:this.U,
   vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
   fragmentShader:`${air}
   /*:dec.blank*/
   ${octoberAir}
   /*:end*/
   varying vec3 ray;
   void main(){
    /*:dec.skyDome*/
    vec3 d=normalize(ray);vec3 col=vec3(0.);
    if(skyBlend<1.){
    col=skyLight(d);
    vec2 q=d.xz/(.1+max(d.y,0.));q=q*vec2(.93,1.45)+vec2(1.45+clockTime*.0007,4.2);
    float cloud=smoothstep(.49,.77,fbm(q+fbm(q*.59)*.6))*smoothstep(-.02,.21,d.y);
    col=mix(col,vec3(1.64,1.68,1.81)+.27*col,cloud*.48);
    col+=vec3(41.,35.,22.)*(1.-smoothstep(.0043,.0055,length(d-sun)));
    col=mix(vec3(.43,.47,.49),col,smoothstep(-.085,.01,d.y));
    }
    if(skyBlend>0.)col=mix(col,daylight(d),skyBlend);
    /*:end*/
    ${output}
   }`}))
  this.sky.frustumCulled=false;this.sky.renderOrder=500;this.sky.userData.noShadow=true;scene.add(this.sky)
 }
 locate(position){
  this.U.walkingEye.value.copy(position)
  this.U.chapelWeight.value=chapelWeight(position)
  this.U.skyBlend.value=options.has('oldsky')?0:this.U.chapelWeight.value
 }
 mapsFor(name){
  if(!this.maps[name])this.maps[name]={color:image('assets/pbr/'+name+'_c.jpg',true),normal:image('assets/pbr/'+name+'_n.jpg')}
  return this.maps[name]
 }
 setBindings(bindings){
  this.bindings=bindings
  this.bakes=new Map()
  if(!options.has('noroots')&&bindings.roots&&bindings.roots.coarseSource.sha256===bindings.t25.sha256)
   this.rootMap=val(this.lightmap('roots'))
  const bed=bindings.roots?.west?.pigment
  if(this.rootMap&&bed&&!options.has('baselineYard')){
   this.lawnStudy={TURF_ECOLOGY:1,COURT_LOAM:1,ROOT_EARTH:1}
  }
  this.fieldsNear=new Map()
  const sites=this.lawnStudy&&!options.has('oldmeadow')?districts:[]
  for(const plot of sites)for(const tile of plot.tiles){
   const present=this.fieldsNear.get(tile)
   if(!present)this.fieldsNear.set(tile,{...plot})
   else (present.extra??=[]).push(plot.at)
  }
  const layers=[...sites]
  if(this.fieldsNear.has('t44')&&!options.has('oldcut')){
   this.mineralLayer=10+layers.length
   layers.push({source:'shelf',at:[0,0,0,this.mineralLayer]})
  }
  if(this.fieldsNear.has('t24')&&!options.has('oldcut')){
   this.fellowsLayer=10+layers.length
   layers.push({source:'fellows',at:[0,0,0,this.fellowsLayer]})
  }
  if(this.rootMap&&bed)this.loam=groundPair(this.mapsFor('patch').color,image(bed.uri,true,false),!!this.lawnStudy,
   this.lawnStudy?this.mapsFor('meadow').color:null,this.lawnStudy?this.mapsFor('litter').color:null,
   this.lawnStudy?.COURT_LOAM?["loam","sand","loam-relief","sand-relief","strata"].map(k=>image('assets/habitat/soil-'+k+'.jpg',true)):[],!!this.lawnStudy?.ROOT_EARTH,layers)
 }
 lightmap(key){
  if(!this.bindings?.[key])return null
  if(this.bakes.has(key))return this.bakes.get(key)
  const tex=image(this.bindings[key].uri,false,false,1)
  tex.generateMipmaps=false;tex.minFilter=tex.magFilter=T.LinearFilter
  tex.name='Indirect.'+key
  this.bakes.set(key,tex)
  return tex
 }
 chapelGlass(windows){
  if(options.has('barelight'))return
  this.litGlass=sunWindows(windows,this.sun)
  this.U.bayCenter=val(this.litGlass.map(q=>new T.Vector4(...q.center)))
  this.U.bayNormal=val(this.litGlass.map(q=>new T.Vector4(...q.normal)))
 }
 shapiroGlass(mirrors){
  const panes=(mirrors.Garden||[]).filter(q=>q.id.startsWith('W23200.'))
  const train=panels=>sunWindows({units:panels},this.sun).map(q=>({
   center:new T.Vector4(...q.center),normal:new T.Vector4(...q.normal).setW(pairFlux(q.cosine)[1])
  }))
  this.dayUnits=train(panes)
  // Keep the sun paths of these districts separate. The glazing can
  // share a shader even though the receivers see different panels.
  const library=(mirrors.Library||[]).filter(q=>q.id.startsWith('W19331.')||q.id.startsWith('W26300.'))
  const expand=units=>units.flatMap(p=>p.lights?
   p.lights.map(([x,y,z,width,height])=>({id:p.id,dir:p.dir,origin:[x,y,z],width,height})):p)
  this.readingUnits=train(expand(library))
  const court=(mirrors.Usdan||[]).filter(q=>q.id.startsWith('W19503.'))
  this.usdanUnits=train(expand(court))
  const classrooms=(mirrors.Usdan||[]).filter(q=>/^(W19796|W19891|W26301)\./.test(q.id))
  this.socialUnits=train(expand(classrooms))
 }
 material(name,key='',bake=null,tones=false,vehicle=false){
  const [type,hex]=name.split('@')
  const id=name+'/'+key+'/'+(bake?.id??'')+(tones?'#group':'')+(vehicle?'#vehicle':'')
  if(this.cache.has(id))return this.cache.get(id)
  const defs={},params=this.params[type]
  const u={...this.U,base:val(new T.Color(hex?'#'+hex:colors[type]||0xffffff)),gloss:val(.72),useBake:val(0),giScale:val(1),lightmap:val(null),strength:val(.77)}
  if(key==='chapels'||key==='bank'||key==='joinery'||key==='castle'||key==='mouldings'||(key==='probe'&&['waltham','ruststone','sapwood','stiles','doorplate','kickplate'].includes(type)))defs.CLOSE_SUN=1
  if((key==='joinery'||key==='chapels')&&this.litGlass?.length)defs.LIT_WINDOWS=this.litGlass.length
  if(type==='glass'&&options.has('singleglass'))defs.PLY_OLD=1
  if(tones)defs.TONES=1
  if(vehicle&&!options.has('oldcarcoat'))defs.KEEP_VEHICLES=1
  if(key==='probe')defs.PROBED=1
  // In the combined districts _support.y already contains this factor.
  if(!tones && (type==='recess'||type==='blind'))defs.DEEP=1
  const item=this.pages?.items.get(key)
  if(key==='t44'&&(type==='terrain'||type==='ledge')&&this.fieldsNear.has(key)&&!options.has('oldcut')){
   defs.OUTCROP=this.mineralLayer
   u.loamLayers=this.loam
  }
  if(key==='t24'&&(type==='terrain'||type==='ledge')&&this.fellowsLayer){
   defs.OUTCROP=this.fellowsLayer
   defs.FELLOWS_CUT=1
   u.loamLayers=this.loam
  }
  if(type==='terrain'){
   defs.GROUND=1
   if(key==='t23'||key==='t24')defs.GREEN_PATH=1
   if(key==='t25'){
    defs.OLD_GROVE=1
    if(this.rootMap){defs.ROOT_LIGHT=1;u.rootMap=this.rootMap}
    if(this.rootMap&&this.loam&&this.bindings.roots.west?.seed===862233){
     u.loamLayers=this.loam
     defs.WEST_BED=1
     if(this.lawnStudy){
      Object.assign(defs,this.lawnStudy)
      u.fieldNormal=val(this.mapsFor('meadow').normal)
     }
     if(this.bindings.roots.west.fragments&&!options.has('noscraps')&&!options.has('flatfall')&&!options.has('uncast'))defs.FINE_GROUND=1
    }
    this.tar??=image('assets/pbr/court_grain.jpg',false,true,8)
    u.tar=val(this.tar)
   }
   const garden=this.fieldsNear.get(key)
   if(garden){
    defs.GARDEN_MAP=defs.TURF_ECOLOGY=defs.COURT_LOAM=1
    u.yardPlan=val(new T.Vector4(...garden.at))
    if(garden.extra){
     defs.YARD_STACK=garden.extra.length
     u.yardExtra=val(garden.extra.map(e=>new T.Vector4(...e)))
    }
    u.loamLayers=this.loam
    u.fieldNormal=val(this.mapsFor('meadow').normal)
   }
   if(key==='t33'||key==='t34')defs.FESCUE=1
   if(['t34','t35','t44','t45','t02','t03','t24'].includes(key))defs.CLAYPATH=1
   if(key==='t34'||key==='t35')defs.LIBRARY_APRON=1
   if(key==='t34'||key==='t44')defs.BROWN_WALK=1
   if(key==='t02'||key==='t03')defs.BUSINESS=1
   if(key==='t24')defs.YAKUS=1
   if(['t31','t32','t41','t42','t52'].includes(key)){
    defs.FIELD_WORK=1
    if(item){u.sports=this.pages.field.sports;u.sportRatio=this.pages.field.stride}
    else{
     this.fields??=image('assets/surface/fields.png',true,false,8)
     u.sports=val(this.fields)
    }
   }
   let grass=this.mapsFor('lawn'),road=this.mapsFor('bitumen'),path=this.mapsFor('walk')
   Object.assign(u,{mask:item?.mask??val(image('assets/surface/'+key+'.png',false,false,4)),contactTex:val(image(key==='t25'?'assets/habitat/verges.png':'assets/habitat/'+key+'.jpg',false,false,4)),fieldTex:val(this.mapsFor('meadow').color),chaff:val(this.mapsFor('patch').color),albedo:val(grass.color),relief:val(grass.normal),walkColor:val(path.color),walkNormal:val(path.normal),roadColor:val(road.color),roadNormal:val(road.normal),mulch:val(this.mapsFor('litter').color)})
  }else if(params){
   defs.SURFACE=1;let set=this.mapsFor(type)
   if(params.bond){
    if(key==='courtUsdan'&&type==='redstone'&&!options.has('flatbond'))defs.RAKED_BEDS=1
    const d=params.bond
    if(d.width!==1024||d.height!==512)throw Error('砖面地址表尺寸错误')
    if(!set.courseMap){
     const tex=image('assets/pbr/'+d.map,false,true,1)
     tex.generateMipmaps=false;tex.magFilter=tex.minFilter=T.NearestFilter
     set.courseMap=tex
    }
    defs.COURSES=1;u.courseMap=val(set.courseMap)
   }
   if(type==='pondstone')defs.BANK=1
   if(type==='shorestone'){
    defs.SHORE=defs.BANK=defs.MASONRY=1
    this.poreTex??=image('assets/pbr/stone_pore.jpg',false,true,8)
    u.pores=val(this.poreTex);u.strength.value=.81
    u.shoreGutter=val(params.gutterM);u.shoreTop=val(params.shoreStart)
   }
   if(type==='doorplate')defs.ESCUTCHEON=1
   if(type==='kickplate')defs.ESCUTCHEON=defs.KICK=1
   if(type==='stiles'||type==='sapwood'||type==='honeywood'||type==='stripwood')defs.SATIN=1
   if(type==='sccCast'||type==='sccLime')defs.MASONRY=1
   if(type==='sccLime')defs.CENIA=1
   if(type==='sccCast')defs.FORECOURT_CAST=1
   if(type==='sccCopper')defs.CAMPUS_COPPER=defs.SATIN=1
   if(type==='sccFrame')defs.ANODIZED=1
   if(type==='usdCover')defs.OPAL_DOME=1
   const units=type==='usdRoom'?this.usdanUnits:type==='tacRoom'?this.socialUnits:type==='libLinen'?this.readingUnits:
    type==='sccBook'||type==='sccInside'?this.dayUnits:null
   if(units?.length){
    defs.LIT_WINDOWS=units.length
    u.bayCenter=val(units.map(q=>q.center))
    u.bayNormal=val(units.map(q=>q.normal))
   }
   if(type==='patina')defs.BRONZE=1
   if(type==='verdigris'||type==='aerugo')defs.OXIDE=1
   if(type==='ledge'||type==='gneiss')defs.CLIFF=1
   if(type==='waltham'){
    defs.MASONRY=defs.WALTHAM=1
    this.fieldstoneHeight??=image('assets/pbr/waltham_h.jpg',false,true,4)
    u.heightField=val(this.fieldstoneHeight)
    this.poreTex??=image('assets/pbr/stone_pore.jpg',false,true,8)
    u.pores=val(this.poreTex);u.strength.value=.86
   }
   if(type==='moraine'||type==='rapaporte'||type==='pondstone')defs.ROUGH_STONE=1
   if(['ruststone','valders','cenia','redstone','buff','brick','limestone','bank','fieldstone','moraine','rapaporte','pondstone'].includes(type))defs.MASONRY=1
   Object.assign(u,{albedo:val(set.color),relief:val(set.normal),meter:val(new T.Vector2(params.size,params.height))})
  }else if(type==='glass'||type==='pane'||type==='igu'||type==='autoscreen'){
   if(type==='igu')defs.IGU=1
   if(type==='glass')defs.GLASS=1;else defs.PANE=1;u.gloss.value=.16;u.reflections=val(null);u.secondFace=val(null)
   u.frontProbe=val(new V());u.rearProbe=val(new V())
  }else if(type==='canopy')defs.CANOPY=1
  if(type==='tessera84'){
   defs.ASSEMBLY=1
   this.peaceGlass??=image('assets/pbr/assembly84.webp',true,false,12)
   this.peaceRake??=image('assets/pbr/assembly84-n.png',false,false,8)
   u.albedo=val(this.peaceGlass);u.relief=val(this.peaceRake)
  }
  if(type==='seat84')defs.CURVED_SEAT=1
  if(type==='garden85'){defs.ANNUALS85=1;u.gloss.value=.68}
  if(type==='nymphaea85')defs.PADS85=1
  if(type==='finial85'){defs.ESCUTCHEON=1;u.gloss.value=.238}
  if(type==='school85'){
   defs.SCHOOL_FLAGS=1
   this.sportsType??=image('assets/pbr/athletics85.png',false,false,8)
   u.albedo=val(this.sportsType)
  }
  if(type==='hexter84')defs.WELL_EDGE=1
  if(type.startsWith('folded84')){
   defs.FOLDED84=1
   if(type==='folded84Tree')defs.TROVA_STEEL=1
   if(type==='folded84Wand')defs.KATZEN_RIBBON=1
   this.plateArchive??=new Map()
   if(!this.plateArchive.has(type))this.plateArchive.set(type,image('assets/pbr/'+type+'.png',false,false,6))
   u.relief=val(this.plateArchive.get(type))
  }
  if(type.startsWith('chiseled84')){
   defs.FOUNDRY=1
   if(type==='chiseled84Inspiration')defs.PAINT_BLITT=1
   if(type==='chiseled84Column')defs.BLACK_GRANITE=1
   if(type==='chiseled84Jennie')defs.QUARRY_STONE=1
   if(type==='chiseled84WestBank'){defs.QUARRY_STONE=1;defs.WEST_FIGURE=1}
   if(type==='chiseled84Justice')defs.BOSTON_ROCK=1
   if(type==='chiseled84Pegasus')defs.WING_CAST=1
   if(type==='chiseled84Job')defs.LAMENT_CAST=1
   if(type==='chiseled84Grippe')defs.BOWED_BRONZE=1
   this.castArchive??=new Map()
   if(!this.castArchive.has(type))this.castArchive.set(type,image('assets/pbr/'+type+'.png',false,false,6))
   u.relief=val(this.castArchive.get(type));u.albedo=val(this.mapsFor('verdigris').color)
  }
  if(type==='stelae84'){
   defs.STELE84=1
   this.stele84??=image('assets/pbr/stelae84.png',false,false,12)
   u.relief=val(this.stele84)
  }
  if(type==='hedge84'){
   defs.SURFACE=1
   const set=this.mapsFor('litter')
   u.albedo=val(set.color);u.relief=val(set.normal);u.meter=val(new T.Vector2(2.86,2.86))
  }
  if(type==='bedrock84'){
   defs.SURFACE=1;defs.CLIFF=1;defs.LIBRARY_STONE=1
   const set=this.mapsFor('ledge')
   u.albedo=val(set.color);u.relief=val(set.normal);u.meter=val(new T.Vector2(2.19,2.19))
  }
  if(type==='orrery84'){defs.ARMILLARY=1;u.gloss.value=.54}
  if(type==='lamina84'){defs.DUALITY=1;u.gloss.value=.47}
  if(type==='forum84'){
   defs.FORUM84=1;defs.HOUSE_DRY=1
   u.gloss.value=.52
  }
  if(type==='lattice'){defs.WIRE_GRID=1;u.gloss.value=.43}
  if(type==='clap')defs.LAPPED=1
  if(type==='coursedRoof')defs.COURSEROOF=1
  if(type==='storm'){defs.STORM=1;u.gloss.value=.235}
  if(type==='distant')defs.DISTANT=1
  if(type==='reedpool')defs.BOG=1
  if(type==='sedge')defs.SEDGE=1
  if(type==='autoscreen')defs.SMOKED=1
  if(type==='autocoat'){defs.ENAMEL=1;u.gloss.value=.295}
  if(type==='brass')u.gloss.value=.39
  if(type==='paint')defs.STRIPE=1
  if(type==='kale')defs.KALE=1
  if(type==='opal')u.gloss.value=.28
  if(type==='downlight'||type==='lantern')defs.FIXTURE=type==='downlight'?4.6:1.18
  if(type==='veil')defs.NETTING=1
  if(type==='pane'&&hex==='86aa98')defs.PRESSED=1
  let lm=this.lightmap(key)
  if(lm){u.lightmap.value=lm;u.useBake.value=1}
  if(item){
   defs.LOCAL_TILE=1
   u.lightmap=item.light;u.farGI=item.far;u.maskRatio=item.stride
  }
  const mat=new T.ShaderMaterial({name,uniforms:u,defines:defs,vertexShader:vert,fragmentShader:frag,side:T.DoubleSide})
  if(type==='glass'||type==='pane'||type==='igu'||type==='autoscreen'||type==='lattice'||type==='veil'){mat.transparent=true;mat.depthWrite=false;mat.forceSinglePass=true}
  // Preserve standard non-premultiplied RGB. A negative value in the
  // floating-point buffer marks glass, distinct from the positive alpha
  // coverage of foliage. Resolve to a positive edge if coverage is low.
  if((type==='glass'||type==='igu')&&!options.has('oldglint')){
   mat.blending=T.CustomBlending
   mat.blendSrc=T.SrcAlphaFactor
   mat.blendDst=T.OneMinusSrcAlphaFactor
   mat.blendEquationAlpha=T.ReverseSubtractEquation
   mat.blendSrcAlpha=T.OneFactor
   mat.blendDstAlpha=T.ZeroFactor
  }
  this.cache.set(id,mat)
  this.seasons?.register(mat,id)
  return mat
 }
 shadows(high){
  this.tiers?.forEach(a=>{
   a.target.depthTexture?.dispose();a.target.dispose()
   a.crown?.depthTexture.dispose();a.crown?.dispose();a.field?.dispose()
  })
  this.U.leafMoments.value=null;this.U.smL.value=null;this.U.leafStep.value=0
  const fine=high&&!options.has('noclosesun')&&this.renderer.capabilities.maxTextureSize>=5120
  this.U.sm2.value=null;this.U.detailStep.value.set(0,0)
  this.tiers=(fine?[0,1,2]:[0,1]).map((i)=>{
   if(i===2){
    const w=20.48,px=5120
    const target=new T.WebGLRenderTarget(px,px,{format:T.RedFormat,depthTexture:new T.DepthTexture(px,px,T.UnsignedIntType)})
    target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter
    this.U.sm2.value=target.depthTexture
    let crown=null,field=null
    if(!options.has('onesun')){
     const foliagePx=4096
     crown=new T.WebGLRenderTarget(foliagePx,foliagePx,{format:T.RedFormat,depthTexture:new T.DepthTexture(foliagePx,foliagePx,T.UnsignedIntType)})
     crown.depthTexture.minFilter=crown.depthTexture.magFilter=T.NearestFilter
     this.U.smL.value=crown.depthTexture
     this.U.leafStep.value=1/foliagePx
     field=leafField(foliagePx,crown)
     this.U.leafMoments.value=field.target.texture
    }
    return {crown,field,camera:new T.OrthographicCamera(-w/2,w/2,w/2,-w/2,1,650),target,center:new V(1e4,0,0),width:w,px}
   }
   // Keep the previous ~99 m reach. With a 10 m refresh, even the
   // last active sample stays inside .441*224 + 10 + .055 < .49*224.
   const w=i?224:(high?68:48),px=high?(i?3584:4608):2048
   this.U.spanMetres.value.setComponent(i,w)
   // Only depth is sampled. Keep the same depth attachment
   // as the original and use the narrow cascade's R8 companion format.
   const target=new T.WebGLRenderTarget(px,px,{format:T.RedFormat,depthTexture:new T.DepthTexture(px,px,T.UnsignedIntType)})
   target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter
   this.U['sm'+i].value=target.depthTexture;this.U.sizePX.value.setComponent(i,1/px)
   return {camera:new T.OrthographicCamera(-w/2,w/2,w/2,-w/2,1,650),target,center:new V(1e4,0,0),width:w,px}
  })
 }
 updateShadows(p,force=false){
  const ren=this.renderer;const saved=ren.getRenderTarget()
  const color=ren.autoClearColor
  const changed=this.casterMaterials??=[]
  let hide=null
  try{
   for(const [i,a] of this.tiers.entries()){
    if(i===2){
     if((p.x<-84||p.x>61||p.z<-76||p.z>72)&&(p.x<290||p.x>478||p.z<50||p.z>237)){this.U.detailStep.value.x=0;continue}
     this.U.detailStep.value.set(1/a.px,a.width)
    }
    if(!force&&a.center.distanceTo(p)<(i===2?2.714:i?10:5.5))continue
    if(!hide){
     this.forest?.showCasters(true,p)
     hide=this.sunHidden??=[]
     this.scene.traverseVisible(o=>{
      if(o.userData.noShadow){o.visible=false;hide.push(o)}
      else if(o.isMesh){changed.push(o);o._pass=o.material;o.material=o.userData.shadowMaterial||this.shadowDepth}
     })
    }
    // Eight 2 cm cells keep interpolation through mip level three
    // registered, including the 4 mm and 5 mm primary depth layers.
    const cam=a.camera,step=a.field ? .16 : a.width/a.px,axisX=new V().crossVectors(cam.up,this.sun).normalize(),axisY=new V().crossVectors(this.sun,axisX)
    const c=p.clone();c.addScaledVector(axisX,Math.round(c.dot(axisX)/step)*step-c.dot(axisX));c.addScaledVector(axisY,Math.round(c.dot(axisY)/step)*step-c.dot(axisY))
    a.center.copy(p);cam.position.copy(c).addScaledVector(this.sun,285);cam.lookAt(c);cam.updateMatrixWorld()
    this.U[i===2?'mat2Sun':'mat'+i].value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    this.forest?.sunTrees?.band(i)
    const trees=a.crown&&this.forest?.primary
    const show=trees?.visible
    if(trees)trees.visible=false
    ren.autoClearColor=false
    ren.setRenderTarget(a.target)
    if(!ren.autoClear||!ren.autoClearDepth)ren.clearDepth()
    ren.render(this.scene,cam)
    if(trees){
     // Each caster is still drawn only once in the narrow cascade.
     trees.visible=show
     ren.setRenderTarget(a.crown)
     if(!ren.autoClear||!ren.autoClearDepth)ren.clearDepth()
     ren.render(trees,cam)
     ren.autoClearColor=color
     ren.setRenderTarget(a.field.target);ren.render(a.field.quad,cam)
    }
   }
   const e=this.U.mat1.value.elements
   this.U.farAnchor.value.set(.5+.5*(e[0]*p.x+e[4]*p.y+e[8]*p.z+e[12]),
                              .5+.5*(e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]))
  }finally{
   if(hide){
    ren.autoClearColor=color
    for(const o of changed){o.material=o._pass;o._pass=null}
    for(const o of hide)o.visible=true
    changed.length=hide.length=0
    this.forest?.showCasters(false)
    ren.setRenderTarget(saved)
   }
  }
 }
}
const colors={recess:0x393330,blind:0xd0c9b6,frame:0x463125,trim:0xa9a69b,roof:0x474747,wood:0x985c38,bronze:0x43362c,shadow:0x272524,concrete:0xaea999,sill:0x928a7b,copper:0x49796c,white:0xe3dcd0,soil:0x634d35,paper:0xc5b19a}

// Broken scales at the original receiver positions. Ground shading
// samples the same two masks; the sun and the sky stay independent.
import * as T from 'three'
import {air,occlusion,output,grounding} from './light.js'
import {ambientCube} from './volume.js'
const vtx=/*glsl*/`
 ${ambientCube}
 attribute vec4 materialData,rock;
 varying vec3 P,N,sky;
 varying vec4 tone;
 varying float weight;
 void main(){
  P=position;
  weight=1.-smoothstep(7.2,13.6,length(cameraPosition-P));
  if(weight<=.0001){gl_Position=vec4(3.,3.,3.,1.);return;}
  N=rock.xyz*2.-1.;
  tone=materialData;
  // The buried portion is rejected by the real terrain depth. Do not
  // move the contact in plan as the fragments become subpixel.
  P.y-=(.00057+rock.w*.02)*(1.-weight);
  sky=probe(P,P.y,vec3(0.,1.,0.));
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const frag=/*glsl*/`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 uniform vec3 walkingEye;
 #define SOFT_PENUMBRA
 #define CLOSE_SUN
 ${occlusion}
 ${grounding}
 varying vec3 P,N,sky;
 varying vec4 tone;
 varying float weight;
 uniform float enableProbes;
 void main(){
  vec3 n=normalize(N);
  vec3 eye=normalize(cameraPosition-P);
  /*:dec.roots*/
  vec3 env=sky;
  if(viewMode!=3&&enableProbes>.1){
   vec4 soil=rootLight(P.xz);
   env=mix(env,soil.rgb,soil.a);
  }else env=vec3(.319,.417,.593);
  /*:end*/
  vec3 c=tone.rgb*tone.rgb;
  float visSun=vis(P,n);
  float nl=sat(dot(n,sun)),nv=sat(dot(n,eye));
  vec3 H=normalize(eye+sun);
  float r=tone.w,nh=sat(dot(n,H));
  float a=r*r*r*r;
  float d=a/pow(1.-(1.-a)*nh*nh,2.);
  float g=.5/(nl*sqrt(nv*nv*(1.-a)+a)+nv*sqrt(nl*nl*(1.-a)+a)+.0001);
  float F=.035+.965*pow(1.-sat(dot(H,eye)),5.);
  /*:dec.chips*/
  vec3 direct=(c*(1.-F)+d*g*F)*vec3(2.95,2.28,1.53)*nl*visSun;
  /*:end*/
  vec3 indirect=(c*.957+.022)*mix(.41,1.,sat(n.y))*env;
  vec3 col=direct+indirect;
  if(viewMode==1)col=indirect;
  if(viewMode==2)col=direct;
  if(viewMode==4)col=env;
  if(viewMode==5)col=vec3(visSun);
  ${output}
  gl_FragColor.a=sqrt(weight);
 }`
export function woodScales(raw,env){
 const [v,f]=new Uint32Array(raw,0,2)
 if(8+20*v+6*f!==raw.byteLength)throw Error('细屑数据长度错误')
 const g=new T.BufferGeometry()
 const bytes=new T.InterleavedBuffer(new Uint8Array(raw,8+12*v,8*v),8)
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(raw,8,v*3),3))
 g.setAttribute('rock',new T.InterleavedBufferAttribute(bytes,4,0,true))
 g.setAttribute('materialData',new T.InterleavedBufferAttribute(bytes,4,4,true))
 g.setIndex(new T.BufferAttribute(new Uint16Array(raw,8+20*v,3*f),1))
 g.computeBoundingSphere()
 const m=new T.ShaderMaterial({uniforms:{...env.U,rootMap:env.rootMap},defines:{ROOT_LIGHT:1},
  vertexShader:vtx,fragmentShader:frag,alphaToCoverage:true})
 env.seasons?.register(m)
 const o=new T.Mesh(g,m)
 o.name='Scales, grit and twigs';o.userData.noShadow=true;o.userData.groundcover=true
 return o
}
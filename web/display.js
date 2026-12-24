// Winter-only draw groups made from the very same triangles used in
// the static transport. Camera depth and every glass view see real solids.
import * as T from 'three'
import {air} from './light.js'
import {lookup,localFlux,veil} from './nocturne.js'

const vertex=/*glsl*/`
 attribute vec3 pigment,finish;
 varying vec3 P,N,dye,coat;
 void main(){
  P=position;
  N=normal;
  dye=pigment;coat=finish;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
 }`
const fragment=/*glsl*/`
 ${air.split('/*:dec.winterSky*/')[0]}
 uniform vec4 lightChannels;
 uniform highp samplerCube vicinity,earlierVicinity;
 uniform float localFade;
 ${lookup}
 ${localFlux}
 ${veil}
 varying vec3 P,N,dye,coat;
 void main(){
  vec3 eye=cameraPosition-P;
  float d=max(.001,length(eye));
  vec3 v=eye/d,n=normalize(N)*(gl_FrontFacing?1.:-1.);
  float nv=sat(dot(n,v));
  vec3 at=snowAddress(P.xz);
  vec3 ambient=lightField(P,n,at,skyCell(at),packedRegion(at),vec2(0.));
  #ifdef ROOM_BOUNCE
   ambient=ambient*.356+returnFromRoom(P,n);
  #endif
  float metal=max(0.,coat.y);
  float grain=noise(vec2(P.x*.917-P.z*.179,P.y)*vec2(6.373,231.)+.78*noise(P.xy*3.32));
  float patina=(grain-.5)*(1.-smoothstep(3.,12.,d));
  float rough=clamp(coat.x+.047*patina,.163,.96);
  vec3 c=dye;
  if(coat.y<-.5&&coat.y>-1.5)c*=1.+.37*patina;
  if(coat.y< -1.5)c*=.92+.155*pow(1.-nv,2.1)+.132*patina;
  vec3 direct,shine,dummy;
  onCampus(P,n,v,rough,direct,shine,dummy);
  vec3 col=c*(ambient+direct)*(1.-.811*metal);
  vec3 f=mix(vec3(.035),c,metal);
  f+=(1.-f)*pow(1.-nv,5.)*(1.-.673*rough);
  col+=shine*clamp(f/.035,vec3(.2),vec3(15.));
  if(metal>.09){
   vec3 rd=reflect(-v,n);
   float cone=1.64+rough*5.74;
   vec3 env=textureLod(vicinity,rd,cone).rgb;
   if(localFade<1.)env=mix(textureLod(earlierVicinity,rd,cone).rgb,env,localFade);
   col+=f*(ambient*.39+min(env,vec3(.61))*.64);
  }
  // Two electric points in the display, and low-flux strings. Only the
  // emitters glow. Their falloff onto other materials comes from the atlas.
  col+=coat.z*lightChannels.w*dye*(.658+.342*sqrt(nv));
  col=aerial(col,-v,d);
  gl_FragColor=vec4(col,1.);
 }`

export class Display {
 constructor({scene,env,uniforms,meta,gears}){
  this.scene=scene
  this.batch=new T.Group()
  this.batch.name='December • displays'
  let off=gears.byteOffset
  this.materials=new Map()
  for(const part of meta.display.parts){
   const g=new T.BufferGeometry()
   const rows=new Float32Array(gears.buffer,off,part.count*12)
   off+=rows.byteLength
   const index=new Uint32Array(gears.buffer,off,part.indices)
   off+=index.byteLength
   const data=new T.InterleavedBuffer(rows,12)
   ;['position','normal','pigment','finish'].forEach((id,j)=>{
    g.setAttribute(id,new T.InterleavedBufferAttribute(data,3,j*3))
   })
   g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere()
   if(!this.materials.has(part.room)){
    const m=new T.ShaderMaterial({name:part.room?'Window display':'Exterior boughs',
     side:T.DoubleSide,defines:part.room?{ROOM_BOUNCE:1}:{},uniforms:{...env.U,...uniforms},
     vertexShader:vertex,fragmentShader:fragment})
    this.materials.set(part.room,m)
   }
   const mesh=new T.Mesh(g,this.materials.get(part.room))
   mesh.matrixAutoUpdate=false
   mesh.name=part.name
   mesh.userData.noShadow=true
   this.batch.add(mesh)
  }
  if(off!==gears.byteOffset+gears.byteLength)throw Error('冬季橱窗资源与灯位不符')
 }
 show(on){
  if(on)this.scene.add(this.batch)
  else this.batch.removeFromParent()
 }
 dispose(){
  this.batch.removeFromParent()
  for(const mesh of this.batch.children)mesh.geometry.dispose()
  for(const m of this.materials.values())m.dispose()
 }
}

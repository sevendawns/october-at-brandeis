// All three rigs are authored in tools/pelages.py. Instanced, dual weighted
// skinning remains active in pond and window passes. Coordinates are metres.
import * as T from 'three'
import {air,occlusion,output} from './light.js'
import {ambientCube} from './volume.js'
const JOINTS=10
export async function skinAsset(spec){
 const r=await fetch('assets/wild/'+spec.file)
 if(!r.ok)throw Error(spec.file)
 const raw=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const n=spec.points
 if(raw.byteLength!==16*n+6*spec.faces)throw Error(spec.file+' 文件长度不符')
 const p=new Float32Array(n*3),normal=new Int8Array(n*3),tint=new Uint8Array(n*3),skin=new Uint8Array(n*4)
 const b=new Uint8Array(raw),s=new Int8Array(raw),short=new Int16Array(raw,0,n*8)
 for(let i=0;i<n;i++){
  for(let j=0;j<3;j++){
   p[i*3+j]=short[i*8+j]/31000
   normal[i*3+j]=s[i*16+6+j]
   tint[i*3+j]=b[i*16+9+j]
  }
  for(let j=0;j<4;j++)skin[i*4+j]=b[i*16+12+j]
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setAttribute('normal',new T.BufferAttribute(normal,3,true))
 g.setAttribute('down',new T.BufferAttribute(tint,3,true))
 g.setAttribute('bones',new T.BufferAttribute(skin,4))
 g.setIndex(new T.BufferAttribute(new Uint16Array(raw,n*16),1))
 return g
}

const vertexShader=/*glsl*/`
 ${ambientCube}
 attribute vec4 bones;
 attribute vec3 down;
 attribute vec3 habitat;
 uniform sampler2D palette;
 varying vec3 P,N,base,sky,coat;
 varying float rough,presence;
 mat4 joint(int bone){
  int y=gl_InstanceID*${JOINTS}+bone;
  return mat4(texelFetch(palette,ivec2(0,y),0),texelFetch(palette,ivec2(1,y),0),
      texelFetch(palette,ivec2(2,y),0),texelFetch(palette,ivec2(3,y),0));
 }
 void main(){
  mat4 M=joint(int(bones.x));
  if(bones.z>0.)M=M*(1.-bones.z/255.)+joint(int(bones.y))*(bones.z/255.);
  mat4 object=instanceMatrix*M;
  P=(object*vec4(position,1.)).xyz;
  N=normalize(mat3(object)*normal);
  sky=probe(P+.045*N,habitat.x,N);
  rough=bones.w/255.;presence=habitat.z;
  coat=position;
  base=pow(down*.947867+.052133,vec3(2.4))*habitat.y;
  // Stable occlusion against the body, plus ambient contact at the foot.
  base*=mix(.64,1.,smoothstep(-.007,.055,P.y-habitat.x));
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const fragmentShader=/*glsl*/`
 ${air}
 ${occlusion}
 varying vec3 P,N,base,sky,coat;
 varying float rough,presence;
 void main(){
  if(presence<.99999){
   vec3 seed=floor(coat*389.);
   if(fract(52.982*fract(dot(seed,vec3(.06711056,.00583715,.071317))))>presence)discard;
  }
  vec3 n=normalize(N);
  vec3 eye=cameraPosition-P;
  float d=max(.02,length(eye));
  vec3 v=eye/d;
  float day=vis(P,n);
  vec3 h=normalize(v+sun);
  float nv=sat(dot(v,n)),light=sat((dot(n,sun)+.075)/1.075);
  vec3 key=vec3(2.95,2.28,1.53)*day;
  vec3 diffuse=sky+light*key;
  float glint=pow(sat(dot(n,h)),mix(205.,6.,rough))*mix(.35,.011,rough);
  float fibres=.15*pow(1.-nv,3.)*smoothstep(.6,.83,rough);
  vec3 strand=vec3(35.,160.,153.)*coat;
  float scatter=(noise(strand.xy+strand.z*.74)-.5)*(1.-smoothstep(1.35,5.,d))*.27;
  vec3 col=base*(1.+scatter)*diffuse+key*glint*light+(sky+key*.17)*fibres*sqrt(base);
  col=aerial(col,-v,d);
  ${output}
 }`

// One upload for the active palette per species, no per-bone draws or
// copies of the meshes. Joint pivots below are in bind space.
const tmp=new T.Matrix4(),rot=new T.Euler(),axis=new T.Vector3()
export class SkinPool {
 constructor(world,shape,capacity,name){
  this.g=shape;this.limit=capacity
  const a=this.transforms=new Float32Array(16*JOINTS*capacity)
  const tex=this.tex=new T.DataTexture(a,4,JOINTS*capacity,T.RGBAFormat,T.FloatType)
  tex.name='Pose '+name;tex.needsUpdate=true
  const shader=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{...world.env.U,palette:{value:tex}}})
  const batch=this.batch=new T.InstancedMesh(shape,shader,capacity)
  batch.name=name;batch.frustumCulled=false;batch.userData.noShadow=true
  const habitat=this.habitat=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
  shape.setAttribute('habitat',habitat.setUsage(T.DynamicDrawUsage))
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.count=0
  this.bones=Array.from({length:JOINTS},()=>new T.Matrix4())
  world.scene.add(batch)
 }
 clear(){this.batch.count=0}
 actor(x,north,ground,yaw,size,tone,lift=0,pitch=0,roll=0,presence=1){
  const m=this.batch,i=m.count++
  if(i>=this.limit)throw Error('活动组容量不足')
  rot.set(roll,yaw,pitch,'YZX')
  tmp.makeRotationFromEuler(rot).scale(axis.setScalar(size)).setPosition(x,ground+lift,-north)
  this.habitat.setXYZ(i,ground,tone,presence)
  m.setMatrixAt(i,tmp)
  this.row=JOINTS*i
  this.bones[0].identity().toArray(this.transforms,16*this.row)
 }
 hinge(id,parent,x,y,z,pitch=0,yaw=0,roll=0,dx=0,dy=0,dz=0){
  const cur=this.bones[id]
  rot.set(roll,yaw,pitch,'YZX')
  tmp.makeRotationFromEuler(rot)
  axis.set(-x,-y,-z).applyMatrix4(tmp)
  tmp.setPosition(x+axis.x+dx,y+axis.y+dy,z+axis.z+dz)
  cur.multiplyMatrices(this.bones[parent],tmp)
  cur.toArray(this.transforms,16*(this.row+id))
 }
 send(){
  this.batch.visible=this.batch.count>0
  if(!this.batch.visible)return
  this.tex.needsUpdate=true
  this.habitat.needsUpdate=true
  this.batch.instanceMatrix.needsUpdate=true
 }
}

// A soft, terrain-aligned footprint for small, moving animals. Never put
// them into the intermittently refreshed static shadow atlas: a stale
// silhouette would stay on the grass after the animal moved away.
export class GroundShade{
 constructor(world,cap){
  this.world=world
  const plane=new T.PlaneGeometry(2,2)
  const shader=new T.ShaderMaterial({
   uniforms:{...world.env.U},
   vertexShader:`
    attribute vec2 dimming;
    varying vec2 uv0,factor;
    varying vec3 P;
    void main(){
     uv0=position.xy;
     factor=dimming;
     P=(instanceMatrix*vec4(position,1.)).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
   fragmentShader:`
    ${air}
    ${occlusion}
    varying vec2 uv0,factor;
    varying vec3 P;
    void main(){
     float r2=dot(uv0,uv0);
     float occlusion=pow(max(0.,1.-r2),2.4);
     float day=vis(P,vec3(0.,1.,0.));
     float a=occlusion*factor.x*mix(1.,day,factor.y);
     gl_FragColor=vec4(.002,.002,.001,a);
    }`,
   polygonOffset:true,polygonOffsetFactor:-1.,polygonOffsetUnits:-1.,
   transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide
  })
  const m=this.batch=new T.InstancedMesh(plane,shader,cap)
  m.name='Ground shade';m.count=0;m.frustumCulled=false;m.userData.noShadow=true
  this.attr=new T.InstancedBufferAttribute(new Float32Array(cap*2),2)
  m.geometry.setAttribute('dimming',this.attr.setUsage(T.DynamicDrawUsage))
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  world.scene.add(m)
 }
 clear(){this.batch.count=0}
 place(x,y,base,dx,dn,angle,l,w,opacity,sunlight=0){
  if(opacity<.006)return
  const i=this.batch.count++,co=Math.cos(angle),si=Math.sin(angle)
  tmp.set(l*co,-w*si,0,x,
        l*(co*dx+si*dn),w*(co*dn-si*dx),1,base+.007,
        -l*si,-w*co,0,-y,
        0,0,0,1)
  this.batch.setMatrixAt(i,tmp)
  this.attr.setXY(i,opacity,sunlight)
 }
 send(){
  const m=this.batch
  m.visible=m.count>0
  if(m.visible){this.attr.needsUpdate=true;m.instanceMatrix.needsUpdate=true}
 }
}

import {Approach} from './approach.js'
import {SurveyQueue} from './receipts.js'
import {loadFolds} from './duff.js'
import * as T from 'three'
import {GroundPages} from './pagecache.js'
import {wallAtlas} from './mineral.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {air,image,occlusion} from './light.js'
import {Cover} from './groundcover.js'
import {LakeArea} from './lakearea.js'
import {volumes} from './volume.js'
import {nearbyTrees} from './branches.js'
import {SurfaceWindow} from './slabs.js'
import {Grove} from './forest.js'
import {DistrictStream} from './districts.js'
import {Neighbours} from './neighbours.js'
import {Jet} from './fountain.js'
import {Fixtures} from './fixtures.js'
const options=new URLSearchParams(globalThis.location?.search)
const threads=Math.floor(Number(options.get('threads')??3))
if(threads>0&&typeof Worker!=='undefined')MeshoptDecoder.useWorkers(Math.min(Math.min(threads,4),navigator.hardwareConcurrency||2))
const G=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const json=async p=>{let r=await fetch('assets/'+p+'.json');if(!r.ok)throw Error(p);return r.json()}
export const model=async k=>(await G.loadAsync('assets/geo/'+k+'.glb')).scene
export const V=T.Vector3
import {Footing} from './footing.js'
export {ptInside} from './footing.js'
export class World extends Footing{
 constructor(scene,env,cfg,tiles,high){
  super(cfg,tiles)
  this.scene=scene;this.env=env;this.high=high;this.dirty=true
  this.objects={}
  // The survey root stays at the origin. Static GLB transforms are
  // computed on insertion. Visibility, shader motion and LOD stay live.
  scene.updateMatrixWorld(true)
  scene.matrixAutoUpdate=false
  if(!options.has('fullground'))this.surfaceWindow=new SurfaceWindow(this,Number(options.get('steps')||2048),Number(options.get('bridge')||12288))
 }
 anchor(group){
  group.updateWorldMatrix(true,true)
  group.traverse(o=>{if(o.matrixAutoUpdate){o.matrixAutoUpdate=false;o._staticPose=true}})
 }
 reflected(fn){
  // One secondary view at a time. No mirror-in-mirror feedback. During a
  // glass pass the pond sees the local cubemap; during the pond pass the
  // pond itself and all floating leaves are outside the capture.
  const {primary,secondary}=this.forest
  const detail=this.cover.detail,prev=this.env.U.linearPass.value
  if(secondary.visible)return
  const share=this.env.U.airShare
  const volume=share.value;share.value=0
  secondary.visible=true;primary.visible=false;detail.visible=false
  this.env.U.linearPass.value=1
  for(const lake of this.mirrors)lake.material.uniforms.secondaryView.value=1
  try{return fn()}finally{
   share.value=volume
   this.env.U.linearPass.value=prev
   for(const lake of this.mirrors)lake.material.uniforms.secondaryView.value=0
   secondary.visible=false;primary.visible=true;detail.visible=true
  }
 }
 captureGlass(){
  const hidden=[]
  this.scene.traverse(o=>{if(o.visible&&(o.material?.defines?.GLASS||o.material?.defines?.PANE||o.isReflector)){hidden.push(o);o.visible=false}})
  this.env.U.linearPass.value=1
  const capture=face=>{
   let {origin:[x,y,z],dir:[a,b],height}=face
   this.portraitTargets??=new Map()
   const size=this.high?384:192
   let target=this.portraitTargets.get(face)
   if(!target){
    target=new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
    this.portraitTargets.set(face,target)
   }
   if(size!==target.width)target.setSize(size,size)
   const camera=new T.CubeCamera(.17,4510,target)
   camera.position.set(x+a*1.53,z-50+height*.37,-y-b*1.53)
   this.reflected(()=>camera.update(this.env.renderer,this.scene))
   return [target.texture,camera.position.clone()]
  }
  for(let [id,mat] of this.env.cache){
   if(!mat.defines.GLASS)continue
   const faces=this.windows[id.split('/')[1]]||this.windows.Berlin
   const front=capture(faces[0]),back=faces.length===1||faces[0].dir[0]*faces[1].dir[0]+faces[0].dir[1]*faces[1].dir[1]>-.94?front:capture(faces[1])
   const u=mat.uniforms
   u.reflections.value=front[0];u.frontProbe.value=front[1]
   u.secondFace.value=back[0];u.rearProbe.value=back[1]
  }
  this.env.U.linearPass.value=0
  hidden.forEach(o=>o.visible=true)
 }
 async init(progress,warm,[startX,startY]=[-20,0]){
  const manifest=Promise.all(['gi/bindings','detail','programs','glass','gi/volumes','usen-glazing','fittings','habitat/index','habitat/surface','habitat/kane'].map(json))
  const distant=options.has('fullmaps')?Promise.resolve(null):json('distant/index')
  const base=this.loadTopography(json,async key=>{
   const response=await fetch('assets/height/'+key+'.bin')
   if(!response.ok)throw Error('height '+key)
   return new Int16Array(await response.arrayBuffer())
  })
  const [bindings,packets,shaders,windows,vol,courts,fixtures,index,water,kane]=await manifest
  const lobes=volumes(this.env,vol)
  this.env.setBindings(bindings)
  const mip=await distant
  if(mip)this.env.pages=new GroundPages(this.env,this.tiles,mip,image)
  const firstCharts=this.env.pages?.update(startX,startY,true,true)
  const beds=loadFolds()
  // Use the same three distance-queue workers for the large shared
  // meshopt libraries. The original loader owns all other static files
  // and remains the fallback for missing worker support.
  const shared=!options.has('inlinegeo')&&!options.has('latesurvey')&&threads>0&&
    (navigator.hardwareConcurrency||4)>=8?new SurveyQueue(model):null
  const library=(key)=>shared&&/^(arbor|bank$|horizon$|details$)/.test(key)?
    shared.request(key,()=>key==='arbor4'||key==='arborCourt'?0:1):model(key)
  const grove=nearbyTrees(json,library)
  const forest=Promise.all([0,1,2,3,4].map(i=>library('arbor'+i)))
  await base
  this.env.U.gradeGrid={value:wallAtlas(this)}
  this.nearMaterials=shaders
  this.decor=new DistrictStream(this,packets,model)
  this.windows=windows
  this.env.chapelGlass(windows)
  this.env.shapiroGlass(this.districts.mirrors)
  await lobes
  // Ambient uniforms are added by volumes before a material copies U.
  for(const name of shaders)this.env.material(name,'probe',null,true)
  progress('正在铺设步道',.23)
  for(const key of this.tiles.keys())this.env.material('terrain',key)
  if(warm)this.warming=warm(this)
  Object.assign(this.districts.mirrors,courts)
  const metals=Fixtures.load(this,fixtures,model)
  const all=['land','horizon','ridge','windrow','marsh','castle','details','metalOctober',...(bindings.mouldings?['mouldings']:[]),'monuments','chapels','joinery','bank','water',...this.districts.zones.flatMap(d=>[d.id,d.frame])]
  await Promise.all(all.map(async k=>{
   let group=await library(k)
   this.objects[k]=group
   if(k==='water'){this.lakes(group);return}
   group.traverse(m=>{
    if(!m.isMesh)return
    if(k==='land'){
     let key=m.name.slice(-3);this.tiles.get(key).low=m
     m.material=this.env.material('terrain',key)
    }else if(m.material.name==='glass'){
     m.material=this.env.material('glass',m.parent.name)
     m.userData.noShadow=true
    }else{
     const name=m.material.name
     const id=m.geometry.attributes._support?'probe':m.geometry.attributes.uv1?k:''
     const vehicle=(k==='details'||k==='metalOctober')&&(name.startsWith('autocoat')||name.startsWith('autoscreen'))
     m.material=this.env.material(name,id,null,!!m.geometry.attributes._tone,vehicle)
     if(['paint','pane','igu','autoscreen','lattice'].includes(name.split('@')[0]))m.userData.noShadow=true
    }
   })
   this.scene.add(group);this.anchor(group)
   if(k==='bank')this.surfaceWindow?.track(group)
   else if(!options.has('fullwalls'))this.surfaceWindow?.fixed(group)
  }))
  progress('正在准备树木与池岸',.54)
  this.neighbours=await Neighbours.load(this,json)
  this.fittings=await metals
  for(const b of this.fittings.batches)this.anchor(b.group)
  this.forest=new Grove(this,await forest,await grove)
  this.anchor(this.forest.primary);this.anchor(this.forest.secondary)
  this.cover=new Cover(this,index,water,kane,await beds)
  await firstCharts
  await this.stream(startX,startY,true)
  if(!options.has('inlinegeo')){
   this.arrivals=shared||new SurveyQueue(model)
   if(shared){
    this.commonLoad={...shared.stats}
    if(!options.has('holdlibrary')&&!shared.disabled&&!shared.stats.failed){
     // By this point the static libraries, first tiles, fixtures and
     // first set of district packets have all resolved. Their transferable
     // typed arrays are owned by the renderer. Inline mode stays unchanged.
     this.commonLoad.retired=shared.releaseIdle()
     if(this.commonLoad.retired)MeshoptDecoder.useWorkers(0)
    }
   }
   this.approach=new Approach(this)
   this.decor.model=(key,rank)=>this.approach.demand(key,rank)
  }
 }
 stream(x,y,first=false){
  this.approach?.shelf.enter(x,y)
  this.fittings.update(x,y)
  if(first&&this.approach)this.approach.landing=true
  const requests=[this.cover.update(x,y,first),this.decor.update(x,y,first),this.env.pages?.update(x,y,first)]
  for(const t of this.tiles.values()){
   const r=t.rect,d=Math.hypot(Math.max(0,r[0]-x,x-r[2]),Math.max(0,r[1]-y,y-r[3]))
   t.range=d
   if(d<(this.high?165:115)){
    if(t.promise){if(first)requests.push(t.promise);continue}
    if(t.live)continue
    const task=this.arrivals?this.approach.demand(t.key,()=>t.range>245?Infinity:t.range):model(t.key)
    t.promise=task.then(obj=>{
     if(!obj)return
     if(t.range>245){obj.traverse(o=>o.geometry?.dispose());return}
     if(!this.approach?.shelf.known(obj)){
      obj.traverse(m=>{if(m.isMesh)m.material=this.env.material(m.material.name==='ledge'?'ledge':'terrain',t.key)})
      this.surfaceWindow?.track(obj)
     }
     this.scene.add(obj);this.anchor(obj);t.live=obj;t.low.visible=false;this.landChange=true
    }).finally(()=>t.promise=null)
    requests.push(t.promise)
   }else if(d>245&&t.live){
    this.scene.remove(t.live)
    if(!this.approach?.shelf.park(t.key,t.live,t.rect,true))t.live.traverse(o=>o.geometry?.dispose())
    t.live=null;t.low.visible=true;this.landChange=true
   }
  }
  this.approach?.shelf.leave(x,y)
  if(first)this.approach?.arrived(x,y)
  return Promise.all(requests)
 }
 lakes(group){
  let p=group.children.find(o=>o.name==='reflector'),other=group.children.find(o=>o.name==='massell_water')
  this.water=this.reflector(p,false)
  this.kaneWater=this.reflector(other,true)
  this.mirrors=[this.water,this.kaneWater]
  const [e,n]=other.userData.nozzle
  this.jet=new Jet(this.env.U,e,other.userData.level,-n)
  this.scene.add(this.jet)
 }
 reflector(p,kane){
  const geom=p.geometry, level=kane?p.userData.level:this.cfg.z
  const shelfInfo=kane?new V(-61,153,64):new V(0,0,48)
  const center=new V(shelfInfo.x,level,shelfInfo.y)
  geom.translate(0,-level,0);geom.rotateX(Math.PI/2)
  const shader={
   ...Reflector.ReflectorShader,
   vertexShader:`uniform mat4 textureMatrix;varying vec4 proj;varying vec3 wp;
   void main(){proj=textureMatrix*vec4(position,1.);wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
   fragmentShader:`${air}
    ${occlusion}
    /*:dec.lookup*/
    /*:end*/
    uniform sampler2D tDiffuse,shelf;
    ${kane?'':'#define HEART_POND85 1'}
    #ifdef HEART_POND85
     uniform sampler2D lobe85;
    #endif
    uniform samplerCube vicinity,earlierVicinity;
    uniform float localFade;
    uniform int secondaryView;
    uniform vec3 shelfInfo;
    uniform vec2 source;
    uniform vec4 gliding[4];
    varying vec4 proj;varying vec3 wp;
    void main(){
     vec3 v=normalize(cameraPosition-wp);
     vec2 uv=proj.xy/proj.w;
     vec2 p=wp.xz;
     float time=clockTime;
     vec2 n=vec2(fbm(p*vec2(2.,8.)+vec2(.23*time,.14*time)),fbm(p*vec2(3.,6.)-vec2(.27*time,.38*time)))-.48;
     n+=.12*vec2(sin(10.*p.x+21.*p.y+time*1.6),cos(18.*p.y+9.*p.x-time*1.9));
     /*:dec.quietWater*/
     vec2 delta=p-source;
     float dist=length(delta);
     float foam=0.;
     if(dist<12.){
      float r=dist+.13*noise(6.*p+time*.42);
      vec2 radial=delta/max(.03,dist);
      n+=radial*(.36*sin(20.1*r-time*13.35)+.165*cos(37.9*r-time*20.37))*exp(-.275*dist);
      float fizz=noise(p*57.+time*3.7);
      foam=(1.-smoothstep(.48,2.14,dist+.59*noise(7.*p+time)))*(.18+.8*fizz);
      foam*=smoothstep(.33,.55,dist);
      n+=delta*foam*(fizz-.5);
     }
     float bodyShadow=0.;
     for(int i=0;i<4;i++){
      vec4 track=gliding[i];
      vec2 local=p-track.xy;
      if(dot(local,local)>11.)continue;
      // A broken Kelvin wedge and a weak bow wave. Bend the water
      // normal, so reflected buildings, sky and birds move together.
      float fore=-dot(track.zw,local);
      float crosswise=dot(vec2(-track.w,track.z),local);
      float off=abs(crosswise);
      bodyShadow=max(bodyShadow,1.-smoothstep(.05,.286,length(vec2(fore*.54,off))));
      float l=off-.324*max(fore,0.)-.18;
      float uvWave=sin(l*56.-time*3.2+fore*1.6)*exp(-abs(l)*9.);
      float soft=smoothstep(-.32,.37,fore)*(1.-smoothstep(1.46,3.08,fore));
      vec2 tangent=vec2(-track.w,track.z)*sign(crosswise)+.324*track.zw;
      float radius=length(local*vec2(.97,1.));
      n+=.21*tangent*soft*uvWave+.056*local*sin(43.*radius-time*5.)*(1.-smoothstep(.4,1.24,radius));
     }
     /*:end*/
     vec3 normal=normalize(vec3(n.x*.13,1.,n.y*.12));
     float depth=texture2D(shelf,(p-shelfInfo.xy)/shelfInfo.z+.5).r;
     float shade=vis(wp,vec3(0.,1.,0.));
     float br=smoothstep(.0,.3,depth);
     vec2 scatter=n*vec2(.008,.042)*(.26+.74*br);
     vec3 r;
     if(secondaryView==1){
      vec3 ray=reflect(-v,normal);
      r=textureCube(vicinity,ray).rgb;
      if(localFade<1.)r=mix(textureCube(earlierVicinity,ray).rgb,r,localFade);
     }else r=texture2D(tDiffuse,uv+scatter).rgb;
     float fr=.094+.77*pow(1.-sat(dot(v,normal)),3.5);
     /*:dec.reflecting*/
     vec3 deep=mix(vec3(.009,.028,.021),vec3(.028,.049,.04),noise(p*.35));
     vec3 shelfColor=mix(vec3(.14,.108,.056),vec3(.074,.06,.031),noise(p*5.3+scatter*55.));
     deep=mix(shelfColor*(.21+.68*shade),deep,depth);
     #ifdef HEART_POND85
      vec2 bankUV85=(p+vec2(18.88,19.90))*vec2(42./1536.,42./1632.);
      vec2 root85=texture2D(lobe85,bankUV85+scatter*.024).rg;
      float reach85=1.-smoothstep(11.,33.,distance(cameraPosition,wp));
      deep=mix(deep,vec3(.271,.234,.108)*(.54+shade*.62),root85.g*1.07*reach85);
      deep*=1.-.64*root85.r;
      fr*=1.-.37*root85.r;
     #endif
     vec3 col=mix(deep,r*vec3(.87,.925,.94),fr);
     col*=(.75+.25*br)*(1.-.38*bodyShadow);
     col=mix(col,vec3(.39,.431,.436)*(.42+.67*shade),foam);
     col+=vec3(1.,.74,.39)*pow(max(0.,dot(reflect(-v,normal),sun)),1850.)*2.34*shade;
     /*:end*/
     gl_FragColor=vec4(linearPass==1?col:film(col),1.);
     #include <colorspace_fragment>
    }`
  }
  let water=new Reflector(geom,{textureWidth:this.high?1152:640,textureHeight:this.high?648:360,multisample:0,clipBias:.0008,shader})
  const source=kane?new T.Vector2(p.userData.nozzle[0],-p.userData.nozzle[1]):new T.Vector2(900,900)
  const tex=kane?'kane':'shelf'
  Object.assign(water.material.uniforms,this.env.U,{gliding:{value:Array.from({length:4},()=>new T.Vector4(800,800,1,0))},secondaryView:{value:0},source:{value:source},shelfInfo:{value:shelfInfo},shelf:{value:image('assets/habitat/'+tex+'.png',false,false,1)}})
  if(!kane)water.material.uniforms.lobe85={value:image('assets/habitat/lily85.png',false,false,2)}
  water.rotation.x=-Math.PI/2;water.position.y=level;water.userData.noShadow=true
  const region=water.area=new LakeArea(water)
  const refresh=water.onBeforeRender
  water.onBeforeRender=(...args)=>{
   const cam=args[2].position
   const far=cam.distanceTo(center)>129||cam.y<level+.014
   water.material.uniforms.secondaryView.value=(far||this.forest.secondary.visible)?1:0
   if(far||this.forest.secondary.visible)return
   const view=region.view(args[2])
   if(!view){water.material.uniforms.secondaryView.value=1;return}
   args[2]=view
   this.reflected(()=>refresh.call(water,...args))
  }
  this.scene.add(water);return water
 }
}

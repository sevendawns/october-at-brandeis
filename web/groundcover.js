import {LawnWindow} from './lawnwindow.js'
import {random,plant} from './groundplots.js'
import {blades,survey} from './turf.js'
import {Duff} from './duff.js'
import * as T from 'three'
import {air,image,occlusion,output,meadowBand,relief,grounding} from './light.js'
import {ambientCube} from './volume.js'
const vtx=/*glsl*/`
 ${ambientCube}
 ${meadowBand}
 /*:dec.coverHeader*/
 /*:end*/
 attribute vec4 anchor,form;
 #ifdef SWARD
   attribute vec2 tiller;
   ${survey}
    uniform sampler2D turfGrade;
    float vergeHash(vec2 q){vec3 p=fract(vec3(q.xyx)*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
   float vergeNoise(vec2 q){
    vec2 i=floor(q),p=fract(q);p=p*p*(3.-2.*p);
    return mix(mix(vergeHash(i),vergeHash(i+vec2(1,0)),p.x),mix(vergeHash(i+vec2(0,1)),vergeHash(i+1.),p.x),p.y);
   }

   uniform highp sampler2DArray loamLayers;
  varying vec2 leafFoot;
  varying vec3 bedNormal;
 #endif
 varying vec2 Q;
 #ifdef BLADE
  varying float straw;
 #endif
 varying vec3 P,N,amb,variation;
 uniform float clockTime;
 uniform float coverDistance;
 void main(){
  vec2 slope=form.xy;
  float phase=form.z;
  float a=form.w;
  vec2 e=vec2(cos(a),sin(a));
  mat2 rotate=mat2(e,vec2(-e.y,e.x));
  vec3 ctr=anchor.xyz;
  /*:dec.coverAnchor*/
  /*:end*/
  float range=length(cameraPosition-ctr);
  float farClip=coverDistance;
  #ifdef BLADE
   straw=fescue(ctr.xz);
   farClip+=straw*9.;
  #endif
  float detail=1.-smoothstep(.67*farClip,farClip,range);
  float scale=anchor.w*detail;
  if(detail<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
  vec3 v=position*scale;
  Q=uv;
  #ifdef BLADE
   float t=clockTime*1.52;
   float drift=.14*sin(t*1.24-ctr.x*.84+ctr.z*.61)+.085*sin(t*2.1+ctr.z*1.72+phase);
   float shape=fract(sin(phase*77.+uv.x*312.)*291.33);
   #ifdef SWARD
     // Each seed emits a handful of three-leaf rosettes. Pigment keys
     // stay independent while displacement stays rooted to that node.
     vec2 roll=fract(vec2(phase*7.51,phase*13.143)+tiller)-.5;
     float span=.171*min(1.,anchor.w*15.4+.531);
     vec2 toe=rotate*roll*span;
     float vigor=fract(phase*7.231+tiller.x*.416+tiller.y);
     float extension=.731+.473*vigor+.11*shape;
     float bladeWidth=.826+.31*fract(phase*83.31+uv.x*19.);
      vec4 conditions=growthAt(loamLayers,ctr.xz);
      float influence=yardWeight(ctr.xz);
      // Shorter and patchier in cuts and under the understorey. A few
      // escaped outer leaves are left beside the trimmed area.
      float thinning=smoothstep(.06,.91,conditions.z)*(.53+.47*conditions.x);
      float clumpFate=smoothstep(.43,.957,fract(phase*41.+tiller.y));
      float survival=1.-influence*thinning*(.49+.521*clumpFate);
      float lengthScale=1.077+.141*conditions.x+.291*(.45-conditions.y);
      extension*=mix(1.,lengthScale,influence)*survival;
      bladeWidth*=mix(1.,survival,.654);
      // Trim the mowing strip where the reconstructed centimetre
      // position of this rosette reaches the path. Independent of the eye.
      vec2 foot=ctr.xz+toe;
      vec2 driftUV=vec2(vergeNoise(foot*4.47),vergeNoise(foot.yx*3.31));
      vec2 uvLand=tileUV(foot+(driftUV-.5)*.174);
      vec2 path=textureLod(turfGrade,uvLand,0.).xy;
      float border=1.-smoothstep(.161,.526,max(path.x,path.y));
      if(border<.051){gl_Position=vec4(3.,3.,3.,1.);return;}
      // A clipped central blade and more open, arching old leaves.
      // A single pass leaves a few taller tips.
      float cut=.732+.197*smoothstep(.653,.933,fract(phase*14.73+tiller.x));
      float flex=.763+.274*fract(phase*73.83+tiller.y*.76);
      extension*=cut*border;
      bladeWidth*=flex*border;
      drift*=.712;
     v.y*=extension;
     vec2 lean=vec2(.044+drift,.047+.38*drift);
     v.xz=toe+rotate*v.xz*bladeWidth+lean*v.y*uv.y;
    leafFoot=ctr.xz+toe;
    bedNormal=normalize(vec3(-slope.x,1.,-slope.y));
    vec2 aNormal=rotate*normal.xz*extension;
    float yNormal=normal.y*bladeWidth-dot(lean,aNormal)*uv.y*1.34;
    N=normalize(vec3(aNormal.x-yNormal*slope.x,yNormal,aNormal.y-yNormal*slope.y));
   #else
   v.y*=.58+.92*shape;
   // Independently scatter the individual stem roots, preserving connected vertices.
   vec2 seed=vec2(phase+.37*uv.x,phase*17.6-uv.x);
   v.xz+=scale*1.91*(fract(sin(seed*53.42)*1917.211)-.5);
   #ifdef SWARD
    leafFoot=ctr.xz+rotate*(scale*1.91*(fract(sin(seed*53.42)*1917.211)-.5)*(.78+.57*fract(phase*83.31)+.14*shape));
    bedNormal=normalize(vec3(-slope.x,1.,-slope.y));
   #endif
   v.xz=rotate*(v.xz*(.78+.57*fract(phase*83.31)+.14*shape))+vec2(drift*v.y*uv.y,.29*drift*v.y);
   // Tall October-coloured stands trail east, moving as a wave over
   // the slope. Root radius stays centimetric on the narrow curb.
   v.xz*=1.+straw*.87;
   v.y*=1.+straw*10.7;
   v.xz+=straw*v.y*uv.y*vec2(.49+drift+.12*sin(ctr.x*.98-t),-.24+.17*sin(ctr.z*.64-t*.89));
   N=normalize(vec3(rotate*normal.xz,.009).xzy+vec3(0.,max(.34,normal.y),0.));
   #endif
   variation=vec3(phase,uv.y,uv.x);
  #else
   #ifdef WATER_LEAF
    ctr.x+=.032*sin(clockTime*.27+phase*81.);
    ctr.z+=.044*cos(clockTime*.38+ctr.x*.72);
    ctr.y+=.00065+.00021*sin(clockTime*1.86+ctr.x*2.3+ctr.z*.94);
   #endif
   float curl=fract(phase*314.33);
   float twist=fract(phase*183.9)-.5;
   #ifdef SWARD
    leafFoot=ctr.xz+rotate*(scale*1.91*(fract(sin(seed*53.42)*1917.211)-.5)*(.78+.57*fract(phase*83.31)+.14*shape));
    bedNormal=normalize(vec3(-slope.x,1.,-slope.y));
   #endif
   v.xz=rotate*(v.xz*vec2(.904+.22*fract(phase*27.),1.));
   float index=floor(phase*63.999);
   vec2 xy=vec2(mod(index,8.),floor(index*.125));
   Q=(clamp(uv,vec2(.009),vec2(.991))+xy)*.125;
   #ifdef CONTACT
    v.xz+=vec2(.011,-.006);
    v.y=.0012;
   #else
    #ifdef WATER_LEAF
     v.y*=.062;
    #else
     v.y*=.28+curl*.89;
     v.y+=.0025+.0016*phase+max(.0,twist*(uv.x-.5)*(uv.y-.5))*.29*scale;
    #endif
   #endif
   vec2 n=rotate*normal.xz-slope;
   N=normalize(vec3(n.x,normal.y,n.y));
   variation=vec3(fract(phase*424.1),uv.x,uv.y);
  #endif
  v.y+=dot(slope,v.xz);
  P=ctr+v;
  #ifndef CONTACT
   amb=probe(ctr,ctr.y,normalize(vec3(-slope.x,1.,-slope.y)));
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const frag=/*glsl*/`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 ${occlusion}
 ${relief}
 ${grounding}
 ${blades}
 varying vec2 Q;
 #ifdef BLADE
  varying float straw;
 #endif
 varying vec3 P,N,amb,variation;
 uniform sampler2D leaves,dry;
 uniform float enableProbes;
 void main(){
  #ifdef CONTACT
   float a=texture2D(leaves,Q,.86).a;
   gl_FragColor=vec4(.018,.009,.004,a*.51);
  #else
   float alpha=1.;
   vec3 n=normalize(N);
   float visibility=vis(P,n);
   vec3 c;
   float sunStrength;
   vec3 v=normalize(cameraPosition-P);
   #ifdef BLADE
    #ifdef SWARD
     c=hueAt(leafFoot,variation);
     sunStrength=grassFlux(n,v,variation.y);
     visibility=vis(P,normalize(bedNormal));
    #else
    float f=variation.x;
    float blade=variation.y;
    c=mix(vec3(.064,.092,.018),vec3(.166,.214,.055),variation.z);
    c*=mix(.47,1.25,blade);
    c=mix(c,vec3(.31,.19,.052),smoothstep(.78,1.,f)*.91);
    c*=.72+.5*fract(f*38.);
    c=mix(c,mix(vec3(.122,.117,.032),vec3(.477,.368,.156),.22*variation.z+.73*blade)*(.72+.48*fract(f*83.)),straw);
    sunStrength=.092+straw*.088+.52*sat(dot(n,sun))+.32*pow(sat(dot(-v,sun)),3.);
    #endif
   #else
    vec4 mark=texture2D(leaves,Q,-.35);
    vec3 nerve=texture2D(dry,Q).rgb;
    n=mappedRelief(n,P,Q,(nerve.rg-.5)*vec2(1.36,-1.36));
    alpha=mark.a;
    if(alpha<.25)discard;
    c=mark.rgb*(.58+.75*variation.x);
    c*=.89+.11*noise(P.xz*82.);
    sunStrength=max(0.,dot(sun,n));
    #ifdef WATER_LEAF
     c*=.89;
    #endif
   #endif
   /*:dec.grass*/
   vec3 direct=c*vec3(2.95,2.28,1.53)*sunStrength*visibility;
   vec3 scattered=amb;
   #ifdef SWARD
    if(viewMode!=3&&enableProbes>.1)scattered=overGrass(leafFoot,variation.y,amb);
   #elif defined(ROOT_LIGHT)
    if(viewMode!=3&&enableProbes>.1){
     vec4 foot=rootLight(P.xz);
     #ifdef BLADE
      float edge=.84-.34*variation.y;
     #else
      float edge=.965;
     #endif
     scattered=mix(amb,foot.rgb,foot.a*edge);
    }
   #endif
   vec3 indirect=c*((viewMode==3||enableProbes<.1)?vec3(.319,.417,.593):scattered);
   /*:end*/
   vec3 col=direct+indirect;
   if(viewMode==1)col=indirect;
   if(viewMode==2)col=direct;
   if(viewMode==4)col=scattered;
   if(viewMode==5)col=vec3(visibility);
   ${output}
   gl_FragColor.a=smoothstep(.24,.73,alpha);
  #endif
 }`
// Cool-season lawn. The three leaves at a node share their basal sheath,
// but differ in age, spread, flank curvature and the height of the cut.
// Local +X is the direction of bending. Tangents follow the leaf twist.
function tillers(nodes){
 const p=[],n=[],uv=[],roots=[],indices=[]
 const rng=random(529048)
 for(let j=0;j<nodes;j++){
  const key=[rng(),rng()]
  const heading=2.399963*j+.94*rng()
  const reach=.931+.27*rng()
  const turn=rng()>.5?1:-1
  for(let blade=0;blade<3;blade++){
   const a=heading+turn*(2.306*blade+.55*rng())
   const opening=[.031,.126,.241][blade]+.084*rng()
   const arch=[.093,.246,.464][blade]+.137*rng()
   const length=reach*([1.16,1.06,.86][blade]+.23*(rng()-.5))
   const trimmed=rng()<[.76,.62,.36][blade]
   const cut=trimmed?.686+rng()*.263:1.
   const swing=(rng()-.5)*.208
   const torsion=(rng()-.5)*2.129
   const width=.023+rng()*.021
   const dx=Math.cos(a),dz=Math.sin(a)
   const tone=rng(),start=p.length/3
   for(let step=0;step<=3;step++){
    const t=step*cut/3
    const h=length*t*(1.-.756*arch*t)
    const forward=opening*t+arch*t*t
    const sideways=swing*t*t
    const w=width*(1.-.12*t-.756*t*t*t)
    const spike=step===3&&!trimmed
    const rot=a+torsion*t,ux=-Math.sin(rot),uz=Math.cos(rot)
    const up=length*(1.-1.512*arch*t)
    const across=opening+2.*arch*t
    const pull=2.*swing*t
    const ny=across*Math.cos(torsion*t)+pull*Math.sin(torsion*t)
    const s=start+2*step
    for(const side of spike?[0]:[-1,1]){
     const x=forward*dx-sideways*dz+w*side*ux
     const z=forward*dz+sideways*dx+w*side*uz
     p.push(x,h-.061+(step===3?.144*w*side:0),z)
     const nx=-uz*up+.146*side*ux,nz=ux*up+.146*side*uz
     const d=Math.hypot(nx,ny,nz)
     n.push(nx/d,ny/d,nz/d)
     uv.push(tone,t);roots.push(...key)
    }
    if(step)indices.push(s-2,s-1,s)
    if(step&&!spike)indices.push(s-1,s+1,s)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('tiller',new T.Float32BufferAttribute(roots,2))
 g.setIndex(indices)
 return g
}
function baseMesh(blade){
 const p=[],n=[],uv=[],i=[]
 if(blade){
  let r=random(1561183)
  for(let k=0;k<12;k++){
   const a=r()*6.28,dx=Math.cos(a),dy=Math.sin(a)
   const x=(r()-.5)*.86,z=(r()-.5)*.86
   let tip=.46+r()*.82,travel=r()*.57+.19,w=.025+.038*r(),tone=r()
   for(let h=0;h<3;h++){
    const t=h*.5
    const sweep=t*t*travel+.21*t
    let off=w*(1.-t*.956)
    let v=p.length/3
    for(let side of [-1,1]){
     p.push(x+sweep*dx-dy*side*off,(t*(1.-.29*t)*tip-.07),z+sweep*dy+dx*side*off)
     n.push(-dx,.52+.36*t,-dy)
     uv.push(tone,t)
    }
    if(h)i.push(v-2,v-1,v,v-1,v+1,v)
   }
  }
 }else{
  for(let y=0;y<3;y++)for(let x=0;x<3;x++){
   let a=x*.5,b=y*.5
   p.push(a-.5,.08*Math.abs(a-.5)+.086*Math.abs(b-.5)+.023*(a-.5)*(b-.5),b-.5)
   n.push((1-x)*.19,1,(1-y)*.14);uv.push(a,b)
   let k=3*y+x
   if(x>0&&y>0)i.push(k-4,k-1,k-3,k-3,k-1,k)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(i)
 return g
}
async function decode(key){
 const res=await fetch('assets/habitat/'+key+'.gz')
 if(!res.ok)throw Error(key+' 缺少地被')
 return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
export class Cover{
 constructor(world,index,points,kane,beds=null){
  this.world=world;this.index=index;this.cache=new Map();this.loaded=new Map()
  this.grassWindow=new URLSearchParams(location.search).has('fulllawn')?null:new LawnWindow()
  // Loose belongings press living grass down. Keep every seed and
  // rosette; no per-frame shader work and the surrounding turf still moves.
  this.pressed=[]
  world.objects.metalOctober.traverse(o=>{
   if(o.userData.lawn&&o.userData.contacts)this.pressed.push(...o.userData.contacts)
  })
  this.workerOff=typeof Worker==='undefined'||new URLSearchParams(location.search).has('localplots')
  this.stats={batches:0,plots:0,compute:0,slowest:0,canceled:0,issue:null}
  this.sent=new Set();this.pendingPlots=new Map();this.epoch=this.serial=0
  this.planes=[baseMesh(false),baseMesh(true)]
  this.last=new T.Vector2(5000,5000)
  const atlas=image('assets/trees/fallen.webp',true,false,4)
  const veins=image('assets/trees/dry.jpg',false,false,4)
  const material=(defines,distance,shade=false)=>new T.ShaderMaterial({
    uniforms:{...world.env.U,rootMap:world.env.rootMap||{value:null},leaves:{value:atlas},dry:{value:veins},coverDistance:{value:distance}},
    vertexShader:vtx,fragmentShader:frag,defines:world.env.rootMap&&!shade&&!defines.WATER_LEAF&&!defines.GARDEN_MAP?{...defines,ROOT_LIGHT:1}:defines,side:T.DoubleSide,
    transparent:shade,depthWrite:!shade,forceSinglePass:true,
    alphaToCoverage:!shade&&!defines.BLADE})
  this.materials=[material({},33),material({BLADE:1},19),material({CONTACT:1},33,true),material({WATER_LEAF:1},47)]
  this.meadows=new Map()
  if(world.env.lawnStudy){
   const floor=world.env.material('terrain','t25').uniforms
   this.grain=tillers(8)
   this.sward=material({...world.env.lawnStudy,BLADE:1,SWARD:1,SOFT_PENUMBRA:1},19)
   Object.assign(this.sward.uniforms,{albedo:floor.albedo,fieldTex:floor.fieldTex,turfLight:floor.lightmap,loamLayers:floor.loamLayers||{value:null},turfGrade:floor.mask,verge:floor.contactTex,fines:floor.chaff,organicSoil:floor.mulch,coverDistance:this.materials[1].uniforms.coverDistance})
   for(const [key,garden]of world.env.fieldsNear){
    const u=world.env.material('terrain',key).uniforms
    const stack=garden.extra?.length
    const defines={TURF_ECOLOGY:1,GARDEN_MAP:1,COURT_LOAM:1,BLADE:1,SWARD:1,SOFT_PENUMBRA:1}
    if(stack)defines.YARD_STACK=stack
    const field=material(defines,19)
    if(stack)field.uniforms.yardExtra=u.yardExtra
    const [a,b,c,d]=world.tiles.get(key).rect
    Object.assign(field.uniforms,{
     albedo:u.albedo,fieldTex:u.fieldTex,turfLight:u.lightmap,loamLayers:u.loamLayers,
     turfGrade:u.mask,verge:u.contactTex,fines:u.chaff,organicSoil:u.mulch,
     coverDistance:this.materials[1].uniforms.coverDistance,yardPlan:u.yardPlan,
     yardOrigin:{value:new T.Vector2((a+c)*.5,-(b+d)*.5)}
    })
    this.meadows.set(key,{field,plan:stack?[garden.at,...garden.extra]:garden.at})
   }
  }
  if(beds)this.folds=new Duff(world,beds,atlas,veins,this.materials[0].uniforms.coverDistance)
  const r=random(2016),floats=[],orient=[]
  for(const [x,y] of points){
   floats.push(x,world.cfg.z,-y,.091+r()*.127)
   orient.push(0,0,r(),r()*6.283)
  }
  this.floating=this.cluster(3,floats,orient,0,0,29)
  const base=[],swirl=[]
  for(const [x,y] of kane){
   base.push(x,world.kaneWater.position.y,-y,.086+r()*.121)
   swirl.push(0,0,r(),r()*6.283)
  }
  this.kane=this.cluster(3,base,swirl,-61,-153,42)
 }
 cluster(type,anchor,form,x,y,radius=12,alt=null){
  const g=new T.InstancedBufferGeometry(),base=alt||this.planes[+!!(type===1)]
  g.setIndex(base.index.clone())
  for(const key of ['position','uv','normal'])g.setAttribute(key,base.getAttribute(key).clone())
  if(base.hasAttribute('tiller'))g.setAttribute('tiller',base.getAttribute('tiller').clone())
  g.instanceCount=anchor.length/4
  g.setAttribute('anchor',new T.InstancedBufferAttribute(anchor instanceof Float32Array?anchor:new Float32Array(anchor),4))
  g.setAttribute('form',new T.InstancedBufferAttribute(form instanceof Float32Array?form:new Float32Array(form),4))
  g.boundingSphere=new T.Sphere(new T.Vector3(x,type===3?anchor[1]:this.world.get(x,y),-y),radius)
  if(type===1)this.grassWindow?.add(g,x,y)
  if(anchor.canvas){
   g.userData.canvas=anchor.canvas
   if(this.cleared)this.seasonalGrass(g,true)
  }
  const batch=new T.Mesh(g,this.materials[type])
  batch.userData.noShadow=true;batch.userData.groundcover=true
  batch.name=['Maple • dry','Grass','Contact','Maple • water'][type]
  if(!this.detail){this.detail=new T.Group();this.world.scene.add(this.detail)}
  this.detail.add(batch)
  if(type===0){
   const sh=new T.Mesh(g,this.materials[2])
   sh.userData.noShadow=true;sh.userData.groundcover=true
   sh.renderOrder=-3;sh.name='Leaf undersides'
   batch.add(sh)
  }
  return batch
 }
 setupWorker(){
  if(this.worker||this.workerOff)return
  const W=this.world
  try{
   const worker=this.worker=new Worker(new URL('planting.js',import.meta.url),{type:'module'})
   worker.onerror=e=>{e.preventDefault();this.fallback(e.message||'Module worker could not start')}
   worker.onmessage=({data:{id,result,ms}})=>{
    const next=this.pendingPlots.get(id)
    if(!next)return
    this.pendingPlots.delete(id)
    this.stats.batches++;this.stats.plots+=result.length;this.stats.compute+=ms
    this.stats.slowest=Math.max(ms,this.stats.slowest)
    next(result)
   }
   const {shore,kane,fellows,ledge,eastface,padIndex}=W
   const tiles=new Map()
   for(const [key,{data,step,rect,w,h}] of W.tiles)tiles.set(key,{data,step,rect,w,h})
   worker.postMessage({world:{tiles,shore,kane,fellows,ledge,eastface,padIndex},index:this.index})
  }catch(e){this.fallback(String(e))}
 }
 fallback(issue){
  this.stats.issue=issue;this.workerOff=true
  this.worker?.terminate();this.worker=null
  for(const done of this.pendingPlots.values())done(null)
  this.pendingPlots.clear();this.sent.clear()
 }
 dispatch(plots,high,extra=null){
  this.setupWorker()
  if(!this.worker)return null
  const remove=[],add=[]
  for(const k of this.sent)if(!this.cache.has(k)&&!extra?.has(k)){
   remove.push(k);this.sent.delete(k)
  }
  for(const [k,buf] of this.cache)if(!this.sent.has(k)&&buf instanceof Uint8Array){
   this.sent.add(k);add.push([k,buf])
  }
  if(extra)for(const [k,buf]of extra)if(!this.sent.has(k)){this.sent.add(k);add.push([k,buf])}
  const id=++this.serial
  return new Promise(resolve=>{
   this.pendingPlots.set(id,resolve)
   try{this.worker.postMessage({id,plots,add,remove,high,folds:!!this.folds,sward:!!this.sward})}
   catch(e){this.fallback(String(e))}
  })
 }
 // An October canvas item compresses a handful of blades in a streamed
 // plot. The culling window owns the authoritative rows when present.
 seasonalGrass(g,clear){
  const pins=g.userData.canvas
  if(!pins)return
  const packet=this.grassWindow?.live.get(g)
  const a=packet?.source||g.attributes.anchor.array
  if(clear){
   for(let i=pins.length-3;i>=0;i-=3)a[pins[i]]=pins[i+1]
  }else for(let i=0;i<pins.length;i+=3)a[pins[i]]=pins[i+2]
  if(packet)packet.savedN=0
  else g.attributes.anchor.needsUpdate=true
 }
 liftCanvas(clear){
  this.cleared=clear
  this.detail.traverse(o=>{
   if(o.geometry?.userData.canvas)this.seasonalGrass(o.geometry,clear)
  })
 }
 make(k,ii,jj,type,data){
  const survey=type&&this.meadows.get(k)
  const {x0,y0,yard,arrays:[anchors,features,oldAnchors,oldFeatures]}=data
  if(type)for(const print of this.pressed){
   const [x,y,z,dx,dn,theta,h,w]=print
   if(x<x0-.66||y<y0-.66||x>x0+12.66||y>y0+10.66)continue
   const c=Math.cos(theta),s=Math.sin(theta)
   for(const a of [anchors,oldAnchors])for(let i=0;i<a.length;i+=4){
    const u=a[i]-x,v=-a[i+2]-y
    if(Math.abs(u)>.65||Math.abs(v)>.65)continue
    const along=Math.abs(c*u+s*v),across=Math.abs(c*v-s*u)
    const lip=Math.max(along-.75*h,across-.75*w)
    if(lip>.186)continue
    const f=Math.max(0,Math.min(1,(lip-.101)/.085))
    const before=a[i+3]
    a[i+3]*=.026+.974*f*f*(3.-2.*f)
    const pins=a.canvas??=[]
    pins.push(i+3,before,a[i+3])
   }
  }
  const alt=yard?this.grain:null
  const batch=anchors.length?this.cluster(type,anchors,features,x0+6,y0+5,12,alt):null
  if(batch&&yard)batch.material=survey?.field||this.sward
  if(oldAnchors.length){
   const old=this.cluster(1,oldAnchors,oldFeatures,x0+6,y0+5)
   if(!batch)return old
   batch.add(old)
  }
  const dry=!type&&k==='t25'?this.folds?.cluster(ii,jj,x0+6,y0+5):null
  if(dry)(batch||this.detail).add(dry)
  return batch||dry||null
 }
 update(x,y,force=false){
  const high=this.world.high
  if(!force&&this.high===high&&Math.hypot(this.last.x-x,this.last.y-y)<2.1)return this.pending
  if(this.pending&&this.last.x===x&&this.last.y===y&&this.high===high)return this.pending
  this.last.set(x,y);this.high=high
  const epoch=++this.epoch
  this.pending=this.fill(x,y,epoch).finally(()=>{if(epoch===this.epoch)this.pending=null})
  return this.pending
 }
 grassView(camera){
  this.grassWindow?.view(camera,this.materials[1].uniforms.coverDistance.value)
 }
 releasePlot(id,o){
  this.loaded.delete(id)
  if(!o)return
  this.detail.remove(o)
  const retired=new Set()
  o.traverse(m=>retired.add(m.geometry))
  for(const g of retired){this.grassWindow?.remove(g);g.dispose()}
 }
 // Predict the exact same plots as a subsequent visit. The data remain
 // plain arrays in one private slot. Never retire the visible lawn to
 // make room for a guess.
 forecast(target,limit){
  const {x,y}=target,hi=this.world.high
  if(this.workerOff)return
  const next=this.prediction={target,hi,x,y,cache:new Map()}
  const prepare=async()=>{
   if(this.prediction!==next)return
   const {plots,labels,keys}=this.layout(x,y,hi,true)
   let bytes=0
   for(const k of keys)bytes+=4*this.index[k].w*this.index[k].h
   if(bytes>limit)return
   await Promise.all(keys.map(async k=>{
    let buf=this.cache.get(k)
    if(buf instanceof Promise){await buf;buf=this.cache.get(k)}
    if(!(buf instanceof Uint8Array))buf=await decode(k)
    next.cache.set(k,buf)
   }))
   if(this.prediction!==next||this.world.high!==hi)return
   const rows=await this.dispatch(plots,hi,next.cache)
   if(this.prediction!==next||this.world.high!==hi||!rows)return
   for(const row of rows)for(const a of row.arrays)bytes+=a.byteLength
   if(bytes>limit)return
   next.rows=new Map(labels.map((id,j)=>[id,rows[j]]))
   next.bytes=bytes
   this.world.approach.note('grass',[target.id,bytes,labels.length])
  }
  this.predicted=(this.predicted||Promise.resolve()).then(prepare).catch(e=>this.world.approach.issue(e))
 }
 finishIntent(target){
  const p=this.prediction
  if(p?.target!==target)return
  this.prediction=null
  if(!this.worker)return
  const remove=[]
  for(const k of p.cache.keys())if(!this.cache.has(k)&&this.sent.delete(k))remove.push(k)
  if(remove.length){
   try{this.worker.postMessage({id:-1,plots:[],add:[],remove,high:this.world.high})}
   catch(e){this.fallback(String(e))}
  }
 }
 layout(x,y,hi,preview=false){
  const leaf=hi?33:24,grass=hi?16:11,keys=[],plots=[],labels=[],needed=new Set()
  const replaceGrass=this.plantedHigh!==hi
  for(const [k,t] of this.world.tiles){
   let r=t.rect
   const dist=Math.hypot(Math.max(0,r[0]-x,x-r[2]),Math.max(0,r[1]-y,y-r[3]))
   if(dist>77){if(!preview)this.cache.delete(k);continue}
   if(dist>leaf+14)continue
   keys.push(k)
   const ii=Math.floor((x-r[0])/12),jj=Math.floor((y-r[1])/10)
   for(let j=Math.max(0,jj-5);j<=Math.min(jj+5,15);j++)
    for(let i=Math.max(0,ii-4);i<=Math.min(ii+4,15);i++){
     const d=Math.hypot(r[0]+12*i+6-x,r[1]+10*j+5-y)
     for(let t=0;t<2;t++){
      const long=t&&k==='t33'&&r[0]+12*i<220&&r[0]+12*i>112&&r[1]+10*j< -279
      if(d>(t?grass:leaf)+(long?20.:10.))continue
      const label=k+'.'+i+'.'+j+'.'+t;needed.add(label)
      if(!preview&&this.loaded.has(label)&&!(t&&replaceGrass))continue
      labels.push(label);plots.push([k,i,j,t,this.meadows.get(k)?.plan])
     }
    }
  }
  return {keys,plots,labels,needed,leaf,grass,replaceGrass}
 }
 async fill(x,y,epoch){
  const hi=this.world.high,jobs=[]
  const {plots,labels,keys,needed,leaf,grass,replaceGrass}=this.layout(x,y,hi)
  this.materials[0].uniforms.coverDistance.value=leaf;this.materials[2].uniforms.coverDistance.value=leaf
  this.materials[1].uniforms.coverDistance.value=grass
  const p=this.prediction
  const warm=p&&p.x===x&&p.y===y&&p.hi===hi?p:null
  const prebuilt=warm?.rows&&labels.every(k=>warm.rows.has(k))?labels.map(k=>warm.rows.get(k)):null
  if(prebuilt)this.world.approach.stats.plots+=labels.length
  for(const k of keys){
   const reused=warm?.cache.get(k)
   if(reused&&!this.cache.has(k))this.cache.set(k,reused)
   if(!this.cache.has(k)){
    const job=decode(k).then(data=>{
     if(this.cache.get(k)===job)this.cache.set(k,data)
    })
    this.cache.set(k,job)
   }
   let buf=this.cache.get(k)
   if(buf instanceof Promise)jobs.push(buf)
  }
  for(const [id,o]of this.loaded)if(!needed.has(id))this.releasePlot(id,o)
  if(jobs.length)await Promise.all(jobs)
  if(!plots.length||epoch!==this.epoch)return
  const rows=prebuilt||await this.dispatch(plots,hi)
  if(epoch!==this.epoch){this.stats.canceled++;return}
  // Install the entire ordered set together. A late completion after
  // another jump cannot attach even one tuft to the wrong destination.
  for(let n=0;n<plots.length;n++){
   const [k,i,j,t,plan]=plots[n]
   const data=rows?rows[n]:plant(this.world,this.index[k],this.cache.get(k),k,i,j,t,plan,!!this.sward,!!this.folds)
   const key=labels[n],batch=this.make(k,i,j,t,data)
   if(t&&replaceGrass&&this.loaded.has(key))this.releasePlot(key,this.loaded.get(key))
   this.loaded.set(key,batch)
  }
  this.plantedHigh=hi
 }
}

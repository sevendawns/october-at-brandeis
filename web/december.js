// Lazy winter pipeline. No October texture, probe or vertex buffer is
// unbound during I/O. The old season keeps drawing until commit().
import * as T from 'three'
import * as light from './nocturne.js'
import {enable as withGroundSnow} from './snowpack.js'
import {shelter} from './shelter.js'
import {Display} from './display.js'
import {readStar,hangStar} from './pondstar.js'
import {readEntrance,fitLights} from './winter_lights.js'
import {OutdoorSeason} from './outdoor.js'
import {Flurries,plate,blend} from './flurry.js'
const val=value=>({value})
const now=()=>performance.now()
const next=()=>new Promise(done=>requestAnimationFrame(done))
const chunk={
 ...light,shrubVertex:'',shrubFlag:'',blank:'',coverHeader:'',coverAnchor:'',foldAnchor:'',flurry:'',falling:'',
 spread:'float spread=max(.51/span,unit*3.16);',
 moonSpread:'float rad=max(min(.775,.0241*br)/span,unit*(span<22.?narrow:1.28));',
 moonLeaf:'float rad=max(u*.998,min(.426,.0241*br)/detailStep.y);',
 moonAverage:'if(accept>0.)avg=leafDisc(s.xy,min(.429,.0241*clamp(rel,3.,52.))/detailStep.y);',
 lighting:light.lookup+light.localFlux,
 thinLighting:'#define THIN_MAT\n'+light.lookup+light.localFlux,
 quietWater:'n*=.76;',
 localGlass:`
  vec3 baseLight=mix(vec3(.009,.013,.018),skyLight(rd),smoothstep(.011,.267,rd.y));
  env=mix(baseLight,env,.91);`,
 singleGlass:'diffuse=env*vec3(.751,.837,.886)+vec3(.0013,.0017,.0021);',
 enamel:'vec3 sheen=mix(vec3(.009,.012,.019),skyLight(rc),smoothstep(-.17,.46,rc.y));',
 chips:'vec3 direct=(c*(1.-F)+d*g*F)*(lunarBeam*lightChannels.y*nl*visSun+lowFlux);',
 // A negative first tint marks a persistent dry leaf group. Keep the
 // attachment point of every blade. The shadow and the five LOD lists
 // receive exactly the same tests, before camera-dependent coverage.
 sparse:`
  if(instanceColor.r<0.){
   #ifdef PHENOLOGY
    extent*=.713;
   #else
    extent*=.348;
   #endif
  }`,
 deciduous:`
  if(instanceColor.r<0.&&ageBand.x>.191)gl_Position=vec4(-2.,-2.,-2.,1.);`,
 leafColour:' F=abs(instanceColor);',
 needleDebug:'if(viewMode==4)col=limbSky(P,n);'
}
function variant(s,parts){
 return s.replace(/\/\*:dec\.(\w+)\*\/[\s\S]*?\/\*:end\*\//g,(_,key)=>{
  if(typeof parts[key]!=='string')throw Error('缺少十二月光照层 '+key)
  return parts[key]+'\n'
 })
}
async function request(file){
 const response=await fetch('assets/winter/'+file)
 if(!response.ok)throw Error('无法读取 '+file)
 return response
}
function inflate(){
 if(!globalThis.Worker)return request('field.bin').then(async r=>({
  data:await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}))
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./night_data.js',import.meta.url))
  const fail=message=>{worker.terminate();reject(Error(message||'夜间资源无法解包'))}
  worker.onmessage=({data:v})=>{
   worker.terminate()
   if(v.error)reject(Error(v.error))
   else resolve(v)
  }
  worker.onerror=e=>fail(e.message)
  worker.onmessageerror=()=>fail()
 })
}
async function loadField(f){
 const [meta,pack,star,entrance]=await Promise.all([
  request('climate.json').then(r=>r.json()),inflate(),readStar(request),readEntrance(request)
 ])
 const {data}=pack
 const pixels=meta.z*1024*1024*4,lamps=meta.rows*1024*16
 if(meta.version!==3||meta.trees!==f.trees.length||data.byteLength!==meta.bytes||
    pixels+lamps+meta.display.bytes+meta.trees+meta.tipBytes!==meta.bytes)throw Error('冬季光照与测点不匹配')
 const sheet=new T.DataArrayTexture(new Uint8Array(data,0,pixels),1024,1024,meta.z)
 sheet.minFilter=sheet.magFilter=T.LinearFilter
 const table=new T.DataTexture(new Float32Array(data,pixels,lamps/4),1024,meta.rows,T.RGBAFormat,T.FloatType)
 const gears=new Uint8Array(data,pixels+lamps,meta.display.bytes)
 const trees=new Uint8Array(data,pixels+lamps+meta.display.bytes,meta.trees)
 const tips=new Uint8Array(data,trees.byteOffset+meta.trees,meta.tipBytes)
 const winter=fitLights([star,entrance],meta,sheet,table)
 for(const t of [sheet,table]){t.generateMipmaps=false;t.needsUpdate=true}
 return {meta:winter,sheet,table,trees,gears,tips,star,supply:{ms:pack.ms,bytes:pack.bytes}}
}

// Loose reading items come indoors. Benches, parking and every bicycle
// remain. If the visitor is standing in the former pack footprint on
// return, restore that group only after they have walked clear.
class Belongings {
 constructor(world,state){
  this.w=world;this.s=state
  this.items=[]
  this.prints=[]
  this.floor=world.bodies.find(b=>b.id==='Belongings.Shapiro.Lawn.Pack')
  world.objects.metalOctober.traverse(o=>{
   const id=o.userData.id
   if(!id)return
   if(id==='Shapiro.Lawn')this.lawn=o
   if(['Kane.Reader','Shapiro.Books','Usdan.Reader'].includes(id))this.items.push(o)
   if(o.userData.contacts?.length)this.prints.push(o)
  })
  if(!this.lawn||!this.floor||this.items.length!==3)throw Error('陈设清单与十月测点不符')
 }
 clear(on){
  const b=this.floor
  b.stored=on;this.lawn.visible=!on
  const feet=this.w.neighbours.staticFeet
  feet.clear()
  for(const group of this.prints)if(group.visible){
   for(const print of group.userData.contacts)feet.place(...print)
  }
  feet.send()
  feet.batch.computeBoundingSphere()
  this.w.cover.liftCanvas(on)
 }
 near(){
  const b=this.floor,x=this.s.x,y=this.s.y
  return x>b.x0-.58&&x<b.x1+.58&&y>b.y0-.58&&y<b.y1+.58
 }
 season(night){
  for(const o of this.items)o.visible=!night
  this.pending=!night&&this.near()
  this.clear(night||this.pending)
 }
 returnIfClear(){
  if(!this.pending||this.near())return
  this.pending=false;this.clear(false)
  this.w.dirty=true
 }
}
class December {
 constructor(host,field){
  const {scene,renderer,world,pipe,env,params}=host
  Object.assign(this,host,field)
  this.sourceSun=env.sun.clone()
  this.moon=new T.Vector3(.329,.471,.818).normalize()
  this.parts=new Map()
  this.compiled=new Map()
  this.covered=params.get('snow')!=='off'
  this.snowfall=this.covered&&params.get('snow')!=='still'
  this.weather=shelter(field)
  this.chunks=this.covered?withGroundSnow(chunk):chunk
  this.timings={}
  this.uniforms={winterAtlas:val(field.sheet),lamps:val(field.table),lampOffset:val(field.meta.offset),roomStart:val(field.meta.rooms),
   walkBank:val(field.meta.walk),frostLayer:val(field.meta.frost),
   lightChannels:val(new T.Vector4(1,1,1,1)),stateChannels:val(new T.Vector4(1,1,+this.covered,+this.snowfall))}
  if(this.snowfall){
   this.fall=new Flurries(this)
   Object.assign(this.chunks,{flurry:plate,falling:blend})
  }
  this.exhibit=new Display(this)
  hangStar(this)
  this.day={ev:pipe.U.ev.value,bloom:.018}
  // Fixed night reference remains available to the lighting checks.
  const fixed=params.has('nightFixed')||params.has('fixed')
  this.night={ev:Number(params.get('nightEV')??(fixed ? .17 : .127)),bloom:fixed?0:.024,fixed}
  this.items=new Belongings(world,this.state)
  this.outdoors=new OutdoorSeason()
  this.dayForest=world.forest.payload
  const data=this.dayForest.data.slice(),bare=this.dayForest.bare.slice()
  for(const t of world.forest.trees){
   const k=field.trees[t.i]
   if(k>3||(bare[t.i]&&k)||(k===1&&t.kind!==4))throw Error('冬季树种记录不一致 '+t.i)
   bare[t.i]=+(k===0)
   const base=t.i*32+19,factor=.8+(t.s%109)/279
   if(k===3){
    data[base]=-.231*factor;data[base+1]=.126*factor;data[base+2]=.061*factor
   }else if(k===2){
    data[base]=.058*factor;data[base+1]=.102*factor;data[base+2]=.051*factor
   }
  }
  this.winterForest={bare,data}
  this.active=false
  this.changes=0
 }
 register(m,id='',kind=0){
  if(!m?.isShaderMaterial)return
  if(this.parts.has(m)){
   const part=this.parts.get(m)
   part.signature|=1<<kind
   return
  }
  if(!m.fragmentShader.includes('/*:dec.'))return
  if(m.uniforms===this.env.U&&m!==this.env.sky.material)return
  const day={vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,defines:m.defines}
  const defs={...m.defines}
  const [code,key]=id.split('/')
  const plate=this.meta.plates.indexOf(key)
  const base=code.split('@')[0]
  if(plate>=0)defs.WALL_BAKE=1
  if(this.covered&&base==='hue'&&defs.TONES){
   defs.WINTER_HEDGE=1
   m.defaultAttributeValues.sprayKind=[0]
  }
  if(base==='marble')defs.MARBLE_MARKER=1
  if(base==='alloy'&&key==='courtGarden')defs.UPLIGHT_LENS=1
  if(base==='usdMat')defs.UNCLEARED=1
  if(['upholstery','paper','recess','blind','sccBook'].includes(base))defs.HOUSE_DRY=1
  if(['sccBook','sccInside','libLinen','tacRoom','usdRoom'].includes(base))defs.ROOM_BOUNCE=1
  if(['opal','lantern','downlight'].includes(base))defs.LIGHT_FACE=1
  if((base==='pane'&&!defs.PRESSED)||base==='storm')defs.CLOSED_SASH=1
  const translate=s=>{
   if(!this.compiled.has(s))this.compiled.set(s,variant(s,this.chunks))
   return this.compiled.get(s)
  }
  const night={vertexShader:translate(day.vertexShader),fragmentShader:translate(day.fragmentShader),defines:defs}
  // The sun-through-windows, shade and daytime bulb code is gone.
  // Do not link another copy just for an unused daytime window count.
  if((defs.LIT_WINDOWS||defs.FIXTURE||defs.DEEP)&&day.fragmentShader.includes('/*:dec.onStone*/')){
   delete defs.LIT_WINDOWS
   delete defs.FIXTURE
   delete defs.DEEP
  }
  // A few uniform dictionaries are deliberately shared. Never replace
  // the per-packet dictionary of a terrain page or the camera.
  if(m.uniforms!==this.pipe.U){
   Object.assign(m.uniforms,this.uniforms)
   if(plate>=0)m.uniforms.winterPlate=val(plate)
  }
  this.parts.set(m,{day,night,signature:1<<kind})
  if(this.active){Object.assign(m,night);m.needsUpdate=true}
 }
 shrub(o){
  this.outdoors.use(o,this.active)
  const g=o.geometry
  if(!this.covered||!g?.attributes?._tone||g.attributes.sprayKind)return
  const id=o.userData.id??o.parent?.userData.id
  const spans=this.meta.shrubs[id]
  if(!spans||g.attributes._tone.count!==spans[0])return
  if(!o.material?.defines?.WINTER_HEDGE&&!this.parts.get(o.material)?.night.defines.WINTER_HEDGE)return
  // Compact attribute belongs to its original geometry. It is discarded
  // with that packet. Never keep the geometry alive via an extra map.
  const a=new Uint8Array(spans[0])
  for(let j=1;j<spans.length;j+=3){
   const first=spans[j],end=first+spans[j+1]
   const role=spans[j+2]
   if(role<0){
    const p=-role-1
    if(p+end-first>this.tips.length)throw Error('灌木支撑范围异常 '+id)
    a.set(this.tips.subarray(p,p+end-first),first)
   }else a.fill(role,first,end)
  }
  g.setAttribute('sprayKind',new T.BufferAttribute(a,1))
 }
 collect(){
  const {world:w,env,pipe:p}=this
  for(const [id,m] of env.cache)this.register(m,id)
  const cover=w.cover
  for(const m of [...cover.materials,cover.sward,...cover.folds?.materials||[]])this.register(m)
  for(const {field} of cover.meadows.values())this.register(field)
  for(const t of w.forest.trees)if(t.needles)this.register(t.needles)
  this.register(w.forest.firstStem)
  this.scene.traverse(o=>{
   if(!o.isMesh)return
   if(o===w.jet||o===env.sky||w.neighbours.pools.some(a=>a.batch===o))return
   const kind=o.isInstancedMesh?(o.instanceColor?2:1):0
   this.register(o.material,'',kind)
   this.shrub(o)
   if(o.userData.shadowMaterial)this.register(o.userData.shadowMaterial,'',kind)
  })
  this.register(env.sky.material)
  this.register(p.expose.material)
  this.register(p.final.material)
 }
 async prepare(){
  const {renderer:r,cam,scene,pipe,env}=this
  const t=now(),g=new T.BufferGeometry(),group=new T.Group()
  this.collect()
  // Compile one twin of each actual signature. Twins never enter the
  // working scene. Three retains these handles across subsequent swaps.
  const seen=new Set(),codes=new Map()
  const code=s=>{if(!codes.has(s))codes.set(s,codes.size);return codes.get(s)}
  const warm=this.warm=[]
  let last
  for(const [m,part]of this.parts){
   const n=part.night
   for(let k=0;k<3;k++){
    if(!(part.signature&1<<k))continue
    const key=[code(n.vertexShader),code(n.fragmentShader),JSON.stringify(n.defines),
      m.side,m.transparent,m.blending,m.alphaToCoverage,m.depthTest,m===pipe.final.material,k].join('/')
    if(seen.has(key))continue
    seen.add(key)
    const copy=new T.ShaderMaterial()
    T.Material.prototype.copy.call(copy,m)
    Object.assign(copy,n,{uniforms:m.uniforms})
    const obj=k?new T.InstancedMesh(g,copy,1):new T.Mesh(g,copy)
    if(k===2)obj.setColorAt(0,new T.Color())
    if(m===pipe.final.material)last=obj
    else group.add(obj)
    warm.push(copy)
   }
  }
  const tasks=group.children.slice()
  group.clear()
  if(this.fall)tasks.push(this.fall.cloud)
  tasks.push(this.exhibit.batch,last)
  const gl=r.getContext(),pending=[],tracked=new Set(r.info.programs)
  const loaded=gl.getExtension('KHR_parallel_shader_compile')
  // Leave the driver enough capacity to keep the previous world moving.
  // Only the launch screen can accept a larger queue.
  const cap=loaded?(this.state.ready?8:14):2,depth=this.sheet.image.depth
  let index=0,layer=0,holds=0,cpu=0,gpu=0,checked=0,arranged=0
  this.timings.arrange=now()-t
  const total=tasks.length+depth
  do{
   await next()
   const step=now()
   let ready=0
   for(let i=pending.length-1;i>=0;i--){
    const p=pending[i]
    if(!p.isReady())continue
    p.getUniforms?.()
    if(!gl.getProgramParameter(p.program,gl.LINK_STATUS))throw Error('夜间材质未能链接 '+p.name)
    pending.splice(i,1)
    checked++;ready++
    if(now()-step>=2.3||!loaded)break
   }
   const budget=cap-pending.length
   const from=index
   if(budget>0&&index<tasks.length&&now()-step<3.3){
    const prev=r.getRenderTarget(),first=tasks[index]
    try{
     if(first===last){
      r.setRenderTarget(null)
      r.compile(tasks[index++],pipe.view,scene)
     }else{
      const end=Math.min(index+Math.min(budget,3),tasks.length-1)
      while(index<end)group.add(tasks[index++])
      r.setRenderTarget(pipe.main)
      r.compile(group,cam,scene)
     }
    }finally{r.setRenderTarget(prev);group.clear()}
    for(const p of r.info.programs)if(!tracked.has(p)){
     tracked.add(p);pending.push(p)
    }
    if(index===tasks.length)this.timings.link=now()-t
   }
   const before=now()
   if(layer<depth&&before-step<3.9){
    if(!layer)r.initTexture(this.table)
    this.sheet.addLayerUpdate(layer++)
    this.sheet.needsUpdate=true
    r.initTexture(this.sheet)
    gpu+=now()-before
    if(layer===depth)this.timings.layers=now()-t
   }
   this.progress?.(Math.max(0,index-pending.length)+layer,total)
   holds=Math.max(holds,pending.length)
   if(index!==from||ready)cpu+=before-step
   arranged++
  }while(index<tasks.length||pending.length||layer<depth)
  Object.assign(this.timings,{upload:now()-t,uploadCpu:gpu,submitCpu:cpu})
  this.prepared={loaded:!!loaded,holds,checked,arranged}
  g.dispose()
  this.collect()
  this.timings.warm=now()-t
  env.seasons=this
 }
 dispose(){
  if(this.env.seasons===this)this.env.seasons=null
  for(const m of this.warm||[])m.dispose()
  this.exhibit?.dispose()
  this.fall?.dispose()
  this.sheet.dispose();this.table.dispose()
 }
 reset(){
  const {renderer:r,pipe,world:w,env,cam}=this
  const prev=r.getRenderTarget(),old=r.getClearColor(new T.Color()),alpha=r.getClearAlpha()
  try{
   r.setClearColor(0,0)
   pipe.valid=false;pipe.jitter=0;pipe.a=0;pipe.oldmode=-1
   for(const target of [...pipe.targets,...pipe.buffers]){
    r.setRenderTarget(target);r.clear(true,false,false)
   }
  }finally{r.setRenderTarget(prev);r.setClearColor(old,alpha)}
  const u=env.U
  u.liveGlass.value=u.returnAmount.value=0
  u.vicinity.value=u.earlierVicinity.value=null
  u.localFade.value=1
  const glass=w.glazing
  glass.front=glass.pending=-1;glass.fraction=1
  glass.active=glass.second=null
  env.locate(cam.position)
  w.forest.update(cam,true,!!this.state.flying)
  env.updateShadows(cam.position,true)
  // First fill the local cube without panes. Then capture both faces
  // of the chapel glass. Re-evaluate planar mirrors before any main draw.
  glass.local(cam,0)
  w.captureGlass()
  glass.update(cam,1.)
  w.dirty=w.landChange=false
 }
 commit(on){
  if(this.active===on)return
  const t=now()
  const {env,world:w,pipe,state}=this
  const phase=on?this.night:this.day
  this.active=on
  for(const [m,v] of this.parts){
   Object.assign(m,on?v.night:v.day)
   m.needsUpdate=true
  }
  env.sun.copy(on?this.moon:this.sourceSun)
  w.forest.payload=on?this.winterForest:this.dayForest
  w.forest.winter=on
  pipe.winter=on
  pipe.flurries=on&&this.fall
  pipe.freezeExposure=!!phase.fixed
  pipe.U.ev.value=phase.ev
  pipe.seasonGlow=on?phase.bloom:undefined
  pipe.U.bloomStrength.value=pipe.high&&!this.params.has('nobloom')?phase.bloom:0
  w.jet.visible=!on
  for(const p of w.decor.packets)if(p.object&&p.id.startsWith('nearArt'))w.decor.show(p)
  this.items.season(on)
  this.outdoors.visit(w,on)
  this.exhibit.show(on)
  if(on){
   for(const item of w.neighbours.pools)item.clear()
   for(const q of w.neighbours.water)q.wake.set(800,800,1,0)
  }else w.neighbours.update(state.x,state.y,0,state.clock)
  this.reset()
  state.night=on
  this.sound.season(on)
  this.changes++
  this.timings.commit=now()-t
 }
 diagnose(layers){
  const flags=new Set(layers),all=flags.has('all')
  const v=k=>+(all||flags.has(k))
  this.uniforms.lightChannels.value.set(v('sky'),v('moon'),v('bounce'),v('lamps'))
  const w=this.uniforms.stateChannels.value
  w.x=v('glass');w.y=v('water')
  this.reset()
 }
 sample(){
  return {active:this.active,snow:this.covered,flurries:this.fall?.cloud.geometry.attributes.position.count||0,flakeBytes:(this.fall?.pixels||0)*8,changes:this.changes,commit:this.timings.commit,exposure:this.pipe.U.ev.value}
 }
 report(){
  return {...this.sample(),prepared:this.prepared,supply:this.supply,ms:this.timings,meta:this.meta,programs:this.warm.length,parts:this.parts.size}
 }
}
export async function prepare(host){
 const t=now()
 const field=await loadField(host.world.forest)
 const s=new December(host,field)
 s.timings.load=now()-t
 try{await s.prepare();return s}
 catch(error){s.dispose();throw error}
}

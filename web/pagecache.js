// Static terrain has one chart per 192 x 160 m tile, including its ledges.
// Keep the coarse chart bound for reflections and through all streaming steps.
// When walking the detailed maps arrive before the tile is visible in focus.
import * as T from 'three'
import {Bands} from './bands.js'
const fieldTiles=new Set(['t31','t32','t41','t42','t52'])
const distance=(r,x,y)=>Math.hypot(Math.max(0,r[0]-x,x-r[2]),Math.max(0,r[1]-y,y-r[3]))
const slot=value=>({value})
function release(tex){
 tex.dispose()
 tex.image?.close?.()
}
export class GroundPages{
 constructor(env,tiles,table,image){
  this.env=env;this.pending=0;this.active=new Map()
  this.items=new Map();this.issues=[];this.events=[]
  this.renderer=env.renderer
  this.bands=new Bands(this.renderer)
  const params=new URLSearchParams(location.search)
  this.split=typeof Worker!=='undefined'&&!!globalThis.DecompressionStream&&!params.has('wholemap')
  this.retries=0;this.failure=null
  this.peak=0;this.hits=0;this.busy=0
  this.spares=new Set();this.queue=new Set()
  this.limit=640*1024*1024
  this.maxSpare=(params.has('nospares')?0:256)*1024*1024
  this.make=(m,full,key)=>{
   const tex=image(full?'assets/'+m.source:m.uri,m.method==='srgb',false,m.method==='light'?1:m.method==='mask'?4:8)
   if(m.method==='light'){
    tex.generateMipmaps=false;tex.minFilter=tex.magFilter=T.LinearFilter
    tex.name='Indirect.'+key+(full?'':'.distant')
   }
   return tex
  }
  for(const [key,t] of tiles){
   const info=table[key]
   if(!info||info.light.sha256!==env.bindings[key]?.sha256){
    // During an incremental bake a changed chart may precede its far mip.
    // Bind the complete new source and never reuse lighting from another bake.
    this.issues.push(key)
    continue
   }
   const item={key,rect:t.rect,maps:[],range:Infinity}
   const add=(field,m)=>{
    const base=this.make(m,false,key)
    const uniform=slot(base)
    item.maps.push({field,m,uniform,base})
    return uniform
   }
   item.light=add('light',info.light)
   item.far=slot(item.light.value)
   item.mask=info.mask?add('mask',info.mask):slot(image('assets/surface/'+key+'.png',false,false,4))
   item.stride=slot(1)
   env.bakes.set(key,item.light.value)
   this.items.set(key,item)
  }
  const f={key:'field',maps:[],range:Infinity}
  const base=this.make(table.field,false,'field')
  f.sports=slot(base);f.stride=slot(1)
  f.maps.push({field:'field',m:table.field,uniform:f.sports,base})
  this.field=f
  this.entries=[...this.items.values(),f]
  this.x=this.y=0
  for(const item of this.entries){
   let sum=0
   for(const {m} of item.maps){
    let [w,h]=m.input
    for(;;){
     sum+=4*w*h
     if(m.method==='light'||w*h===1)break
     w=Math.max(1,w>>1);h=Math.max(1,h>>1)
    }
   }
   item.bytes=sum
  }
 }
 metrics(){
  return {fallback:{retries:this.retries,last:this.failure},storage:{...this.footprint(),limit:this.limit,maxSpare:this.maxSpare,peak:this.peak,hits:this.hits,queue:this.queue.size,busy:this.busy,spares:[...this.spares].map(t=>t.key)},bands:this.bands.bands,peak:this.bands.worst,active:[...this.active.keys()],pending:this.pending,stale:this.issues,events:this.events.slice(-42)}
 }
 report(item,action,ms=0){
  this.events.push({action,key:item.key,range:+item.range.toFixed(2),dt:+ms.toFixed(3),time:Math.round(performance.now())})
  if(this.events.length>128)this.events.shift()
 }
 // The coarse atlas stays bound outside the original 218/284 m hysteresis.
 // Spare capacity holds recently visited full maps with no active uniforms.
 // Requested bytes are reserved before starting a decode. Over-budget demand
 // for the current view always wins over speculative look-ahead.
 footprint(){
  let live=0,spare=0,reserved=0
  for(const item of this.entries){
   if(item.live)live+=item.bytes
   else if(item.saved)spare+=item.bytes
   else if(item.promise)reserved+=item.bytes
  }
  return {live,spare,reserved,total:live+spare+reserved}
 }
 trim(){
  let {total:sum,spare}=this.footprint()
  const time=performance.now()
  for(const item of this.spares){
   // The sports atlas represents almost 150 MiB. Multiple tiny masks can
   // fit beside it. Keep it only when both the age and capacity allow.
   if(sum<=this.limit&&spare<=this.maxSpare&&time-item.departed<40000)continue
   spare-=item.bytes
   item.saved.forEach(release);item.saved=null
   this.spares.delete(item)
   this.report(item,'dispose')
   sum-=item.bytes
  }
  this.peak=Math.max(this.peak,sum)
 }
 save(item,maps){
  item.saved=maps;item.departed=performance.now()
  this.spares.add(item)
 }
 unload(item){
  if(!item.live)return
  item.stride.value=1
  const maps=[]
  for(const e of item.maps){
   e.uniform.value=e.base
   maps.push(e.near);e.near=null
  }
  item.live=false
  if(item.light)this.env.bakes.set(item.key,item.light.value)
  this.active.delete(item.key)
  this.save(item,maps)
  this.report(item,'park')
 }
 bind(item,maps){
  let i=0
  for(const e of item.maps){
   e.near=maps[i++];e.uniform.value=e.near
   if(e.field!=='light')item.stride.value=e.m.input[0]/e.m.size[0]
  }
  if(item.light)this.env.bakes.set(item.key,item.light.value)
  item.live=true;this.active.set(item.key,item)
 }
 // Never evict a bound page on a guess. Only trade an unused page
 // outside the intended footprint for a nearer arrival in the same budget.
 predict(target,allowance){
  const {x,y}=target
  if(!this.maxSpare||!this.split)return 0
  const options=[],keep=new Set()
  for(const item of this.items.values()){
   const d=distance(item.rect,x,y)
   if(d>=218)continue
   keep.add(item)
   if(fieldTiles.has(item.key))keep.add(this.field)
   if(!item.live&&!item.saved&&!item.promise)options.push({item,d})
  }
  const room=this.footprint()
  const saved=[...this.spares].filter(e=>!keep.has(e))
  // The field atlas is expensive on either side of a return journey.
  saved.sort((a,b)=>Number(a===this.field)-Number(b===this.field))
  let left=Math.min(this.limit-room.total,this.maxSpare-room.spare-room.reserved)
  let reusable=saved.reduce((n,e)=>n+e.bytes,0),count=0
  for(const {item,d} of options.sort((a,b)=>a.d-b.d)){
   if(item.bytes>allowance||item.bytes>left+reusable)continue
   while(left<item.bytes){
    const stale=saved.shift()
    stale.saved.forEach(release);stale.saved=null
    this.spares.delete(stale)
    this.report(stale,'exchange')
    reusable-=stale.bytes;left+=stale.bytes
   }
   item.intent=target;item.intentRange=d
   this.request(item,false,true)
   left-=item.bytes;allowance-=item.bytes
   if(++count>=4)break
  }
  this.pump()
  return count
 }
 discardQueued(item){
  if(!this.queue.delete(item))return
  item.task.resolve();item.task=null;item.promise=null;this.pending--
  this.report(item,'cancel')
 }
 finishIntent(target){
  for(const item of this.entries)if(item.intent===target){
   item.intent=null
   if(item.range>284)this.discardQueued(item)
  }
  this.trim();this.pump()
 }
 async load(item,initial){
  const t=performance.now(),stream=this.split&&!initial
  const maps=[]
  let keep=false
  try{
   for(const e of item.maps)maps.push(stream?this.bands.texture(e.m,item.key):this.make(e.m,true,item.key))
   const loaded=await Promise.all(maps.map(tex=>tex.sourceReady))
   if(loaded.some(v=>v!==true))throw Error('地面细节读取失败 '+item.key)
   for(let i=0;i<maps.length;i++){
    if(item.range>284&&!item.intent)return
    const tex=maps[i],{m}=item.maps[i]
    if(tex.image.width!==m.input[0]||tex.image.height!==m.input[1])throw Error('地面尺寸有变化 '+item.key)
    if(stream){
     if(!await this.bands.stage(tex,item))return
    }else if(!initial)this.renderer.initTexture(tex)
   }
   if(item.range>284&&!item.intent)return
   if(item.speculative){
    this.save(item,maps)
    this.report(item,'prefetched',performance.now()-t)
   }else{
    this.bind(item,maps)
    this.report(item,'ready',performance.now()-t)
   }
   keep=true
  }catch(error){
   if(!stream)throw error
   // No partially uploaded texture was bound. On worker or pixel decode
   // failure, revert once to the original, whole-image loading path.
   this.split=false;this.retries++;this.failure=String(error)
   this.report(item,'retry')
   maps.forEach(release);maps.length=0
   if(item.range<=284||item.intent)return this.load(item,false)
  }finally{
   if(!keep)maps.forEach(release)
  }
 }
 async run(item,initial){
  const {resolve,reject}=item.task
  this.busy++
  try{
   await this.load(item,initial)
   if(!item.live&&!item.saved)this.report(item,'cancel')
   resolve()
  }catch(e){
   this.report(item,'failed')
   if(initial)reject(e)
   else{console.error(e);resolve()}
  }finally{
   item.task=null;item.promise=null;this.busy--;this.pending--
   this.trim();this.pump()
  }
 }
 pump(){
  while(this.queue.size&&this.busy<3){
   let next,score=Infinity
   for(const item of this.queue){
    const priority=(item.speculative?1000:0)+(item.intent&&item.speculative?item.intentRange:item.range)
    if(priority<score){score=priority;next=item}
   }
   this.queue.delete(next)
   this.run(next,false)
  }
 }
 request(item,initial,speculative=false){
  if(item.live)return
  if(item.promise){
   if(!speculative)item.speculative=false
   return item.promise
  }
  if(item.saved){
   if(!speculative){
    this.bind(item,item.saved)
    item.saved=null;this.spares.delete(item)
    this.hits++;this.report(item,'reuse')
   }
   return
  }
  this.pending++
  item.speculative=speculative
  item.promise=new Promise((resolve,reject)=>{item.task={resolve,reject}})
  if(initial)this.run(item,true)
  else this.queue.add(item)
  return item.promise
 }
 update(x,y,first=false,initial=false){
  let sport=Infinity
  const tasks=[]
  const dx=x-this.x,dy=y-this.y,d=Math.hypot(dx,dy)
  this.x=x;this.y=y
  const predict=!first&&d>.12&&d<5
  const fx=x+dx*26/(d||1),fy=y+dy*26/(d||1)
  let next
  for(const item of this.items.values()){
   item.range=distance(item.rect,x,y)
   if(fieldTiles.has(item.key))sport=Math.min(sport,item.range)
   if(predict&&!item.live&&!item.promise&&!item.saved&&item.range>=218&&item.range<244&&
      (!next||next.range>item.range)&&distance(item.rect,fx,fy)<218)next=item
  }
  this.field.range=sport
  for(const item of this.entries){
   if(item.range<218){
    const task=this.request(item,initial)
    if(task&&first)tasks.push(task)
   }else if(item.range>284){
    if(!item.intent)this.discardQueued(item)
    this.unload(item)
   }
  }
  this.trim()
  if(next&&!this.pending&&this.maxSpare>=next.bytes&&this.footprint().total+next.bytes<=this.limit){
   this.request(next,false,true)
  }
  this.pump()
  return Promise.all(tasks)
 }
}

// A single intent per window. Predictions own no visible objects, switch
// no uniforms and never change collision, camera, wind or the active LOD.
// Visible demand is never subject to the speculative budgets.
import {ReturnShelf} from './returns.js'
import {Publications} from './publications.js'
import {PacketWarmth} from './packetwarmth.js'
import {streamSizes} from './stream_sizes.js'
const MiB=1048576
const gap=(r,x,y)=>Math.hypot(Math.max(r[0]-x,0,x-r[2]),Math.max(r[1]-y,0,y-r[3]))
export class Approach{
 constructor(w){
  this.w=w
  this.budget={geometry:128*MiB,pages:112*MiB,cover:20*MiB,groups:16}
  this.stats={intents:0,uses:0,skipped:0,replaced:0,requested:0,hits:0,waiting:0,discarded:0,
    activeBytes:0,peak:0,errors:0,plots:0,planned:0,near:0}
  this.events=[]
  this.timer=0;this.expiry=0;this.exiting=0
  this.intent=null;this.armed=null
  this.picks={pointer:-1,focus:-1}
  this.enabled=!new URLSearchParams(location.search).has('noanticipation')
  this.jobs=new Map()
  this.warmth=new PacketWarmth(w)
  this.publications=new Publications()
  this.shelf=new ReturnShelf(w)
 }
 report(){
  return {...this.stats,budget:this.budget,current:this.intent?.id??-1,
    primed:this.warmth.report(),shelf:this.shelf.report(),published:{...this.publications.stats,pending:this.publications.list.length},progress:[...this.jobs].map(([key,j])=>[key,j.size,!!j.value]),events:this.events.slice(-18)}
 }
 note(action,detail){
  this.events.push([action,Math.round(performance.now()),detail])
  if(this.events.length>60)this.events.shift()
 }
 issue(error){
  this.stats.errors++
  this.note('failure',String(error))
 }
 // Pointer focus caused by a click must not restart an existing dwell.
 select(id,x,y,kind){
  if(!this.enabled||document.hidden)return
  clearTimeout(this.exiting)
  this.picks[kind]=id
  if(this.armed?.id===id)return
  clearTimeout(this.timer)
  if(this.armed){this.stats.skipped++;this.armed=null}
  if(this.intent?.id===id)return
  const chosen=this.armed={id,x,y,kind}
  this.timer=setTimeout(()=>{
   if(chosen!==this.armed)return
   this.armed=null
   if(document.hidden||(document.getElementById('places').hidden&&!document.getElementById('atlas')?.open)){this.stop('hidden');return}
   try{this.begin(chosen)}catch(e){this.issue(e);this.stop('failure')}
  },kind==='focus'?96:85)
 }
 leave(id,kind='pointer'){
  if(this.picks[kind]!==id)return
  this.picks[kind]=-1
  if(id===this.picks.focus||id===this.picks.pointer)return
  if(this.armed?.id===id){
   clearTimeout(this.timer);this.armed=null;this.stats.skipped++
  }
  clearTimeout(this.exiting)
  const k=this.intent?.id
  if(k!==undefined&&(this.picks.focus===k||this.picks.pointer===k))return
  this.exiting=setTimeout(()=>{if(!this.armed)this.stop('left')},135)
 }
 stop(reason){
  clearTimeout(this.timer);clearTimeout(this.expiry);clearTimeout(this.exiting)
  this.armed=null
  if(reason!=='changed'){this.picks.pointer=-1;this.picks.focus=-1}
  const target=this.intent
  if(!target)return
  this.intent=null
  this.note(reason,target.id)
  this.warmth.cancelExisting()
  const w=this.w
  w.env.pages?.finishIntent(target)
  w.cover.finishIntent(target)
  for(const j of this.jobs.values()){
   if(j.demand)continue
   j.live=false;this.stats.discarded++
   if(j.value)this.release(j)
  }
  this.jobs.clear()
 }
 release(j){
  if(!j.charged)return
  this.warmth.retire(j)
  j.charged=false
  this.stats.activeBytes-=j.size
  j.value=null
 }
 begin(target){
  if(this.intent){this.stats.replaced++;this.stop('changed')}
  const w=this.w
  this.intent=target;this.stats.intents++
  this.expiry=setTimeout(()=>this.stop('expired'),5500)
  this.note('prepare',[target.id,target.kind])
  const {x,y}=target
  this.warmth.existing(target)
  const list=[]
  for(const t of w.tiles.values()){
   const d=gap(t.rect,x,y)
   if(d<(w.high?165:115)&&!t.live&&!t.promise)list.push([d>11?d+26:d,t.key])
  }
  for(const p of w.decor.packets){
   if(p.object||p.loading)continue
   const d=gap(p.rect,x,y)
   if(d<p.maxRange+22)list.push([d+6,p.id])
  }
  w.cover.forecast(target,this.budget.cover)
  let hits=0
  for(const [score,key]of list.sort((a,b)=>a[0]-b[0])){
   const size=streamSizes[key]
   if(!size||this.shelf.has(key)||this.stats.activeBytes+size>this.budget.geometry)continue
   this.reserve(key,size,score)
   if(++hits>=this.budget.groups)break
  }
  const maps=w.env.pages?.predict(target,this.budget.pages)??0
  this.stats.planned+=maps;this.stats.near+=hits
  this.note('reserved',[target.id,hits,this.stats.activeBytes,maps])
 }
 reserve(key,size,score){
  const j={key,size,live:true,charged:true,demand:null,value:null}
  this.jobs.set(key,j)
  const s=this.stats
  s.requested++
  s.activeBytes+=size;s.peak=Math.max(s.peak,s.activeBytes)
  const rank=()=>j.demand?j.demand():j.live?1000+score:Infinity
  j.ready=this.w.arrivals.request(key,rank).catch(error=>{this.issue(error);return null}).then(group=>{
   if(!j.live||!group){
    this.release(j)
    if(this.jobs.get(key)===j)this.jobs.delete(key)
    return null
   }
   j.value=group
   this.warmth.offer(j)
   return group
  })
 }
 demand(key,rank){
  const stored=this.shelf.take(key)
  if(stored)return Promise.resolve(stored)
  const fetch=this.resolve(key,rank)
  return this.landing?this.publications.arrival(key,fetch,rank):fetch
 }
 resolve(key,rank){
  const j=this.jobs.get(key)
  if(!j||!j.live)return this.w.arrivals.request(key,rank)
  this.jobs.delete(key);j.demand=rank
  if(j.value)this.stats.hits++
  else this.stats.waiting++
  return j.ready.then(group=>{
   j.adopted=rank()!==Infinity&&!!group
   this.release(j)
   if(!j.adopted&&rank()===Infinity)return null
   if(!group)return this.w.arrivals.request(key,rank)
   return group
  })
 }
 arrived(x,y){
  this.landing=false
  if(this.intent?.x===x&&this.intent.y===y)this.stats.uses++
  this.stop('arrival')
 }
}

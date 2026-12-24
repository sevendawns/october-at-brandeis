// Recently left survey groups are detached from the scene. They retain
// the original material instances and immutable meshes. All changes of
// visibility are applied by the usual district/terrain admission path.
import {streamSizes} from './stream_sizes.js'
const MiB=1048576
function dist(r,x,y){
 return Math.hypot(Math.max(0,r[0]-x,x-r[2]),Math.max(0,r[1]-y,y-r[3]))
}
export class ReturnShelf{
 constructor(world){
  this.w=world
  this.enabled=!new URLSearchParams(location.search).has('noreturns')
  this.map=new Map();this.prepared=new WeakSet()
  this.limit=this.capacity();this.ttl=32000;this.groups=26
  this.x=-20;this.y=0;this.batch=0
  this.counters={bytes:0,peak:0,put:0,taken:0,reused:0,evicted:0,expired:0,skipped:0}
 }
 capacity(){return this.enabled?(this.w.high?128:48)*MiB:0}
 report(){
  return {...this.counters,limit:this.limit,ttl:this.ttl,groups:this.groups,keys:[...this.map.keys()]}
 }
 has(key){return this.map.has(key)}
 known(group){return this.prepared.has(group)}
 enter(x,y){
  this.limit=this.capacity()
  this.batch++
  const t=performance.now()
  for(const j of this.map.values())if(t-j.departed>=this.ttl)this.release(j,true)
  this.trim(0)
  for(const j of this.map.values())j.wanted=dist(j.rect,x,y)<(j.terrain?(this.w.high?165:115):j.range)
 }
 leave(x,y){this.x=x;this.y=y}
 release(j,expired=false){
  this.map.delete(j.key)
  this.counters[expired?'expired':'evicted']++
  this.counters.bytes-=j.size
  j.group.traverse(o=>o.geometry?.dispose())
 }
 // Prefer the district just left. Within that group keep terrain under
 // the feet and the nearest walls or stairs first, regardless of file order.
 trim(need,candidate){
  while(this.map.size+(need?1:0)>this.groups||this.counters.bytes+need>this.limit){
   let worst=candidate
   for(const item of this.map.values()){
    if(item.wanted&&need)continue
    if(!worst||item.batch<worst.batch||item.batch===worst.batch&&item.score>worst.score)worst=item
   }
   if(!worst||worst===candidate)return false
   this.release(worst)
  }
  return true
 }
 park(key,group,rect,terrain=false,range=0){
  const size=streamSizes[key]
  if(!size||size>this.limit||group.parent||this.map.has(key))return false
  const score=dist(rect,this.x,this.y)+(terrain?0:6)
  const item={key,rect,terrain,range,group,size,departed:performance.now(),batch:this.batch,score}
  const s=this.counters
  if(!this.trim(size,item)){s.skipped++;return false}
  this.map.set(key,item);s.put++
  s.bytes+=size;s.peak=Math.max(s.peak,s.bytes)
  return true
 }
 take(key){
  const j=this.map.get(key)
  if(!j)return null
  if(performance.now()-j.departed>=this.ttl){this.release(j,true);return null}
  this.map.delete(key)
  const s=this.counters
  s.bytes-=j.size;s.taken++;s.reused+=j.size
  this.prepared.add(j.group)
  return j.group
 }
}

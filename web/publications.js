// A jump can hit several dozen already decoded packets at once. Keep the
// ground beneath the eye immediate. The near field waits behind the first
// paint, in order of current distance. Low geometry and collision remain
// available throughout. A second jump re-ranks even previously queued work.
import {streamSizes} from './stream_sizes.js'
export class Publications{
 constructor(){
  this.list=[];this.ticket=0
  this.stats={frames:0,groups:0,retired:0,foot:0,quota:12*1048576,biggest:0,depth:0,lag:0}
 }
 arrival(key,request,rank){
  return request.then(group=>{
   if(!group)return null
   const priority=rank()
   if(priority===0){this.stats.foot++;return group}
   return new Promise(resolve=>{
    const job={key,group,rank,resolve,bytes:streamSizes[key]||this.stats.quota,since:performance.now()}
    this.list.push(job)
    this.stats.depth=Math.max(this.stats.depth,this.list.length)
    this.start()
   })
  })
 }
 start(){
  if(this.list.length&&!this.ticket)this.ticket=requestAnimationFrame(()=>this.pump())
 }
 pump(){
  this.ticket=0
  const s=this.stats,waiting=this.list
  if(!waiting.length)return
  for(const m of waiting)m.score=m.rank()
  waiting.sort((a,b)=>a.score-b.score)
  let total=0,count=0
  while(waiting.length){
   const last=waiting[waiting.length-1]
   if(Number.isFinite(last.score))break
   waiting.pop()
   last.group.traverse(o=>o.geometry?.dispose())
   s.retired++;last.resolve(null)
  }
  while(waiting.length){
   const j=waiting[0]
   if(count&&(total+j.bytes>s.quota||count>=5)&&j.score>0)break
   waiting.shift()
   j.resolve(j.group)
   count++;total+=j.bytes
   s.lag=Math.max(s.lag,performance.now()-j.since)
  }
  if(count){
   s.frames++;s.groups+=count
   s.biggest=Math.max(s.biggest,total)
  }
  this.start()
 }
}

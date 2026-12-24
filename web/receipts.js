import {remember} from './spanboxes.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
// Short, distance-ordered queue. Only sustained travel and menu changes use
// this path. The initial shared campus, decoder and fallback remain available.
export class SurveyQueue{
 constructor(fallback){
  this.fallback=fallback
  this.lanes=[];this.queue=[];this.serial=0
  this.parallel=(navigator.hardwareConcurrency||4)>=8?3:2
  this.disabled=typeof Worker==='undefined'
  this.stats={boxes:0,jobs:0,peak:0,source:0,decoded:0,parse:0,worst:0,decode:0,canceled:0,failed:0}
 }
 // Initial arbor libraries have very large transient decoder heaps.
 // Retain the queue and statistics. Spawn fresh travel lanes on demand.
 releaseIdle(){
  if(this.queue.length||this.lanes.some(l=>l.job))return 0
  const n=this.lanes.length
  for(const lane of this.lanes){
   lane.worker.onerror=lane.worker.onmessage=null
   lane.worker.terminate()
  }
  this.lanes.length=0
  return n
 }
 request(key,rank){
  if(this.disabled)return this.fallback(key)
  return new Promise((resolve,reject)=>{
   this.queue.push({key,rank,resolve,reject,id:++this.serial})
   this.stats.peak=Math.max(this.queue.length,this.stats.peak)
   // Let one synchronous survey enqueue all grades before choosing
   // the three worker lanes. The cell below the visitor ranks first.
   if(!this.scheduled){this.scheduled=true;queueMicrotask(()=>{this.scheduled=false;this.pump()})}
  })
 }
 retry(job,message){
  this.stats.failed++;this.stats.issue=String(message)
  this.fallback(job.key).then(job.resolve,job.reject)
 }
 lane(){
  const worker=new Worker(new URL('receiving.js',import.meta.url),{type:'module'})
  const lane={worker,job:null}
  worker.onmessage=async e=>{
   const job=lane.job
   if(!job||job.id!==e.data.id)return
   try{
    if(e.data.error)throw Error(e.data.error)
    if(job.rank()===Infinity){this.stats.canceled++;job.resolve(null);return}
    const {json,views,items,bytes,ms}=e.data
    remember(items,views);this.stats.boxes+=items.length
    const t=performance.now()
    // Retain the ordinary GLTFLoader. Its meshopt plugin gets the exact
    // uncompressed bytes through the same per-buffer-view promise.
    const loader=new GLTFLoader().register(()=>({
     name:'EXT_meshopt_compression',loadBufferView:i=>Promise.resolve(views[i])
    }))
    const parsed=await loader.parseAsync(json,'')
    const cost=performance.now()-t,s=this.stats
    s.jobs++;s.parse+=cost;s.worst=Math.max(s.worst,cost);s.source+=bytes;s.decode+=ms
    for(const buffer of views)s.decoded+=buffer.byteLength
    job.resolve(parsed.scene)
   }catch(error){this.retry(job,error)}
   finally{
    lane.job=null
    this.pump()
   }
  }
  worker.onerror=e=>{
   e.preventDefault()
   this.disabled=true
   if(lane.job)this.retry(lane.job,e.message)
   lane.job=null;worker.terminate()
   this.pump()
  }
  this.lanes.push(lane)
  return lane
 }
 pump(){
  while(this.queue.length){
   let i=-1,minimum=Infinity
   for(let k=this.queue.length-1;k>=0;k--){
    const score=this.queue[k].rank()
    if(score<=minimum){i=k;minimum=score}
   }
   if(i===-1)throw Error('Invalid geometry priority')
   if(!Number.isFinite(minimum)){
    for(const job of this.queue){job.resolve(null);this.stats.canceled++}
    this.queue.length=0
    return
   }
   if(this.disabled){this.retry(this.queue.splice(i,1)[0],'No worker');continue}
   let lane=this.lanes.find(a=>!a.job)
   if(!lane){
    if(this.lanes.length>=this.parallel)return
    try{lane=this.lane()}catch(e){this.stats.issue=String(e);this.disabled=true;continue}
   }
   const job=lane.job=this.queue.splice(i,1)[0]
   try{lane.worker.postMessage({key:job.key,id:job.id})}
   catch(e){this.disabled=true;lane.job=null;this.retry(job,e)}
  }
 }
}

import {Footing} from './footing.js'
import {plant} from './groundplots.js'
// The worker owns a read-only copy of just the survey heights and landings.
// Transfer fresh arrays. Renderer instances and the active height grid never
// leave the main thread.
let world,index
const cache=new Map()
self.onmessage=({data:m})=>{
 if(m.world){
  world=Object.assign(Object.create(Footing.prototype),m.world)
  index=m.index
  return
 }
 const {id,add,remove,plots,high,folds,sward}=m
 for(const k of remove)cache.delete(k)
 for(const [k,data] of add)cache.set(k,data)
 const start=performance.now()
 world.high=high
 const result=plots.map(([k,i,j,type,plan])=>plant(world,index[k],cache.get(k),k,i,j,type,plan,sward,folds))
 const buffers=result.flatMap(r=>r.arrays.map(a=>a.buffer))
 self.postMessage({result,id,ms:performance.now()-start},buffers)
}

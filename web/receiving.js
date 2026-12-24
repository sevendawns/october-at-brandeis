import {surveyBounds} from './spanboxes.js'
import {surveyView} from './survey.js'
self.onmessage=async({data:{key,id}})=>{
 try{
  if(!/^[a-zA-Z0-9_.-]+$/.test(key))throw Error('Geometry identifier')
  const t=performance.now()
  const response=await fetch(new URL('assets/geo/'+key+'.glb',import.meta.url))
  if(!response.ok)throw Error('Missing '+key)
  const src=await response.arrayBuffer(),end=performance.now()
  const {json,views}=await surveyView(src)
  const items=surveyBounds(json,views)
  const ms=performance.now()-end
  self.postMessage({id,json,views,items,ms,read:end-t,bytes:src.byteLength},[...views,...items.map(i=>i.boxes.buffer)])
 }catch(e){self.postMessage({id,error:String(e)})}
}

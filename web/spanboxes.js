// Consecutive triangle spans in original draw order. Only the existing
// plain float32 + unsigned index format is precomputed in the worker.
export const chunk=6144
const saved=new WeakMap()
function spans(ix,p,span){
 const box=new Float32Array(6*Math.ceil(ix.length/span))
 for(let i=0,at=0;i<ix.length;i+=span,at+=6){
  let l=Infinity,b=l,n=l,r=-l,t=-l,f=-l
  const end=Math.min(i+span,ix.length)
  for(let j=i;j<end;j++){
   const a=3*ix[j],x=p[a],y=p[a+1],z=p[a+2]
   if(x<l)l=x
   if(x>r)r=x
   if(y<b)b=y
   if(y>t)t=y
   if(z<n)n=z
   if(z>f)f=z
  }
  box[at]=(l+r)/2;box[at+1]=(b+t)/2;box[at+2]=(n+f)/2
  box[at+3]=(r-l)/2+.056;box[at+4]=(t-b)/2+.056;box[at+5]=(f-n)/2+.056
 }
 return box
}

export function surveyBounds(json,views){
 const items=[]
 for(const m of json.meshes||[])for(const pr of m.primitives){
  const a=json.accessors[pr.indices],b=json.accessors[pr.attributes?.POSITION]
  if(!a||!b||a.count<144000||a.type!=='SCALAR'||b.type!=='VEC3'||b.componentType!==5126||
     a.byteOffset||b.byteOffset||a.sparse||b.sparse||a.normalized||b.normalized)continue
  const T=a.componentType===5123?Uint16Array:a.componentType===5125?Uint32Array:null
  const ij=views[a.bufferView],pos=views[b.bufferView]
  if(!T||!ij||!pos||ij.byteLength!==T.BYTES_PER_ELEMENT*a.count||pos.byteLength!==12*b.count)continue
  items.push({index:a.bufferView,position:b.bufferView,boxes:spans(new T(ij),new Float32Array(pos),chunk)})
 }
 return items
}
export function remember(items,views){
 for(const a of items)saved.set(views[a.index],{p:views[a.position],boxes:a.boxes})
}
export function bounds(g,span){
 const ix=g.index.array,p=g.attributes.position.array,ready=saved.get(ix.buffer)
 if(ready&&span===chunk&&p.buffer===ready.p&&ix.byteLength===ix.buffer.byteLength&&
    p.byteLength===p.buffer.byteLength)return ready.boxes
 return spans(ix,p,span)
}

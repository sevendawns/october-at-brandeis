import * as T from 'three'
// Stage immutable tree archetypes during initial loading. The renderer
// uploads vertex data while assembling the draw list but allocates the
// element buffer only when its VAO is first bound. Bind one triangle per
// distinct geometry to a private, colour-disabled target. Never apply
// this to streaming ground, district packets or transient instance lists.
export async function primeCanopies(w,r,timing){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,2)
 const tmp=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const mat=w.env.shadowDepth
 const start=performance.now()
 let pending=0,count=0,cpu=0,total=0
 const seen=new Set(),batch=[]
 function upload(){
  if(!batch.length)return
  const t=performance.now()
  const back=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel()
  try{
   for(const [g] of batch){
    g.setDrawRange(0,3)
    const o=new T.Mesh(g,mat)
    o.frustumCulled=false
    scene.add(o)
   }
   r.setRenderTarget(tmp)
   r.render(scene,cam)
  }finally{
   for(const [g,start,n]of batch)g.setDrawRange(start,n)
   r.setRenderTarget(back,face,level)
   scene.clear()
  }
  count+=batch.length;batch.length=0;pending=0;cpu+=performance.now()-t
 }
 try{
  for(const group of w.forest.groups.slice().sort((a,b)=>b.match.length-a.match.length)){
   if(group.local||group.match.length<24||group.band!==4&&group.band!==0)continue
   for(const mesh of [group.wood,group.leaf]){
    const g=mesh.geometry
    if(!g||seen.has(g)||!g.index?.count||!g.attributes.position)continue
    seen.add(g)
    let n=g.index.array.byteLength
    for(const a of Object.values(g.attributes))if(!a.isInstancedBufferAttribute)n+=a.array.byteLength
    if(n<256*1024||total+n>224*1048576)continue
    total+=n
    pending+=n
    batch.push([g,g.drawRange.start,g.drawRange.count])
    if(pending>=16*1048576){
     upload()
     await new Promise(res=>setTimeout(res,0))
    }
   }
  }
  upload()
 }finally{
  tmp.dispose()
 }
 timing.primeCanopies={elapsed:performance.now()-start,cpu,count,total}
}

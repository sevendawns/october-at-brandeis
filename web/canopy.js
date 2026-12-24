// Exact, ordered foliage eligibility. Cells only answer conservative
// yes/no questions. Crossing a boundary or jumping directly to a region
// always resolves the current camera before any draw can consume a list.
const EYE=32, CELL=42
function cellOf(ids,trees){
 let l=Infinity,b=l,z=l,r=-l,t=r,k=r
 let x0=l,y0=l,x1=r,y1=r
 for(const i of ids){
  const a=trees[i]
  x0=Math.min(x0,a.x);x1=Math.max(x1,a.x);y0=Math.min(y0,-a.y);y1=Math.max(y1,-a.y)
  l=Math.min(l,a.cx-a.rx);r=Math.max(r,a.cx+a.rx)
  b=Math.min(b,a.cy-a.ry);t=Math.max(t,a.cy+a.ry)
  z=Math.min(z,a.cz-a.rz);k=Math.max(k,a.cz+a.rz)
 }
 return {ids:Uint32Array.from(ids),x0,x1,y0,y1,x:(l+r)/2,y:(b+t)/2,z:(z+k)/2,
  rx:(r-l)/2,ry:(t-b)/2,rz:(k-z)/2,extra:Math.hypot(r-l,t-b,k-z)}
}
// 0 outside, 1 wholly inside, 2 straddles. The diagonal is an upper
// bound for distance(cell center, tree center) + tree radius. The
// slack in Grove.inside is therefore included even for steep slopes.
function classify(cell,p,planes){
 const dx=p.x-cell.x,dy=p.y-cell.y,dz=p.z-cell.z
 const extra=1.25001+.131*(Math.sqrt(dx*dx+dy*dy+dz*dz)+cell.extra)
 let k=1
 for(let i=0;i<6;i++){
  const a=planes[i],n=a.normal
  const r=cell.rx*Math.abs(n.x)+cell.ry*Math.abs(n.y)+cell.rz*Math.abs(n.z)
  const d=cell.x*n.x+cell.y*n.y+cell.z*n.z+a.constant
  if(d+r+extra<0)return 0
  if(d<r+.00001)k=2
 }
 return k
}
export class CanopyCells{
 constructor(f){
  const n=f.trees.length
  this.f=f
  this.x=new Float64Array(n);this.z=new Float64Array(n)
  this.dist=new Float64Array(n)
  this.rings=new Float64Array(n*10)
  this.switchAt=new Float64Array(n*3)
  this.main=new Uint8Array(n)
  this.cube=new Uint8Array(n)
  this.pane=new Uint8Array(n)
  this.returned=new Uint8Array(n)
  this.active=[]
  this.reach=511
  const blocks=new Map()
  for(const t of f.trees){
   const i=t.i
   this.x[i]=t.x;this.z[i]=-t.y
   const key=Math.floor(t.x/CELL)*65536+Math.floor(-t.y/CELL)
   if(!blocks.has(key))blocks.set(key,[])
   blocks.get(key).push(i)
   const r=t.r*.94,shrub=t.kind===9
   t.refl=new Float32Array([0,-100,-100,shrub?28:51+r,shrub?75:141+r,498])
   t.glassEdge=shrub?12:24+r
   this.switchAt[3*i]=t.glassEdge;this.switchAt[3*i+1]=t.refl[3];this.switchAt[3*i+2]=t.refl[4]
   this.reach=Math.max(this.reach,t.refl[4]+12)
  }
  this.cells=Array.from(blocks.values(),ids=>cellOf(ids,f.trees))
  for(const list of f.lists)for(const group of list.items)group.indices=Uint32Array.from(group.match,t=>t.i)
 }
 setBands(high,all){
  const f=this.f,key=+high+2*(+!!all)+(f.winter?4:0)
  if(f.layout===key)return
  f.layout=key
  for(const tree of f.trees){
   const r=tree.r*.94,e=tree.edges
   e[0]=-100;e[5]=610
   const mid=high&&tree.local?f.extent:high?45:31
   e[1]=(high?19:10)+r;e[2]=mid+r;e[3]=Math.max(mid+24,high?94:68)+r;e[4]=(high?186:139)+r
   if(tree.kind===9){
    const reed=tree.habit===0
    e[1]=reed?(high?34:16):(high?15:9)
    e[2]=reed?52:tree.habit>=0?(high?39:29):(high?30:23)
    e[3]=reed?73:58;e[4]=100
   }else if(all){e[3]=-100;e[4]=5000}
   let min=-100
   for(let slot=0;slot<5;slot++){
    const edge=e[slot+1]
    const max=edge+Math.min(10,Math.max(2.45,edge*.073))+1.05
    const j=10*tree.i+slot*2
    this.rings[j]=min;this.rings[j+1]=max;min=2*edge-max
   }
  }
 }
 update(p,planes,high,all){
  this.setBands(high,all)
  const {f,reach,rings,switchAt,dist,main,cube,pane,active,x,z}=this
  main.fill(0);cube.fill(0);pane.fill(0);active.length=0
  for(const cell of this.cells){
   const a=Math.max(cell.x0-p.x,p.x-cell.x1,0),b=Math.max(cell.y0-p.z,p.z-cell.y1,0)
   const d2=a*a+b*b
   if(!all&&d2>622*622+1&&d2>reach*reach+1)continue
   const state=all||f.noCull?1:classify(cell,p,planes)
   if(d2<reach*reach+1)active.push(cell)
   else if(!state)continue
   const ids=cell.ids
   for(let j=0;j<ids.length;j++){
    const i=ids[j],u=x[i]-p.x,v=z[i]-p.z,d=Math.sqrt(u*u+v*v)
    dist[i]=d
    if(d<=reach){
     const s=i*3,glass=switchAt[s],mid=switchAt[s+1],far=switchAt[s+2]
     const end=(d>=mid-12&&d<=far+12?8:0)|(d>=far-12&&d<=510?16:0)
     cube[i]=end|(d<=mid+12?4:0)
     pane[i]=end|(d<=mid+12&&d>=glass-12?4:0)|(d<=glass+12?2:0)
    }
    if(all){main[i]=f.trees[i].kind===9?0:EYE|8;continue}
    if(d>622||(!state&&d>342))continue
    const visible=state===1||(state===2&&f.inside(f.trees[i],p,planes))
    if(!visible&&d>342)continue
    let bits=visible?EYE:0
    for(let k=0,r=10*i;k<5;k++,r+=2){
     if(d<rings[r])break
     if(d<rings[r+1])bits|=1<<k
    }
    main[i]=bits
   }
  }
 }
 reflect(slot,p,planes){
  const {f,returned}=this,mask=slot===3?this.cube:this.pane
  returned.fill(0)
  for(const cell of this.active){
   const state=f.noCull?1:classify(cell,p,planes)
   if(!state)continue
   const ids=cell.ids
   for(let j=0;j<ids.length;j++){
    const i=ids[j]
    if(mask[i]&&this.dist[i]<=511&&(state===1||f.inside(f.trees[i],p,planes)))returned[i]=mask[i]
   }
  }
 }
}

// Pack in survey order, followed by the hidden caster suffix. Static
// payloads are kept in compact arrays. Each slot owns its own destinations.
export function makeBatches(f){
 const n=f.trees.length
 const data=new Float32Array(n*32),bare=new Uint8Array(n)
 for(const t of f.trees){
  const p=t.i*32
  t.matrix.toArray(data,p)
  t.wood.toArray(data,p+16);t.color.toArray(data,p+19)
  data[p+22]=t.slope[0];data[p+23]=t.slope[1]
  for(let j=0;j<4;j++){
   if(t.chart)data[p+24+j]=t.chart[j]
   if(t.fall)data[p+28+j]=t.fall[j]
  }
  bare[t.i]=+(t.c==='bare')
 }
 for(let slot=0;slot<5;slot++)for(const g of f.lists[slot].items){
  g.writeWood=target(g.wood,g.match.length)
  g.writeLeaf=target(g.leaf,g.match.length)
  g.order=g.writeWood.order;g.fronds=g.writeLeaf.order
  g.starts=new Float64Array(g.match.length);g.ends=new Float64Array(g.match.length)
 }
 return {data,bare}
}
export function target(mesh,n){
 const a=mesh.geometry.attributes
 return {mesh,order:new Array(n),matrix:mesh.instanceMatrix.array,color:mesh.instanceColor.array,
   steps:a.stepsLOD.array,slope:a.bedSlope?.array,uv:a.stemUV?.array,age:a.season?.array}
}
export function place(dst,t,i,base,data,start,end,wood){
 dst.order[i]=t
 const j=i*16,m=dst.matrix
 for(let k=0;k<16;k++)m[j+k]=data[base+k]
 const c=base+(wood?16:19),o=i*3,col=dst.color
 col[o]=data[c];col[o+1]=data[c+1];col[o+2]=data[c+2]
 dst.steps[i*2]=start;dst.steps[i*2+1]=end
 if(wood){
  dst.slope[i*2]=data[base+22];dst.slope[i*2+1]=data[base+23]
  if(dst.uv)for(let k=0;k<4;k++)dst.uv[i*4+k]=data[base+24+k]
 }else if(dst.age)for(let k=0;k<4;k++)dst.age[i*4+k]=data[base+28+k]
}
function layout(g,number,slot){
 const reduced=slot!==0,glass=slot===2||slot===4
 const starts=g.starts,ends=g.ends,pass=g.pass
 for(let i=0;i<g.match.length;i++){
  const t=g.match[i],e=reduced?t.refl:t.edges
  starts[i]=glass&&pass===2?t.glassEdge:e[pass]
  ends[i]=glass&&pass===1?t.glassEdge:e[pass+1]
 }
 g.order.fill(null);g.fronds.fill(null)
 g.layout=number
}
// Diff each destination lane in the same order as the original draw.
// A hidden draw may wait through several updates before Three uploads it.
// Union the pending interval instead of dropping writes to a stale prefix.
export function dirtyRows(mesh,start,end){
 if(end<=start)return
 const push=attr=>{
  if(!attr)return
  const lo=start*attr.itemSize,hi=end*attr.itemSize
  const old=attr.updateRanges[0]
  if(old){
   const upper=Math.max(hi,old.start+old.count)
   old.start=Math.min(old.start,lo);old.count=upper-old.start
  }else attr.addUpdateRange(lo,hi-lo)
  attr.needsUpdate=true
 }
 push(mesh.instanceMatrix);push(mesh.instanceColor)
 const a=mesh.geometry.attributes
 push(a.stepsLOD);push(a.stemUV);push(a.season);push(a.bedSlope)
}
function finish(dst,n,start,end){
 const m=dst.mesh
 m.userData.allCount=n;m.count=m.userData.eyeCount;m.visible=m.count>0
 if(start<end)dirtyRows(m,start,end)
}
export function fillBatches(f,slot){
 const reduced=slot!==0
 const {bare,data}=f.payload
 const bits=reduced?(slot===1?f.cells.cube:f.cells.returned):f.cells.main
 const distances=f.cells.dist,trim=f.trimWood
 for(const g of f.lists[slot].items){
  if(g.layout!==f.layout)layout(g,f.layout,slot)
  let wi=0,li=0,woodStart=2147483647,leafStart=2147483647,woodEnd=0,leafEnd=0
  const w=g.writeWood,a=g.writeLeaf,starts=g.starts,ends=g.ends
  const ids=g.indices,match=g.match,bit=1<<g.pass,mask=bit|(reduced?0:EYE)
  for(let batch=0;batch<(reduced?1:2);batch++){
   const want=batch?bit:mask
   for(let ii=0;ii<ids.length;ii++){
    const id=ids[ii]
    if((bits[id]&mask)!==want)continue
    const t=match[ii],range=distances[id],lo=starts[ii],hi=ends[ii]
    if(!trim||(range>=lo-1.08&&range<=hi+1.08)){
     if(w.order[wi]!==t){
      if(woodStart>wi)woodStart=wi
      woodEnd=wi+1
      place(w,t,wi,id*32,data,lo,hi,true)
     }
     wi++
    }
    if(!bare[id]){
     if(a.order[li]!==t){
      if(leafStart>li)leafStart=li
      leafEnd=li+1
      place(a,t,li,id*32,data,lo,hi,false)
     }
     li++
    }
   }
   if(!batch){w.mesh.userData.eyeCount=wi;a.mesh.userData.eyeCount=li}
  }
  finish(w,wi,woodStart,woodEnd);finish(a,li,leafStart,leafEnd)
 }
}

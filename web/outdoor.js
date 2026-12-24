// Usdan, northern plaza. The packet contains several other structures.
// The source ranges in courtUsdan.ranges.json identify the October bed,
// the two armatures, and the separate two-sided canvas in the room batch.
// Day's source model and all furniture colliders remain authoritative.
const key='nearUsdan_4_-1.8.-1'
const bedFaces=93055,shoots=1859,stemFaces=2*shoots,clothFaces=512
export const packet='nearUsdan_4_-1'
const requireRange=ok=>{if(!ok)throw Error('Usdan 秋季花坛或桌椅索引已改变')}
export function dormant(model,type,points,indices,tone){
 if(model!==key)return
 if(type==='usdRoom'){
  requireRange(points.length===3*2552&&indices.length===3*1276)
  const start=3*clothFaces
  for(let i=0;i<indices.length;i++)requireRange((indices[i]<1024)===(i<start))
  return {start,size:indices.length-start,changes:[],cloth:clothFaces}
 }
 if(type!=='hue')return
 requireRange(points.length===3*212595&&indices.length===3*98407)
 // These are the original shoots, including their rooted ends. Retain
 // every one. The autumn leaves and flowers are above the pruning cut.
 const stalks=points.slice(0,shoots*12)
 const pigment=tone?.slice(0,shoots*16)
 let seed=650219
 for(let i=0;i<shoots;i++){
  const base=i*12
  requireRange(indices[6*i]===4*i&&indices[6*i+5]===4*i+3)
  const a=stalks[base+1],b=stalks[base+7]
  requireRange(b>a&&b-a<.435)
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  // The 26–38 stems of each plant have a common root. Give the clump
  // one cut height, with a few exposed stubs over the short growth.
  // Root coordinates use both edges of the original stem quad.
  const east=Math.round((stalks[base]+stalks[base+3])*50)
  const south=Math.round((stalks[base+2]+stalks[base+5])*50)
  let patch=Math.imul(east,73856093)^Math.imul(south,19349663)
  patch=Math.imul(patch^(patch>>>15),0x7feb352d)
  const cut=.17+.22*((patch>>>0)/4294967296)
  const length=seed/4294967296
  const left=.037+.026*((seed&1023)/1024)+cut*length**3.6
  for(let j=0;j<6;j++){
   const root=stalks[base+(j<3?j+3:j-3)]
   stalks[base+6+j]=root+left*(stalks[base+6+j]-root)
  }
  // A dry stem is about five millimetres across. Preserve the centre
  // line and the two rooted ends instead of translating the plant.
  const width=.44+.24*((seed>>>9&511)/512)
  for(let j=0;j<12;j+=6)for(let k=base+j;k<base+j+3;k++){
   const mid=(stalks[k]+stalks[k+3])*.5
   const half=(stalks[k]-mid)*width
   stalks[k]=mid+half;stalks[k+3]=mid-half
  }
  if(pigment){
   const scale=.71+.67*((seed&65535)/65535)
   for(let j=16*i;j<16*i+16;j+=4){
    // Linear colours. Keep the original fourth component (detail range).
    pigment[j]=.264*scale;pigment[j+1]=.149*scale;pigment[j+2]=.063*scale
   }
  }
 }
 // The detachable poles, ribs and rims are stored for winter. The
 // mounting sleeves, tabletops, feet and eight chairs remain in place.
 const use=indices.slice(3*(bedFaces-stemFaces))
 use.set(indices.subarray(0,3*stemFaces))
 let n=3*stemFaces,post=0,rim=0
 for(let i=3*bedFaces;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  requireRange(Math.min(a,b,c)>=201003)
  if(a>=204027&&a<209011&&Math.max(points[3*a+1],points[3*b+1],points[3*c+1])>13.25){
   if(a<205611)post++;else rim++
   continue
  }
  use[n++]=a;use[n++]=b;use[n++]=c
 }
 requireRange(post===480&&rim===640)
 const start=indices.length-n
 const changes=[['index',start,use.subarray(0,n)],['position',0,stalks]]
 if(pigment)changes.push(['_tone',0,pigment])
 return {start,size:n,changes,post,rim,shoots}
}
// Use precisely the same subset for sky visibility and the light bake.
// Called by the offline survey only, on its own decoded arrays.
export function outdoorScan(model,type,v,ix){
 const plan=dormant(model,type,v,ix)
 if(!plan)return ix
 for(const [name,start,chunk] of plan.changes)(name==='index'?ix:v).set(chunk,start)
 return ix.subarray(plan.start,plan.start+plan.size)
}
// A packet may leave the scene, be parked, or return in another season.
// Never pin it in memory. Both vertex and index buffers retain their
// allocation, only the modified ranges travel across the WebGL boundary.
export class OutdoorSeason{
 constructor(){this.known=new WeakMap()}
 use(o,night){
  if(!o.isMesh||(o.userData.id??o.parent?.userData.id)!==key)return
  const g=o.geometry
  let s=this.known.get(g)
  if(!s){
   if(!night)return
   const a=g.attributes
   const type=a.position.count===212595?'hue':a.position.count===2552?'usdRoom':''
   if(!type)return
   requireRange(a._tone?.count===a.position.count&&g.drawRange.start===0&&g.drawRange.count===Infinity)
   const plan=dormant(key,type,a.position.array,g.index.array,a._tone.array)
   const edits=plan.changes.map(([name,at,winter])=>{
    const buf=name==='index'?g.index:a[name]
    return {buf,at,winter,october:buf.array.slice(at,at+winter.length)}
   })
   this.known.set(g,s={edits,start:plan.start,size:plan.size,on:false})
  }
  if(night===s.on)return
  for(const {buf,at,winter,october}of s.edits){
   buf.array.set(night?winter:october,at)
   buf.clearUpdateRanges()
   buf.addUpdateRange(at,winter.length)
   buf.needsUpdate=true
  }
  if(night)g.setDrawRange(s.start,s.size)
  else g.setDrawRange(0,Infinity)
  s.on=night
 }
 visit(world,night){
  world.objects[packet]?.traverse(o=>this.use(o,night))
 }
}

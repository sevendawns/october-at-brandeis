// Limit a reflected view to the actual water surface. A hull of the shoreline
// covers its curved return, the contour under the coping and every inlet.
// Clip in homogeneous space, including where the near plane cuts the bank.
import * as T from 'three'
function hull(geometry){
 const a=geometry.getAttribute('position'),p=[]
 for(let i=0;i<a.count;i++)p.push([a.getX(i),a.getY(i)])
 p.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
 function half(p){
  const ring=[]
  for(let c of p){
   while(ring.length>=2&&turn(ring[ring.length-2],ring.at(-1),c)<=0)ring.pop()
   ring.push(c)
  }
  ring.pop()
  return ring
 }
 return half(p).concat(half(p.reverse())).map(p=>new T.Vector4(p[0],p[1],0.,1.))
}
const clips=[p=>p.w-.018,p=>p.x+p.w,p=>p.w-p.x,p=>p.y+p.w,p=>p.w-p.y]
export class LakeArea{
 constructor(lake){
  this.lake=lake
  this.hull=hull(lake.geometry)
  this.matrix=new T.Matrix4()
  this.a=[];this.b=[];this.store=[]
  this.whole=new URLSearchParams(location.search).has('wholewater')
 }
 view(cam){
  const lake=this.lake,M=this.matrix
  const target=lake.getRenderTarget()
  let left=-1,right=1,bot=-1,top=1
  if(!this.whole){
   M.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(lake.matrixWorld)
   let a=this.a,b=this.b
   let id=0
   const next=()=>this.store[id++]??(this.store[id-1]=new T.Vector4())
   a.length=0
   for(let p of this.hull)a.push(next().copy(p).applyMatrix4(M))
   for(const distance of clips){
    if(a.length<3)return null
    b.length=0
    let last=a.at(-1),v=distance(last)
    for(const p of a){
     let q=distance(p)
     if((v<0)!==(q<0))b.push(next().lerpVectors(last,p,v/(v-q)))
     if(q>=0)b.push(p)
     last=p;v=q
    }
    const tmp=a;a=b;b=tmp
   }
   if(a.length<3)return null
   const u=cam.projectionMatrix.elements[8]
   left=bot=1;right=top=-1
   for(let p of a){
    const x=-p.x/p.w-2*u,y=p.y/p.w
    left=Math.min(left,x);right=Math.max(right,x);bot=Math.min(bot,y);top=Math.max(top,y)
   }
   // Integer raster cells and a halo for the rippled reflection,
   // including the fountain near the lower pond.
   left=Math.max(-1,Math.floor(8*left-.32)/8);right=Math.min(1,Math.ceil(8*right+.32)/8)
   bot=Math.max(-1,Math.floor(8*bot-1.44)/8);top=Math.min(1,Math.ceil(8*top+1.44)/8)
  }
  // Keep the original fragment origin as well as the footprint. A 648px
  // target has half-pixel sixteenths. The sharpest reflections would
  // change their sample locations if only the span were rounded.
  const W=target.width,H=target.height
  const x0=Math.floor((1.+left)*.5*W),y0=Math.floor((1.+bot)*.5*H)
  const x1=Math.ceil((1.+right)*.5*W),y1=Math.ceil((1.+top)*.5*H)
  const w=x1-x0,h=y1-y0
  target.scissor.set(x0,y0,w,h);target.scissorTest=true
  return cam
 }
}
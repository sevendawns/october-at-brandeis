// Single collision and height model for free walking, map routing and
// pre-flight path tests. No graphics objects, file system or DOM dependencies.
const kFor=(x,y)=>'t'+(Math.floor(x/192+.5)+2)+(Math.floor(y/160+.5)+5)
export const ptInside=(x,y,ring)=>{
 let result=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j]
  if((a[1]>y)!=(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])result=!result
 }
 return result
}
const onSlab=(p,x,y)=>!p[9]||(ptInside(x,y,p[9][0])&&!p[9].some((r,j)=>j>0&&ptInside(x,y,r)))
const floorZ=(p,q)=>p[8]?p[7]+q*p[8]:p[7]
const cell=(x,y)=>Math.floor(x/12)*8192+Math.floor(y/12)
const empty=[]
const hillside=[7.5,15,22.5].map(deg=>[Math.cos(deg*Math.PI/180),Math.sin(deg*Math.PI/180)])
function insert(hash,obj,l,b,r,t){
 for(let i=Math.floor(l/12);i<=Math.floor(r/12);i++)for(let j=Math.floor(b/12);j<=Math.floor(t/12);j++){
  const id=i*8192+j
  if(!hash.has(id))hash.set(id,[])
  hash.get(id).push(obj)
 }
}
function collide(x,y,r,ring){
 let hit=0
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy
  let t=d?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/d)):0
  if((x-a[0]-dx*t)**2+(y-a[1]-dy*t)**2<r*r)return true
 }
 return false
}
// The canopy fill east of Harlan put a trunk in the open at (-5.8,23.3).
// Retain the one tree at the low-return cluster by the gable. This is an
// estimate, not a measured 2016 stem. Keep the survey row stable for the
// seasonal atlases and change both the collision and rendered instance.
// Wall coefficients are from tools/prune.py, recomputed at the new base.
function harlanSurvey(cfg){
 const i=cfg.trees.findIndex(t=>t[5]===196187&&t[0]===-5.8&&t[1]===23.3&&t[6]===2)
 if(i<0)return cfg
 const trees=cfg.trees.slice()
 trees[i]=[-7.94,23.87,...trees[i].slice(2)]
 const wall=[-.084352941,-.560969291,-.314166648,-1.735387542,1.117467901,.523686144,16.466613889,4.58623366]
 return {...cfg,trees,treeForms:{...cfg.treeForms,196187:{form:2,spin:296*Math.PI/180,lift:3.265,wall}}}
}
export class Footing{
 constructor(cfg,tiles){
  cfg=harlanSurvey(cfg)
  this.cfg=cfg
  // The east drive was reconciled after the canopy infill. Keep its
  // survey slots (also indices into the winter light and pruning tables).
  // No root, collision or drawable instance at the fictitious tree.
  this.omittedTrees=new Set()
  cfg.trees.forEach(([x,y,,,colour,seed,mode],i)=>{
   if(x===407.16&&y===-96.81&&colour==='russet'&&seed===207259&&mode===2)this.omittedTrees.add(i)
  })
  this.tiles=new Map(tiles.map(t=>[t.key,t]))
  this.bodies=[]
  for(const body of cfg.collision)for(const poly of body.polys){
   const xs=poly[0].map(p=>p[0]),ys=poly[0].map(p=>p[1])
   this.bodies.push({id:body.id,sole:body.sole,poly,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)})
  }
  this.trunks=cfg.trees.filter((_,i)=>!this.omittedTrees.has(i)).map(([x,y,h,r,c,seed])=>[x,y,cfg.treeForms?.[seed]?.radius??(c==='shrub'?r*.45:Math.max(.108,.052*r))])
  this.solidIndex=new Map();this.treeIndex=new Map();this.padIndex=new Map()
  for(let b of this.bodies)insert(this.solidIndex,b,b.x0-1.25,b.y0-1.25,b.x1+1.25,b.y1+1.25)
  for(let tr of this.trunks){
   const [x,y,r]=tr,w=r+1.25
   insert(this.treeIndex,tr,x-w,y-w,x+w,y+w)
  }
 }
 async loadTopography(json,heights){
  const pads=json('landings'),districts=json('districts')
  const main=Array.from(this.tiles.values(),async t=>{t.data=await heights(t.key)})
  const finer=['shore','kane','fellows','ledge','eastface']
  const patches=finer.map(async name=>{
   const t=await json('height/'+name)
   t.data=await heights(t.key)
   this[name]=t
  })
  await Promise.all([...main,...patches])
  this.pads=await pads
  this.districts=await districts
  this.pads.push(...(this.cfg.pads||[]),...this.districts.pads)
  for(let p of this.pads){
   const [x,y,a,b,l,r,w]=p,reach=Math.hypot(Math.max(Math.abs(l),Math.abs(r)),w)+.44
   insert(this.padIndex,p,x-reach,y-reach,x+reach,y+reach)
  }
 }
 apron(x,y,margin=.08){
  const dx=x+54.09,dy=y+22.53
  if(Math.abs(.41410437*dx+.91022941*dy+.782)<4.18+margin&&.91022941*dx-.41410437*dy>=-1.44-margin&&.91022941*dx-.41410437*dy<1.521+margin)return true
  for(const p of this.padIndex.get(cell(x,y))||empty){
   let u=x-p[0],v=y-p[1],q=u*p[2]+v*p[3]
   if(q>=p[4]-margin&&q<p[5]+margin&&Math.abs(v*p[2]-u*p[3])<p[6]+margin&&onSlab(p,x,y))return true
  }
  return false
 }
 stacked(x,y){
  for(const p of this.padIndex.get(cell(x,y))||empty){
   if(p[10]==='deck'&&onSlab(p,x,y))return true
  }
  return false
 }
 get(x,y,last=Infinity){
  const dx=x+54.09,dy=y+22.53
  const along=.91022941*dx-.41410437*dy,side=.41410437*dx+.91022941*dy+.782
  if(Math.abs(side)<4.18&&along>=-1.44&&along<1.521)return 5.21-.161*Math.floor((along+1.44)/.329)
  const a=(x>=-92&&x< -32&&y>=-183&&y< -121)?this.kane:(x>=this.shore.rect[0]&&x<this.shore.rect[2]&&y>=this.shore.rect[1]&&y<this.shore.rect[3])?this.shore:(x>=317&&x<354&&y>=-193&&y< -162)?this.ledge:(x>=409&&x<432&&y>=-190&&y< -165)?this.eastface:(x>=24&&x<58&&y>=-238&&y< -182)?this.fellows:this.tiles.get(kFor(x,y))
  if(!a)return -25
  const w=a.w||192/a.step+1,h=a.h||160/a.step+1
  const u=(x-a.rect[0])/a.step,v=(y-a.rect[1])/a.step
  const i=Math.max(0,Math.min(Math.floor(u),w-2)),j=Math.max(0,Math.min(Math.floor(v),h-2))
  const b=i+j*w,t=u-i,s=v-j,d=a.data
  let z=(t+s<=1?d[b]*(1-t-s)+t*d[b+1]+s*d[b+w]:d[b+w+1]*(s+t-1)+(1-t)*d[b+w]+(1-s)*d[b+1])/500
  const pads=this.padIndex.get(cell(x,y))
  if(pads)for(let j=0;j<pads.length;j++){
   const p=pads[j],u=x-p[0],v=y-p[1],q=u*p[2]+v*p[3]
   if(q>=p[4]&&q<p[5]&&Math.abs(v*p[2]-u*p[3])<p[6]&&onSlab(p,x,y)){
    const at=floorZ(p,q)
    if(p[10]!=='deck'||at<=last+1.58)z=Math.max(z,at)
   }
  }
  return z
 }
 blocked(x,y,r=.31,last){
  if(!ptInside(x,y,this.cfg.site))return 'boundary'
  const slot=cell(x,y)
  for(const b of r<=1.25?this.solidIndex.get(slot)||empty:this.bodies){
   if(x+r<b.x0||x-r>b.x1||y+r<b.y0||y-r>b.y1||b.stored)continue
   if(b.sole){
    const foot=last??this.get(x,y)
    if(foot<b.sole[0]||foot>b.sole[1])continue
   }
   if(collide(x,y,r,b.poly[0])||(ptInside(x,y,b.poly[0])&&!b.poly.slice(1).some(p=>ptInside(x,y,p)&&!collide(x,y,r,p))))return b.id
  }
  const here=r<=1.25?this.treeIndex.get(slot)||empty:this.trunks
  for(let i=0;i<here.length;i++){
   const a=here[i]
   if((x-a[0])**2+(y-a[1])**2<(r+a[2])**2)return 'trunk'
  }
  return null
 }
 // The centre of the walker already has a 31 cm margin. At a failed step,
 // use the tangent of that *same* contact, not one of the world axes.
 contact(x,y,nx,ny,here,cx=x,cy=y){
  const id=this.blocked(nx,ny,.31,here)
  if(!id)return
  const slot=cell(nx,ny)
  let best=Infinity,tx=0,ty=0
  const ring=path=>{
   for(let j=1;j<path.length;j++){
    const a=path[j-1],dx=path[j][0]-a[0],dy=path[j][1]-a[1]
    const w=dx*dx+dy*dy
    if(!w)continue
    const u=cx-a[0],v=cy-a[1],t=Math.max(0,Math.min(1,(u*dx+v*dy)/w))
    const rx=u-t*dx,ry=v-t*dy,d=rx*rx+ry*ry
    if(d<best){
     best=d
     if(id!=='boundary'&&(t===0||t===1)){tx=a[1]+t*dy-y;ty=x-a[0]-t*dx}
     else {tx=dx;ty=dy}
    }
   }
  }
  if(id==='boundary')ring(this.cfg.site)
  else if(id==='trunk'){
   for(const [u,v,r] of this.treeIndex.get(slot)||empty){
    if((nx-u)**2+(ny-v)**2>=(r+.31)**2)continue
    const d=Math.hypot(x-u,y-v)-r
    if(d<best){best=d;tx=y-v;ty=u-x}
   }
  }else for(const b of this.solidIndex.get(slot)||empty){
   if(b.id!==id||b.sole&&(here<b.sole[0]||here>b.sole[1]))continue
   for(const path of b.poly)ring(path)
  }
  const s=Math.hypot(tx,ty)
  if(s>1e-8)return [tx/s,ty/s]
 }
 stride(x,y,dx,dy,sole,depth=0){
  const nx=x+dx,ny=y+dy
  if(this.canMove(x,y,nx,ny,sole))return [nx,ny]
  const s=Math.hypot(dx,dy)
  if(s<1e-8)return [x,y]
  const tangent=this.contact(x,y,nx,ny,this.get(x,y,sole))
  if(!tangent){
   // On a continuous bank near the grade limit, let the step slip a
   // little toward the contour instead of snapping to a world axis.
   // No assistance on landings, risers or abrupt ledges. The camera
   // heading is unchanged and every candidate takes the full slope test.
   const z=this.get(x,y,sole),rise=this.get(nx,ny,z)-z
   if(s>.001&&Math.abs(rise)<1.08*s&&!this.apron(nx,ny,.32)){
    const acrossX=-.11*dy/s,acrossY=.11*dx/s
    const side=this.get(x+acrossX,y+acrossY,z)-this.get(x-acrossX,y-acrossY,z)
    if(Math.abs(side)>.009&&Math.abs(rise)>.25*s){
     const sign=side*rise>0?-1:1
     for(const [cs,sn] of hillside){
      const u=x+cs*dx-sign*sn*dy,v=y+cs*dy+sign*sn*dx
      if(this.canMove(x,y,u,v,z)&&!this.blocked(u,v,.31,this.get(u,v,z)))return [u,v]
     }
    }
   }
   // Both components may be walkable when the diagonal crosses a slope
   // limit. Keep the one closest to the requested heading, not east first.
   const north=Math.abs(dy)>Math.abs(dx)
   if(north&&this.canMove(x,y,x,ny,sole))return [x,ny]
   if(dx&&this.canMove(x,y,nx,y,sole))return [nx,y]
   if(!north&&dy&&this.canMove(x,y,x,ny,sole))return [x,ny]
   return [x,y]
  }
  let lo=0,hi=1
  for(let k=0;k<6;k++){
   const m=(lo+hi)*.5
   if(this.canMove(x,y,x+dx*m,y+dy*m,sole))lo=m
   else hi=m
  }
  const a=x+dx*lo,b=y+dy*lo
  const z=this.get(a,b,sole)
  // At a concave joint the first tangent may enter an adjoining segment.
  // Test that second constraint too, always against the original request.
  let t=lo?this.contact(a,b,nx,ny,z)||tangent:tangent
  for(let j=0;j<2&&t;j++){
   const [u,v]=t,along=(u*dx+v*dy)/s
   // Stop at a frontal wall. Fade to a full step for glancing contact.
   const f=Math.max(0,Math.min(1,(Math.abs(along)-.19)/.31))
   if(!f)return [a,b]
   const remain=s*(1-lo)*Math.sign(along)*f*f*(3-2*f)
   const tx=a+u*remain,ty=b+v*remain
   if(this.canMove(a,b,tx,ty,z)&&!this.blocked(tx,ty,.31,this.get(tx,ty,z)))return [tx,ty]
   if(!j)t=this.contact(a,b,tx,ty,z,tx,ty)
  }
  // Split a step spanning several short shore segments, not a head-on
  // wall. The two contacts never spend more than the original distance.
  if(depth<3&&s>.002){
   const [cx,cy]=this.stride(x,y,dx*.5,dy*.5,sole,depth+1)
   if(cx!==x||cy!==y)return this.stride(cx,cy,dx*.5,dy*.5,this.get(cx,cy,sole),depth+1)
  }
  return [a,b]
 }
 canMove(x,y,nx,ny,last){
  const here=this.get(x,y,last)
  if(this.blocked(nx,ny,.31,here))return false
  const step=Math.hypot(nx-x,ny-y)
  // A tiny lateral component of a slide can still cross the exact edge
  // of a raised landing. Check the riser before the zero-distance guard.
  if(Math.abs(this.get(nx,ny,here)-here)>.235)return false
  if(step<.0001)return true
  let dx=(nx-x)/step,dy=(ny-y)/step
  const approach=this.get(nx-dx*.22,ny-dy*.22,here),beyond=this.get(nx+dx*.22,ny+dy*.22,here)
  if(Math.abs(beyond-approach)<.331)return true
  // A 44 cm stride can bridge *two* risers on shorter historic stairs.
  // Check the current tread and each half-stride separately. A ledge is still impassable.
  const pads=this.padIndex.get(cell(nx,ny))
  if(!pads)return false
  for(const p of pads){
   const u=nx-p[0],v=ny-p[1],q=u*p[2]+v*p[3]
   if(q>=p[4]&&q<p[5]&&Math.abs(v*p[2]-u*p[3])<p[6]&&onSlab(p,nx,ny)){
    const z=this.get(nx,ny,here)
    if(p[10]&&floorZ(p,q)>z+1.58)continue
    return Math.max(Math.abs(z-approach),Math.abs(beyond-z))<.204&&Math.abs(z-floorZ(p,q))<.041
   }
  }
  return false
 }
}

import * as T from 'three'
// Parts share leaf indices and attributes with the registered grove.
// Only translated vertices, nearby wood and per-instance arrays are unique.
export function share(geometry){
 const g=new T.BufferGeometry()
 g.setIndex(geometry.index)
 for(const [attr,v] of Object.entries(geometry.attributes)){
  if(attr!=='stepsLOD'&&attr!=='bedSlope'&&attr!=='season')g.setAttribute(attr,v)
 }
 return g
}
// Set back only growth that would meet a wall, releasing it above the
// eaves. Local analytic Jacobian matches blender/pruning.py in ENU.
function setback(base,plan){
 if(plan.length>8){
  if(plan.length%8)throw Error('墙体分段缺失')
  for(let j=0;j<plan.length;j+=8)base=setback(base,plan.slice(j,j+8))
  return base
 }
 const [a,b,u,v,d,width,cap,rise]=plan
 const g=share(base),p=g.attributes.position,n=g.attributes.normal
 const position=new Float32Array(p.array),normal=new Float32Array(n.array)
 for(let i=0;i<position.length;i+=3){
  const x=position[i],z=position[i+1],y=-position[i+2]
  const q=(width+.249-d-a*x-b*y)/width
  if(q<=0||z>=cap+rise)continue
  const t=Math.max(0,(z-cap)/rise),gate=1-t*t*(3-2*t)
  const h=width*q*q/(1+q)
  position[i]+=h*gate*u
  position[i+2]-=h*gate*v
  const slope=(1/((1+q)*(1+q))-1)*gate
  const vertical=h*6*t*(t-1)/rise
  const j=(normal[i]*u-normal[i+2]*v)/(1+slope)
  const X=normal[i]-a*slope*j,Y=normal[i+1]-vertical*j,Z=normal[i+2]+b*slope*j
  const r=1/Math.sqrt(Math.max(1e-20,X*X+Y*Y+Z*Z))
  normal[i]=X*r;normal[i+1]=Y*r;normal[i+2]=Z*r
 }
 g.setAttribute('position',new T.BufferAttribute(position,3))
 g.setAttribute('normal',new T.BufferAttribute(normal,3))
 g.deleteAttribute('budOffset')
 return g
}
// Continuous stem and lower-crown deformation. Same Jacobian and metric
// thresholds as blender/pruning.py. One buffer per occupied height class.
function crownbase(base,gain,leaf){
 const g=share(base),attr=g.attributes
 const p=new Float32Array(attr.position.array),n=new Float32Array(attr.normal.array)
 const u=leaf?null:new Float32Array(attr.uv.array),l=attr.uv1.array
 const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>v*v*(3-2*v)
 for(let i=0,j=0;i<p.length;i+=3,j+=2){
  const x=p[i],y=p[i+2],z=p[i+1],r=Math.hypot(x,y)
  const t=clamp((z-.309)/1.474),q=(!leaf&&Math.abs(l[j+1]-.47)<.003)?0:clamp((r-.274)/1.271),s=clamp((z-1.92)/14.39)
  const core=smooth(t),off=smooth(q),top=1.-smooth(s)
  const mix=core+off*(1.-core)
  const dz=gain*mix*top
  const h=1+gain*(top*(1.-off)*6*t*(1.-t)/1.474-mix*6*s*(1.-s)/14.39)
  p[i+1]+=dz
  const w=n[i+1]/h
  const dr=w*gain*top*(1.-core)*6*q*(1.-q)/(1.271*Math.max(r,1e-8))
  const a=n[i]-x*dr,b=n[i+2]-y*dr
  const m=1/Math.max(1e-10,Math.hypot(a,b,w))
  n[i]=a*m;n[i+1]=w*m;n[i+2]=b*m
  if(!leaf&&Math.abs(l[j+1]-.47)<.003)u[j+1]-=dz
 }
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setAttribute('normal',new T.BufferAttribute(n,3))
 if(u)g.setAttribute('uv',new T.BufferAttribute(u,2))
 g.deleteAttribute('budOffset')
 return g
}
export async function nearbyTrees(json,model){
 if(new URLSearchParams(globalThis.location?.search).has('originaltrees'))return null
 const trimmed=new Map(),growing=new Map()
 const fixed=new URLSearchParams(location.search).has('everfull')
 const [stages,bytes,walls,layout,woodpack,buf,lift,stems,brush,shootpack,stands]=await Promise.all([
  fixed?null:json('trees/fall'),
  fixed?null:fetch('assets/trees/fall.bin').then(r=>{if(!r.ok)throw Error('缺少物候数据');return r.arrayBuffer()}),
  json('trees/setback'),json('trees/grove'),model('arborCourt'),
  fetch('assets/trees/buds.bin').then(res=>{if(res.ok)return res.arrayBuffer();throw Error('缺少枝梢位置')}),
  new URLSearchParams(location.search).has('lowbranch')?{}:json('trees/underbranch'),
  new URLSearchParams(location.search).has('nobudwood')?null:json('trees/petiole'),
  json('trees/thicket'),model('arborThicket'),
  new URLSearchParams(location.search).has('oldgardens')?{}:json('trees/districts')])
 const sites=new Map()
 for(const {plants} of Object.values(stands)){
  for(const row of plants){
   if(sites.has(row.i))throw Error('植被索引重复 '+row.i)
   sites.set(row.i,row)
  }
 }
 if(stages&&stages.bytes!==bytes.byteLength)throw Error('物候长度不匹配')
 const packets=new Map()
 const shifts=new Int16Array(buf),wood=new Map(),crown=new Map()
 if(buf.byteLength!==layout.bytes)throw Error('枝梢长度不匹配')
 woodpack.traverse(o=>{
  if(!o.isMesh||o.material.name!=='bark')return
  const key=o.name.match(/^court(\d+)_(\d+)/)
  if(!key)throw Error('未识别的样区树形 '+o.name)
  const [,kind,j]=key,band=j==='5'?4:0
  wood.set(Number(kind)*10+band,o.geometry)
 })
 if(wood.size!==Object.keys(layout.forms).length*2)throw Error('树形计数不符 '+wood.size)
 const thickets=[new Map(),new Map(),new Map(),null,new Map()]
 for(const node of shootpack.children){
  const key=node.name.match(/^thicket(\d+)_(\d+)/)
  if(!key)throw Error('未识别的灌木形态 '+node.name)
  thickets[Number(key[2])].set(Number(key[1]),node)
 }
 for(const bucket of thickets)if(bucket&&bucket.size!==Object.keys(brush.forms).length)throw Error('灌木层级数量不符')
 return {
  layout,walls,stages,lift,stems,thickets,brush,sites,
  // Deforming a sheet and then finding its socket does not in general
  // give the same point as deforming its socket. Re-join to the first
  // actual wood ring after the non-linear wall and crown transforms.
  fit(kind,bark,leaves,form=layout.forms[kind]){
   if(!layout.anchors)return
   const ix=form.firstRingFace*3
   const base=Math.min(...bark.index.array.slice(ix,ix+18))
   const axis=bark.attributes.position.array,a=leaves.attributes
   const p=a.position.array
   for(let j=0;j<form.shoots;j++){
    const seed=9*j+4
    const tile=Math.floor(a.uv.getX(seed)*4)+4*Math.floor(a.uv.getY(seed)*4)
    const [u,v]=layout.anchors[tile]
    const key=Math.floor(2*u),x=2*u-key,y=2*v,d=Math.min(x,y)
    for(let k=0;k<3;k++){
     const h=27*j+3*key+k,l=27*j+3*base+k
     const prev=p[h]*(1-x-y+d)+p[h+3]*(x-d)+p[h+9]*(y-d)+p[h+12]*d
     const delta=(axis[l]+axis[l+3]+axis[l+6])/3-prev
     for(let i=27*j+k;i<27*j+27;i+=3)p[i]+=delta
    }
   }
  },
  // Wall setbacks are nonlinear. Seat each 4.2% socket on the closest
  // of the four segments of its own deformed shoot. Translate all six
  // vertices as a unit to leave the measured blade fold unchanged.
  fitTips(bark,leaves,form){
   const count=form.shoots,p=leaves.attributes.position.array
   const b=bark.attributes.position.array
   if(count*16*18!==p.length)throw Error('近叶与枝梢数量不符')
   const axis=new Float64Array(15)
   for(let j=0;j<count;j++){
    const z=b.length-(count-j)*45
    for(let k=0;k<15;k++){
     const o=z+Math.floor(k/3)*9+k%3
     axis[k]=(b[o]+b[o+3]+b[o+6])/3
    }
    for(let l=0;l<16;l++){
     const i=18*(l*count+j)
     const a=.958*p[i+3]+.042*p[i+12],h=.958*p[i+4]+.042*p[i+13],q=.958*p[i+5]+.042*p[i+14]
     let best=1e4,X=0,Y=0,Z=0
     for(let k=0;k<12;k+=3){
      const dx=axis[k+3]-axis[k],dy=axis[k+4]-axis[k+1],dz=axis[k+5]-axis[k+2]
      const x=a-axis[k],y=h-axis[k+1],z=q-axis[k+2]
      const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz)))
      const u=t*dx-x,v=t*dy-y,w=t*dz-z,d2=u*u+v*v+w*w
      if(d2<best){best=d2;X=u;Y=v;Z=w}
     }
     for(let k=i;k<i+18;k+=3){p[k]+=X;p[k+1]+=Y;p[k+2]+=Z}
    }
   }
  },
  grow(band,leaf,base,gain){
   if(!gain)return base
   // A pine and a bare broadleaf can now use the same crown clearance.
   const key=[base.id,band,leaf,gain].join('/')
   if(!growing.has(key))growing.set(key,crownbase(base,gain,leaf))
   return growing.get(key)
  },
  trim(t,band,leaf,base){
   const id=(t.s*10+band)*2+Number(leaf)
   if(!trimmed.has(id))trimmed.set(id,setback(base,t.wall))
   return trimmed.get(id)
  },
  has:(kind,band)=>kind===4||wood.has(kind*10+band)||!!stages?.bands[kind*10+band],
  contains(x,y){
   const [l,b,r,t]=layout.range
   return x>=l&&x<=r&&y>=b&&y<=t
  },
  select(kind,band,leaf,base){
   if(!leaf){
    const key=kind*10+band
    if(wood.has(key))return wood.get(key)
    if(!packets.has(key))packets.set(key,share(base))
    return packets.get(key)
   }
   const key=kind*10+band
   if(crown.has(key))return crown.get(key)
   const g=share(base)
   if(band===4||band===0&&layout.forms[kind]?.origin!==undefined){
    const data=layout.forms[kind]
    const [offset,buds,span]=band===4?[data.offset,data.buds,6]:[data.origin,data.shoots,9]
    const src=g.getAttribute('position')
    if(src.count!==buds*span||src.itemSize!==3)throw Error('叶柄与枝条不匹配 '+kind)
    const values=new Float32Array(src.array)
    const scale=1/layout.units
    // The metric offset lives in ENU, while these GLB vertices use Y-up.
    for(let j=0;j<buds;j++){
     const i=offset+j*3
     const dx=shifts[i]*scale,dy=shifts[i+2]*scale,dz=-shifts[i+1]*scale
     for(let p=j*span*3,end=p+span*3;p<end;p+=3){
      values[p]+=dx;values[p+1]+=dy;values[p+2]+=dz
     }
    }
    g.setAttribute('position',new T.BufferAttribute(values,3))
    g.deleteAttribute('budOffset')
   }
   const info=stages?.bands[key]
   if(info){
    const [index,total,span]=info
    const rows=new Uint8Array(bytes,index,total*2)
    const values=new Uint8Array(total*span*2)
    if(g.attributes.position.count!==total*span)throw Error('叶量与树形不匹配')
    for(let j=0,k=0;j<rows.length;j+=2){
     for(let h=0;h<span;h++){
      values[k++]=rows[j];values[k++]=rows[j+1]
     }
    }
    g.setAttribute('ageBand',new T.BufferAttribute(values,2,true))
   }
   crown.set(key,g)
   return g
  }
 }
}

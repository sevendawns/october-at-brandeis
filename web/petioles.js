import * as T from 'three'
import {ambientCube} from './volume.js'
import {air,occlusion,output} from './light.js'

// Real 3D cross sections over the scanned petiole. No screen-facing
// vectors. The central crease and both sides follow the original fold,
// including its diagonal and the wind deformation of base and tip.
const vertex=/*glsl*/`
 ${ambientCube}
 uniform vec4 petiole[168];
 uniform vec3 visitor;
 uniform float clockTime;
 attribute vec4 foot,peak,leftSide,rightSide;
 varying vec3 P,N,irradiance;
 varying vec3 pigment;
 varying float amount;
 vec3 moveBlade(vec3 pos,vec3 origin,float factor,float t,vec2 wind,float tip){
  vec3 p=(modelMatrix*vec4(pos,1.)).xyz;
  float sway=clamp(pos.y/18.,0.,1.)*factor;
  p.xz+=wind*sway*vec2(sway,1.);
  float twitch=.014*sin(p.x*1.37+p.z*.32+t*2.53)+.012*sin(p.z*2.25+p.x*.46+t*3.61);
  p.xy+=vec2(.82,1.02)*factor*.68*tip*twitch;
  return p;
 }
 void main(){
  vec3 origin=modelMatrix[3].xyz;
  int id=int(foot.w)*7+int(position.y);
  vec4 stem=petiole[id];
  float factor=clamp(abs(modelMatrix[1].y)*1.85,.17,1.);
  float t=clockTime*.82;
  float gust=sin(t*1.81+origin.x*.108+origin.z*.156)+.63*sin(t*.67+origin.z*.72);
  vec2 wind=vec2(.046*gust,.032*sin(t+origin.z*.91));
  vec3 base=moveBlade(foot.xyz,origin,factor,t,wind,0.);
  vec3 tip=moveBlade(peak.xyz,origin,factor,t,wind,1.);
  bool neg=stem.y<0.;
  vec3 arm=neg?moveBlade(leftSide.xyz,origin,factor,t,wind,1.)-tip:moveBlade(rightSide.xyz,origin,factor,t,wind,0.)-base;
  vec3 socket=mix(base,tip,.042);
  vec3 p=mix(base,tip,stem.x)+arm*abs(stem.y);
  vec3 tangent=normalize(tip-base+(neg?-arm:arm)*stem.z);
  vec3 normalAxis=normalize(cross(tangent,mat3(modelMatrix)*(rightSide.xyz-foot.xyz)));
  vec3 other=cross(tangent,normalAxis);
  N=normalAxis*position.x+other*position.z;
  float d=distance(socket,visitor);
  float radius=stem.w*length(mat3(modelMatrix)*(rightSide.xyz-foot.xyz));
  float fade=1.-smoothstep(4.8,6.85,d);
  // A basal pulvinus, a cylindrical shaft, then a narrowing section
  // embedded in the midrib. Shoulder thickness stays in physical units.
  float r=max(.00046,radius)*(.96+(.42+.12*rightSide.w)*exp(-position.y*2.21)-.08*step(4.5,position.y));
  r*=1.-.82*step(5.5,position.y);
  amount=fade;
  P=p+r*N*sqrt(fade);
  irradiance=probe(P,origin.y,normalize(vec3(N.x,.67+.5*abs(N.y),N.z)));
  float age=leftSide.w;
  pigment=mix(vec3(.126,.129,.027),vec3(.208,.054,.011),age);
  pigment*=clamp(peak.w,.63,1.25)*(.74+.32*rightSide.w);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  if(fade<=0.)gl_Position=vec4(-2.,-2.,-2.,1.);
 }`
const fragment=/*glsl*/`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 ${occlusion}
 uniform float enableProbes;
 varying vec3 P,N,irradiance;
 varying vec3 pigment;
 varying float amount;
 void main(){
  vec3 v=cameraPosition-P;
  float dist=length(v);v/=dist;
  vec3 n=normalize(N);
  float shadow=vis(P+sun*.087,n*.49);
  float through=.13+.43*pow(sat(dot(-v,sun)),3.);
  /*:dec.spurs*/
  vec3 h=normalize(sun+v);
  float sheen=.034*pow(sat(dot(n,h)),33.);
  vec3 direct=(pigment*(.75*sat(dot(n,sun))+through*vec3(1.36,1.,.69))+vec3(sheen))*shadow*vec3(2.66,2.2,1.49);
  vec3 indirect=pigment*(viewMode!=3&&enableProbes>.5?irradiance:vec3(.33,.42,.47));
  /*:end*/
  vec3 col=direct+indirect;
  if(viewMode==1)col=indirect;
  if(viewMode==2)col=direct;
  /*:dec.needleDebug*/
  if(viewMode==4)col=irradiance;
  /*:end*/
  if(viewMode==5)col=vec3(shadow);
  if(viewMode==0||viewMode==3)col=aerial(col,-v,dist);
  ${output}
  gl_FragColor.a=amount;
 }`
function sections(shapes){
 const array=new Float32Array(168*4)
 for(let j=0;j<24;j++){
  if(!shapes[j]?.length)continue
  const [h,w,...off]=shapes[j]
  const u=[0,...off],t=[0,.098,.32,.53,.74,.91,1].map(l=>.042+l*h)
  for(let i=0;i<7;i++){
   // The measured centreline never leaves the two triangles sharing
   // the crease. Require new scans to satisfy that condition as well.
   if(u[i]<-t[i]||u[i]>1-t[i])throw Error('叶柄越过对角线')
   const l=Math.max(0,i-1),r=Math.min(6,i+1)
   const m=(u[r]-u[l])/(t[r]-t[l])
   array.set([t[i]+(i===6?.007:0.),u[i],m,w/.984],4*(7*j+i))
  }
 }
 return array
}
function shape(){
 const positions=[],indices=[],sectors=5
 for(let i=0;i<7;i++){
  for(let j=0;j<sectors;j++){
   const a=Math.PI*2*j/sectors
   positions.push(Math.cos(a),i,Math.sin(a))
   if(i){
    const l=(i-1)*sectors+j,b=(i-1)*sectors+(j+1)%sectors
    indices.push(l,b,b+sectors,l,b+sectors,l+sectors)
   }
  }
 }
 return {p:new T.Float32BufferAttribute(positions,3),ix:new T.Uint16BufferAttribute(indices,1)}
}
const COUNT=4096
function batch(tree,pattern,material){
 const g=new T.InstancedBufferGeometry()
 g.setIndex(pattern.ix);g.setAttribute('position',pattern.p)
 const packet=new T.InstancedInterleavedBuffer(new Float32Array(COUNT*16),16,1)
 packet.setUsage(T.DynamicDrawUsage)
 for(const [k,start] of [['foot',0],['peak',4],['leftSide',8],['rightSide',12]]){
  g.setAttribute(k,new T.InterleavedBufferAttribute(packet,4,start))
 }
 g.instanceCount=0
 const o=new T.Mesh(g,material)
 o.name='Petiole.'+tree.s
 o.userData.noShadow=true
 o.frustumCulled=false
 o.matrixAutoUpdate=false;o.matrix.copy(tree.matrix)
  // Created lazily under a stationary canopy, after its initial traversal.
  o.matrixWorldNeedsUpdate=true
 o.raycast=()=>{}
 return o
}
// Prototype bins in local metres. No positions are duplicated. The
// further test below uses the actual displaced bud, not the trunk.
function prepare(g,forms){
 const attr=g.attributes
 const points=attr.position.array,uv=attr.uv.array
 const cells=new Map(),key=new Uint8Array(points.length/18)
 for(let i=0;i<key.length;i++){
  const t=Math.floor(uv[12*i+2]*8)+8*Math.floor(uv[12*i+3]*4)
  if(!forms[t]?.length)continue
  key[i]=t
  let a=i*18+3
  const x=Math.floor(points[a]/2),y=Math.floor(points[a+1]/2),z=Math.floor(points[a+2]/2)
  const slot=(z*256+y)*256+x
  let c=cells.get(slot)
  if(!c)cells.set(slot,c={x:x*2+1,y:y*2+1,z:z*2+1,ids:[]})
  c.ids.push(i)
 }
 const list=[...cells.values()]
 for(const c of list)c.ids=new Uint32Array(c.ids)
 return {list,key,p:points,tone:attr.uv1.array,age:attr.ageBand?.array}
}
// Only build a packet for a bin that has reached the visitor. The source
// is invariant for this site, not just the species. Retention, pigment,
// setback and inclination are properties of this particular tree.
function materialize(src,cell,t){
 const {p,key,tone,age}=src,M=t.matrix.elements
 const ax=t.fall?.[0]??1,phase=t.fall?.[1]??.55
 const ids=new Uint32Array(cell.ids.length)
 const rows=new Float32Array(ids.length*16)
 let n=0,at=0
 for(let k=0;k<cell.ids.length;k++){
  const i=cell.ids[k],j=i*18
  if(age&&age[i*12]/255>ax)continue
  const ux=p[j+3]*M[0]+p[j+5]*M[8],uz=p[j+3]*M[2]+p[j+5]*M[10]
  const offset=age?(t.fall[2]*ux+t.fall[3]*uz)/Math.sqrt(1+ux*ux+uz*uz):0
  const autumn=age?age[i*12+1]/255-phase+offset:0
  ids[n++]=i
  rows[at++]=p[j+3];rows[at++]=p[j+4];rows[at++]=p[j+5];rows[at++]=key[i]
  rows[at++]=p[j+12];rows[at++]=p[j+13];rows[at++]=p[j+14];rows[at++]=tone[i*12]
  rows[at++]=p[j+9];rows[at++]=p[j+10];rows[at++]=p[j+11];rows[at++]=Math.min(1,Math.max(0,(autumn+.11)*4.1))
  rows[at++]=p[j+6];rows[at++]=p[j+7];rows[at++]=p[j+8];rows[at++]=((i*64517)%401)/401
 }
 return {n,rows,ids}
}
export function makePetioles(grove,forms){
 const pattern=shape(),cache=new WeakMap(),entries=[]
 const material=new T.ShaderMaterial({uniforms:{...grove.world.env.U,petiole:{value:sections(forms)}},
  side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment,alphaToCoverage:true})
 grove.firstStem=material
 for(const g of grove.groups){
  if(!g.local||g.kind===4||g.band!==4)continue
  const geom=g.leaf.geometry
  if(!cache.has(geom))cache.set(geom,prepare(geom,forms))
  const src=cache.get(geom)
  for(const t of g.match){
   // Some manually-shaped evergreens and hedge plants borrow a
   // deciduous silhouette, but have no scanned October petioles.
   if(t.c==='bare'||(src.age&&!t.fall))continue
   entries.push({t,src,pages:[],bins:null})
  }
 }
 const old=new T.Vector3(1e4,1e4,1e4),aim=new T.Vector3()
 let wide,tall
 function nextPage(pages,index,t){
  if(!pages[index]){
   const o=batch(t,pattern,material)
   pages.push(o);grove.primary.add(o)
  }
  return pages[index].geometry.attributes.foot.data.array
 }
 return function(here,forward,projection,force,all){
  if(!force&&!all&&old.distanceToSquared(here)<.086&&forward.dot(aim)>.994&&wide===projection[0]&&tall===projection[5])return
  old.copy(here);aim.copy(forward)
  wide=projection[0];tall=projection[5]
  const cone=Math.cos(Math.atan(Math.hypot(1/wide,1/tall))+.154)
  for(const entry of entries){
   const {t,src,pages}=entry,M=t.matrix.elements
   const x=M[12]-here.x,y=M[13]-here.y,z=M[14]-here.z
   const {list,p}=src
   const reach=8.21+2.47*t.r,dist2=x*x+z*z
   let count=0,dst,at=0
   if(!all&&!grove.payload.bare[t.i]&&!grove.winter&&dist2<reach*reach){
    const scale=Math.hypot(M[0],M[2],M[5],M[8],M[10])
    const span=7.98+1.076*scale
    // A bin is +/-1 in each local axis. Model columns are orthogonal.
    // Bound the variation of dot(ray,aim)-cone*length(ray) over the bin.
    const radius=scale+.00001,slack=radius*(1+Math.abs(cone))
    const bins=entry.bins??=[]
    for(let c=0;c<list.length;c++){
     const cell=list[c]
     const cx=x+M[0]*cell.x+M[8]*cell.z,cy=y+M[5]*cell.y,cz=z+M[2]*cell.x+M[10]*cell.z
     const r2=cx*cx+cy*cy+cz*cz
     if(r2>span*span)continue
     const d=Math.sqrt(r2),side=cx*aim.x+cy*aim.y+cz*aim.z+1.32-cone*d
     if(d>7.3501+radius||side< -slack)continue
     const block=bins[c]??=materialize(src,cell,t)
     const {n,rows,ids}=block
     if(!n)continue
     if(d+radius<7.35&&side>slack){
      let j=0
      while(j<n){
       if(count%COUNT===0){dst=nextPage(pages,count/COUNT,t);at=0}
       const m=Math.min(n-j,COUNT-count%COUNT)
       dst.set(rows.subarray(j*16,(j+m)*16),at)
       j+=m;count+=m;at+=m*16
      }
      continue
     }
     for(let k=0;k<n;k++){
      const j=ids[k]*18
      const dy=y+p[j+4]*M[5]
      if(Math.abs(dy)>7.35)continue
      const dx=x+p[j+3]*M[0]+p[j+5]*M[8],dz=z+p[j+3]*M[2]+p[j+5]*M[10]
      const d2=dx*dx+dy*dy+dz*dz
      if(d2>54.023||dx*aim.x+dy*aim.y+dz*aim.z<cone*Math.sqrt(d2)-1.32)continue
      if(count%COUNT===0){dst=nextPage(pages,count/COUNT,t);at=0}
      const offset=k*16
      for(let l=0;l<16;l++)dst[at++]=rows[offset+l]
      ++count
     }
    }
   }else if(dist2>(reach+4)*(reach+4))entry.bins=null
   for(let i=0;i<pages.length;i++){
    const o=pages[i],geom=o.geometry,n=Math.max(0,Math.min(COUNT,count-i*COUNT))
    const a=geom.attributes.foot.data
    geom.instanceCount=n
    o.visible=n>0
    if(n){
     a.clearUpdateRanges();a.addUpdateRange(0,n*16)
     a.needsUpdate=true
    }
   }
  }
 }
}

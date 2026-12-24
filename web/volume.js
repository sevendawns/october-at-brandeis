import * as T from 'three'
// The atlas is shared by trunks, foliage, low vegetation and architectural details.
// Lobes are kept separate in Z. Coordinates never reach across adjacent XY parcels.
const LIMIT=16,SIDE=256,LOOKUP=192,BOUND=960,GRID=10
export function atlasLayout(defs){
 // Try integer shelf widths. Minimise allocated texels, subject to the WebGL2
 // guaranteed minimum of 256 cells on each 3D-texture dimension.
 const list=defs.map(({shape:[x,y,z]},i)=>({x,y,z,i})).sort((a,b)=>b.y-a.y||b.x-a.x)
 let best
 const depth=6*Math.max(...list.map(s=>s.z))
 for(let width=Math.max(...list.map(s=>s.x));width<=SIDE;width++){
  const top=new Uint16Array(width),offset=[]
  for(let item of list){
   let dx=0,dy=Infinity
   for(let l=0;l<=width-item.x;l++){
    let at=0
    for(let j=l;j<l+item.x&&at<dy;j++)at=Math.max(at,top[j])
    if(at<dy){dx=l;dy=at}
   }
   top.fill(dy+item.y,dx,dx+item.x)
   offset[item.i]=[dx,dy]
  }
  const height=Math.max(...top),area=width*height
  if(height<=SIDE&&(!best||area<best.area))best={width,height,depth,area,offset}
 }
 // Split into depth layers when all regions cannot fit in the same XY sheet.
 if(!best){
  if(defs.length<=1)throw Error('单个光照体超过 WebGL 2 的保守尺寸')
  const first=Math.floor(defs.length/2)
  const a=atlasLayout(defs.slice(0,first)),b=atlasLayout(defs.slice(first))
  const width=Math.max(a.width,b.width),height=Math.max(a.height,b.height)
  const offset=a.offset.concat(b.offset.map(([x,y,z=0])=>[x,y,z+a.depth]))
  best={width,height,depth:a.depth+b.depth,area:width*height,offset}
 }
 return best
}
export function candidates(defs){
 // IDs at a cell include every intersecting sample footprint, even when the
 // blend is zero at the centre. The first volume (campus) is the fallback.
 const data=new Uint8Array(LOOKUP*LOOKUP*4)
 let max=0
 for(let id=1;id<defs.length;id++){
  let d=defs[id]
  const span=k=>[Math.floor((BOUND+d.origin[k])/GRID),Math.floor((BOUND+d.origin[k]+(d.shape[k]-1)*d.spacing[k])/GRID)]
  const [x,X]=span(0),[y,Y]=span(1)
  if(x<0||y<0||X>=LOOKUP||Y>=LOOKUP)throw Error('局部光照网格超出校园范围')
  for(let j=y;j<=Y;j++)for(let i=x;i<=X;i++){
   let start=(i+LOOKUP*j)*4,n=0
   while(n<4&&data[start+n]!==0)n++
   if(n===4)throw Error('同一区域叠加了超过四组局部光照')
   data[start+n]=id
   max=Math.max(n+1,max)
  }
 }
 return {data,max}
}
export async function volumes(env,manifest){
 const U=env.U
 const names=['campus',...Object.keys(manifest).filter(k=>k!=='campus').sort((a,b)=>manifest[a].spacing[0]-manifest[b].spacing[0])]
 const defs=names.map(id=>manifest[id])
 if(!defs[0]||names.length>LIMIT)throw Error('缺少校园光照体或局部光照体过多')
 const {width,height,depth,offset}=atlasLayout(defs)
 if(Math.max(width,height,depth)>SIDE)throw Error('光照图集超出 WebGL 2 的保守尺寸')
 const dst=new Uint16Array(width*height*depth*4)
 const uniform=()=>({value:Array.from({length:LIMIT},()=>new T.Vector3(1,1,1))})
 U.vZero=uniform();U.vStep=uniform();U.vSize=uniform();U.vSlot=uniform()
 await Promise.all(defs.map(async (def,i)=>{
  const resp=await fetch(def.file)
  const half=new Uint16Array(await resp.arrayBuffer())
  const [w,h,d]=def.shape
  if(!resp.ok||half.length!==w*h*d*6*4)throw Error(names[i]+' 体积光照数据不完整')
  const [dx,dy,dz=0]=offset[i]
  for(let z=0;z<d*6;z++)for(let y=0;y<h;y++){
   let start=(z*h+y)*w*4
   dst.set(half.subarray(start,start+w*4),(((z+dz)*height+dy+y)*width+dx)*4)
  }
  U.vZero.value[i].set(...def.origin)
  U.vStep.value[i].set(...def.spacing)
  U.vSize.value[i].set(w,h,d)
  U.vSlot.value[i].set(dx,dy,dz)
 }))
 const m=new T.Data3DTexture(dst,width,height,depth)
 m.name='Irradiance.RGB';m.type=T.HalfFloatType;m.format=T.RGBAFormat
 m.minFilter=m.magFilter=T.LinearFilter;m.unpackAlignment=1;m.needsUpdate=true
 const {data,max}=candidates(defs)
 const ind=new T.DataTexture(data,LOOKUP,LOOKUP,T.RGBAFormat,T.UnsignedByteType)
 ind.name='Local.irradiance.cells'
 ind.generateMipmaps=false;ind.flipY=false
 ind.minFilter=ind.magFilter=T.NearestFilter;ind.needsUpdate=true
 U.volIndex={value:ind};U.volRGB={value:m}
 U.atlasSize={value:new T.Vector3(width,height,depth)}
 U.enableProbes={value:1}
 env.volumeInfo={names,width,height,depth,offset,max,bytes:data.byteLength+dst.byteLength,
  sources:Object.fromEntries(names.map((n,i)=>[n,defs[i].sha256]))}
}
export const ambientCube=/*glsl*/`
precision highp sampler3D;
uniform sampler3D volRGB;
uniform sampler2D volIndex;
uniform vec3 vSize[16],vZero[16],vStep[16],vSlot[16],atlasSize;
uniform float enableProbes;
vec3 atCell(int index,vec3 pos,vec3 n){
 vec3 dims=vSize[index];
 vec3 p=clamp(pos,vec3(0.),dims-1.)+.5+vSlot[index];
 vec3 a=(step(n,vec3(0.))+vec3(0.,2.,4.))*dims.z+p.z;
 vec3 b=n*n;
 return textureLod(volRGB,vec3(p.xy,a.x)/atlasSize,0.).rgb*b.x+
        textureLod(volRGB,vec3(p.xy,a.y)/atlasSize,0.).rgb*b.y+
        textureLod(volRGB,vec3(p.xy,a.z)/atlasSize,0.).rgb*b.z;
}
float margin(vec3 p,vec3 sz){
 vec2 t=min(p.xy,sz.xy-vec2(1.)-p.xy);
 return smoothstep(0.,2.,min(t.x,t.y));
}
vec3 probe(vec3 posWS,float ground,vec3 nw){
 vec3 q=vec3(posWS.x,-posWS.z,posWS.y-ground);
 vec3 n=normalize(vec3(nw.x,-nw.z,nw.y));
 ivec2 cell=ivec2(clamp(floor((q.xy+960.)*.1),vec2(0.),vec2(191.)));
 ivec4 ids=ivec4(texelFetch(volIndex,cell,0)*255.+.5);
 float left=1.;
 vec3 light=vec3(0.);
 for(int t=0;t<4;t++){
  int j=ids[t];
  if(j<=0||left<=.00001)break;
  vec3 p=(q-vZero[j])/vStep[j];
  float w=margin(p,vSize[j])*left;
  if(w>0.)light+=atCell(j,p,n)*w;
  left-=w;
 }
 if(left>.00001)light+=atCell(0,(q-vZero[0])/vStep[0],n)*left;
 return light;
}
`

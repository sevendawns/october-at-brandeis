import * as T from 'three'
// The high-detail ground programme already uses all 16 texture image
// units. Use separate 1024² sRGB array layers so unrelated edges
// never bleed between mip levels. The ecology layer is raw RGBA8.
async function lawn(path='lawn',length=4194304){
 const stream=await fetch('assets/habitat/'+path+'.gz')
 if(!stream.ok)throw Error('缺少草地调查层')
 const data=new Uint8Array(await new Response(stream.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 if(data.length!==length)throw Error('草地调查层尺寸不符')
 return data
}
export function groundPair(original,bed,field=false,meadow=null,mulch=null,soil=[],slope=false,districts=[]){
 const size=1024
 const atlas=new T.DataArrayTexture(null,size,size,field?5+soil.length+districts.length:2)
 atlas.userData.url=bed.userData.url
 atlas.name='Ground.Grove'
 atlas.colorSpace=T.SRGBColorSpace
 atlas.generateMipmaps=true
 atlas.wrapS=atlas.wrapT=T.RepeatWrapping
 atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter
 atlas.anisotropy=8
 atlas.sourceReady=(async()=>{
  const list=field?[original,bed,meadow,mulch,...soil]:[original,bed]
  const [ready,deposits,grade,...fields]=await Promise.all([Promise.all(list.map(t=>t.sourceReady)),field?lawn():null,slope?lawn('collar',2*size*size):null,
   ...districts.map(plot=>lawn(plot.source))])
  if(ready.some(ok=>ok!==true))return ready.find(ok=>ok!==true)
  if(!list.every(t=>t.image.width===size&&t.image.height===size))return '树下土壤尺寸不符'
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const dst=new Uint8Array(4*size*size*atlas.image.depth)
  for(const [i,t] of list.entries()){
   c.drawImage(t.image,0,0)
   dst.set(c.getImageData(0,0,size,size).data,(i<2?i:i+1)*4*size*size)
  }
  if(deposits)dst.set(deposits,8*size*size)
  fields.forEach((data,i)=>{
   const layer=districts[i].at[3]
   if(layer!==5+soil.length+i)throw Error('场地数据层位置异常')
   dst.set(data,layer*4*size*size)
  })
  if(grade){
   // The two opaque base colours have no coverage. Use their linear
   // alpha channels for a fixed-point split height in [-1,7] metres.
   // The bytes have their own north-up chart and always use mip zero.
   if(soil.length!==5)throw Error('树下土壤数据不完整')
   for(let j=0;j<size*size;j++){
    dst[(5*size*size+j)*4+3]=grade[2*j]
    dst[(6*size*size+j)*4+3]=grade[2*j+1]
   }
   atlas.userData.hasHeight=true
  }
  atlas.image.data=dst
  atlas.needsUpdate=true
  for(const t of [bed,...soil])t.image.close?.()
  return true
 })()
 return {value:atlas}
}
// East/north chart stored outside the irradiance/tile address regions.
// Textures use row zero at the bottom of this local coordinate system.
export const westBed=/*glsl*/`
 vec2 bedCoord(vec2 p){return .5+vec2(p.x+18.49,3.49-p.y)/2.72;}
 vec4 bedParams(vec2 uv){
  float k=step(.5,uv.y);
  vec2 p=vec2(1456.+296.*k,2057.-100.*k)+uv*vec2(288.,200.);
  return textureLod(rootMap,p/vec2(2048.,2688.),0.);
 }
 vec4 bedRelief(vec2 uv){
  vec2 p=vec2(1488.,2168.)+uv*512.;
  return textureLod(rootMap,p/vec2(2048.,2688.),0.);
 }
 uniform highp sampler2DArray loamLayers;
 vec3 bedColor(vec2 mp,vec2 dx,vec2 dy){
  vec3 uv=vec3(bedCoord(mp),1.);
  return textureGrad(loamLayers,uv,dx*vec2(1.,-1.)/2.72,dy*vec2(1.,-1.)/2.72).rgb;
 }
`

// Recombine each fixed-point datum before interpolation. The hardware
// bilinear footprint on two independently filtered bytes lost precision
// near byte carries and at large local derivatives.
export const rootGrade=/*glsl*/`
 float levelAt(ivec2 q){
  float upper=texelFetch(loamLayers,ivec3(q,5),0).a;
  float lower=texelFetch(loamLayers,ivec3(q,6),0).a;
  return (upper*256.+lower)*(2040./65535.)-1.;
 }
 float gradeAt(vec2 p){
  vec2 q=vec2(511.5)+vec2(p.x,6.-p.y)*(1024./96.);
  ivec2 i=ivec2(floor(q));
  vec2 u=fract(q);
  return mix(mix(levelAt(i),levelAt(i+ivec2(1,0)),u.x),
             mix(levelAt(i+ivec2(0,1)),levelAt(i+ivec2(1,1)),u.x),u.y);
 }
`

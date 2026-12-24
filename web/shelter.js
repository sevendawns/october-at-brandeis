// Only sampled by step or ambience events, never scanned per frame.
// Same static field as the GPU. World ground positions here are east,
// survey north and metres above the same datum as the camera.
// Save the source bytes for the lifetime of the associated WebGL textures.
const clamp=(x,b=0,e=1)=>Math.max(b,Math.min(e,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const width=1024
// The grain is averaged over a shoe print. The two large-scale height
// samples and the plough line are the same world fields as the material.
const f=Math.fround
const fract=x=>x-Math.floor(x)
function corner(i,j){
 let a=fract(f(i*f(.1031))),b=fract(f(j*f(.1030))),c=fract(f(i*f(.0973)))
 const m=f(33.33),t=f(f(f(a*f(b+m))+f(b*f(c+m)))+f(c*f(a+m)))
 return fract(f(f(f(a+t)+f(b+t))*f(c+t)))
}
function broad(u,v){
 const i=Math.floor(u),j=Math.floor(v)
 const du=ease(0,1,u-i),dv=ease(0,1,v-j)
 return mix(mix(corner(i,j),corner(i+1,j),du),mix(corner(i,j+1),corner(i+1,j+1),du),dv)
}
export function shelter({sheet,table,meta}){
 const img=sheet.image.data,grid=table.image.data
 const index=(layer,u,v)=>4*(width*(width*layer+v)+u)
 const read=p=>(img[p]*256+img[p+1])*.005-80
 // Walkway joints share their clearance category with the base patch.
 // W=-1 is the outdoor unploughed turf slab. W=1 a narrow step.
 function pad(x,z,h){
  const u=Math.floor((x+480)*.25),v=Math.floor((z+400)*.25)
  if(u<0||u>=336||v<0||v>=320)return
  const i=4*(meta.walk+u+336*v)
  for(let j=4*grid[i];j<4*grid[i+1];j+=12){
   const dx=x-grid[j],dz=z-grid[j+1],s=dx*grid[j+2]+dz*grid[j+3]
   const l=grid[j+4],r=grid[j+5],w=grid[j+6]
   if(s<l-.017||s>r+.017)continue
   const edge=w-Math.abs(dz*grid[j+2]-dx*grid[j+3])
   if(edge<-.012||Math.abs(h-grid[j+7]-grid[j+8]*s)>.079)continue
   return {edge,nose:Math.min(s-l,r-s),tread:grid[j+9],width:w}
  }
 }
 // The coarser levels cover a 16 cm contact, not a pixel at an
 // arbitrary camera distance. The numeric channels have two guard
 // samples at each level just as they do in the shader.
 function undulation(u,v,mip){
  const w=width>>mip
  const x=Math.max(0,width-2*w)+1.5+fract(u)*(w-4)
  const y=1.5+fract(v)*(w-4)
  const i=index(meta.frost+Math.min(1,mip),Math.floor(x),Math.floor(y))+2
  const dx=fract(x),dy=fract(y)
  return mix(mix(img[i],img[i+4],dx),mix(img[i+4096],img[i+4100],dx),dy)/255
 }
 function clearance(x,z,distance,kind){
  const coarse=broad(.362*x+9.526,.647*z+.621)
  const veins=broad(2.631*x+89,2.631*z+21)
  const fine=undulation(x*.419+.043*veins,z*.419+.043*coarse,4)
  const cap=undulation((.8*x-.6*z)*.132+.015,(.6*x+.8*z)*.132+.899,3)
  const drift=.67*coarse+.33*veins-.49+.31*(fine-.618)+.54*(cap-.627)
  const crumble=broad(12.171*x+coarse*.663,12.171*z+coarse*.663)
  const road=kind===2
  let bank=.167+.462*drift+.292*(veins-.46)+.179*(crumble-.53)
  if(road){
   const grade=broad(.178*x+58,.122*z+39)
   bank=.116+.236*(coarse-.5)+.119*(grade-.461)+mix(.192,.921,ease(.383,.782,grade))*
      (.365*drift+.149*(veins-.46)+.112*(crumble-.53))
  }
  const edge=distance-clamp(bank,-.081,.392)
  const ridge=1-ease(.064,.551,Math.abs(edge+.209))
  const paved=kind===1||kind===2||kind===5
  const pct=Math.max(paved?1:0,.86*ease(-.223,.21,distance))
  const motion=pct*Math.max(ease(-.177,.443,edge),.741*(1-ridge))
  const icing=(road?.288:.487)*drift+.122*ridge
  return motion*(.997+.212*veins+.073*fine)-icing
 }
 function sample(x,n,h,kind=-1){
  const z=-n
  const u=clamp((x+480)*3,.001,4063.999),v=clamp((z+400)*3,.001,4063.999)
  const a=Math.floor(u/1016),b=Math.floor(v/1016)
  const px=u-1016*a+4,py=v-1016*b+4,layer=a+4*b
  const roof=read(index(layer,Math.floor(px),Math.floor(py)))
  const x0=Math.floor(px-.5),y0=Math.floor(py-.5)
  const idx=index(layer,x0,y0),dx=px-.5-x0,dy=py-.5-y0
  const compare=i=>ease(h+.091,h+.30,read(i))
  const covered=mix(mix(compare(idx),compare(idx+4),dx),mix(compare(idx+4096),compare(idx+4100),dx),dy)
  // Aux field and its two-pixel guards use linear filtering.
  // Four consecutive X tiles occupy a single 2 by 2 sheet.
  const tx=px*.5-.5+512*(a%2),ty=py*.5-.5+512*(a>>1)
  const p=index(16+b,Math.floor(tx),Math.floor(ty))
  const c=tx-Math.floor(tx),d=ty-Math.floor(ty)
  const channel=k=>mix(mix(img[p+k],img[p+k+4],c),mix(img[p+k+4096],img[p+k+4100],c),d)/255
  const ground=channel(0)*96-44,hood=channel(1),lane=channel(2)*4-2,roots=channel(3)
  const step=pad(x,z,h)
  const rim=step?Math.min(.286,step.width*.257):0
  let swept
  if(step){
   swept=step.tread<0?0:ease(.06*rim,rim,step.edge)
   if(step.tread>0&&step.nose<.041)swept=1
  }else if(lane>-.552&&lane<.93){
   swept=clearance(x,z,lane,kind)/1.147
  }else swept=+(lane>0)
  // Use the mean local coverage. Individual grains and the small
  // breakup in the swept ridge should not switch the shoe at each step.
  const turf=step?.tread<0
  const open=turf&&roof<h+.972?1:1-covered
  const mass=step?(turf ? .919:1.08-.305*hood):.929-.363*roots-.653*hood
  const opacity=ease(.097,.796,mass-swept*1.147)
  const depth=clamp(open*opacity)
  return {roof,covered,ground,hood,lane,roots,step,depth}
 }
 return sample
}

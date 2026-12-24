// Shape-preserving cubic interpolation. At a stop, both tangent vectors are exactly zero.
function speed(keys,i,k){
 if(i===0||i===keys.length-1)return 0
 const b=keys[i],a=keys[i-1],c=keys[i+1]
 const h=b[0]-a[0],t=c[0]-b[0]
 const u=(b[k]-a[k])/h,v=(c[k]-b[k])/t
 if(u*v<=0)return 0
 return (3*h+3*t)/((h+2*t)/u+(2*h+t)/v)
}
export function poseAt(keys,t){
 let i=1,hi=keys.length-1
 while(i<hi){
  const mid=(i+hi)>>>1
  if(t>keys[mid][0])i=mid+1
  else hi=mid
 }
 const a=keys[i-1],b=keys[i],span=b[0]-a[0]
 const s=Math.min(1,Math.max(0,(t-a[0])/span))
 const u=s*s*(3-2*s)
 const A=s*(1-s)*(1-s)*span,B=s*s*(s-1)*span
 return [1,2,3,4].map(k=>a[k]*(1-u)+b[k]*u+A*speed(keys,i-1,k)+B*speed(keys,i,k))
}
// Resolve the approach to a stacked floor identically when walking
// forward and seeking in a film. Routes start on an unambiguous surface.
const tracks=new WeakMap()
export function along(world,keys,t,x,y){
 if(!world.stacked(x,y))return world.get(x,y)
 let record=tracks.get(keys)
 if(!record||record.world!==world){
  const floor=new Float32Array(Math.ceil(keys.at(-1)[0]*5)+1)
  let last=Infinity
  for(let j=0;j<floor.length;j++){
   const [u,v]=poseAt(keys,j*.2)
   floor[j]=last=world.get(u,v,last)
  }
  record={world,floor};tracks.set(keys,record)
 }
 return world.get(x,y,record.floor[Math.min(record.floor.length-1,Math.max(0,Math.floor(t*5)))])
}
export function sampleCamera(cam,world,keys,t,eye=1.65){
 const at=poseAt(keys,t)
 const x=at[0],y=at[1]
 let h=along(world,keys,t,x,y)*.25
 for(const j of [-3,-2,-1,1,2,3]){
  const [u,v]=poseAt(keys,t+j*.073)
  h+=along(world,keys,t+j*.073,u,v)*(4-Math.abs(j))*.0625
 }
 cam.position.set(x,eye+h,-y)
 return at
}

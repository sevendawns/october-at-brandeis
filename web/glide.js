// One closed, approximately arc-length parametrised line for each small
// group. A follower is behind its companion in metres even around a bend.
export function glide(points){
 const a=points,n=a.length,knots=[]
 let length=0
 for(let k=0;k<=n*72;k++){
  const i=Math.floor(k/72),s=k/72-i
  const value=j=>{
   const v0=a[(i+n-1)%n][j],v1=a[i%n][j],v2=a[(i+1)%n][j],v3=a[(i+2)%n][j]
   return v1+.5*s*((v2-v0)+s*(2*v0-5*v1+4*v2-v3+s*(3*(v1-v2)+v3-v0)))
  }
  const x=value(0),y=value(1)
  if(k)length+=Math.hypot(x-knots[k-1][0],y-knots[k-1][1])
  knots.push([x,y,length])
 }
 function at(d,out){
  const dist=(d%length+length)%length
  let low=0,high=knots.length-1
  while(high-low>1){
   const m=(high+low)>>1
   if(knots[m][2]<dist)low=m
   else high=m
  }
  const A=knots[low],B=knots[high]
  const f=(dist-A[2])/(B[2]-A[2])
  out[0]=A[0]+f*(B[0]-A[0]);out[1]=A[1]+f*(B[1]-A[1])
  return out
 }
 const p=[0,0],m=[0,0]
 return {length,knots,sample(d,out){
  at(d,out);at(d+.21,p);at(d-.21,m)
  out[2]=Math.atan2(p[1]-m[1],p[0]-m[0])
  return out
 }}
}

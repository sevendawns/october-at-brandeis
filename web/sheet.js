// Effective monolithic window. Bounds are in metres. The building's
// frames, bolts and outside obstructions already participate in the CSM.
export const glassIndex=1.515, normalPass=.872
export function glassFlux(cosine){
 const c=Math.max(0,Math.min(1,Math.abs(cosine)))
 const h=Math.sqrt(1-(1-c*c)/(glassIndex*glassIndex))
 const sq=x=>x*x
 const f=.5*(sq((c-glassIndex*h)/(c+glassIndex*h))+sq((glassIndex*c-h)/(glassIndex*c+h)))
 const t=Math.pow(normalPass,1/h),through=t*sq(1-f)/(1-sq(t*f))
 return [f+t*f*through,through]
}
// Kept independent of Three.js so the exact same fragment library can
// run in the small standalone hardware test. Radiance is linear here.
export const plateGlass=`
vec2 windowFlux(float c){
 const float eta=${glassIndex};
 float h=sqrt(1.-(1.-c*c)/(eta*eta));
 float a=(c-eta*h)/(c+eta*h);
 float b=(eta*c-h)/(eta*c+h);
 float f=.5*(a*a+b*b);
 float t=pow(${normalPass},1./h);
 float through=t*(1.-f)*(1.-f)/(1.-t*t*f*f);
 return vec2(f+t*f*through,through);
}`
export function sunWindows(windows,sun){
 const rows=[]
 for(const bay of Object.values(windows).flat()){
  const [xx,yy,zz]=bay.origin
  const nx=bay.dir[0],nz=-bay.dir[1]
  const cosine=nx*sun.x+nz*sun.z
  if(cosine<.01)continue
  const through=glassFlux(cosine)[1]
  rows.push({name:bay.id,center:[xx,zz-50+bay.height*.5,-yy,bay.width*.5],
    normal:[nx,nz,bay.height*.5,through],cosine})
 }
 return rows
}
export const sunBehindGlass=`
#ifdef LIT_WINDOWS
 uniform vec4 bayCenter[LIT_WINDOWS],bayNormal[LIT_WINDOWS];
 float daylightThrough(vec3 p){
  float a=1.;
  for(int i=0;i<LIT_WINDOWS;i++){
   vec3 d=p-bayCenter[i].xyz;
   vec2 norm=bayNormal[i].xy;
   float lambda=-dot(norm,d.xz)/dot(norm,sun.xz);
   if(lambda>.001&&lambda<38.){
    vec3 q=d+lambda*sun;
    float ax=abs(dot(q.xz,vec2(norm.y,-norm.x)));
    float margin=min(bayCenter[i].w-ax,bayNormal[i].z-abs(q.y));
    // The openings end inside the opaque stiles. Ease only the edge
    // underneath the rebate. Distance to glass is independent of camera.
    a*=mix(1.,bayNormal[i].w,smoothstep(-.017,.017,margin));
   }
  }
  return a;
 }
#endif
`

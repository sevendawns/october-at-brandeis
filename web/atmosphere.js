import * as T from 'three'
const param=value=>({value})
// Solar meridian/elevation lookup of the atmosphere, plus two horizontal
// optical thickness fields. No distant geometry or camera views are in them.
export function skyInputs(image){
 const w=176,h=156
 const lattice=new T.DataTexture(null,w,h,T.RGBAFormat,T.HalfFloatType)
 lattice.name='Optical scattering'
 lattice.minFilter=lattice.magFilter=T.LinearFilter
 const energy=param(new T.Vector3()),drift=param(new T.Vector4())
 const url='assets/gi/october-'
 lattice.sourceReady=(async()=>{
  try{
   const [file,env]=await Promise.all([fetch(url+'sky.bin'),fetch(url+'light.json')])
   if(!file.ok||!env.ok)return url
   const cfg=await env.json()
   const data=new Uint16Array(await file.arrayBuffer())
   if(data.length!==4*w*h)return url+'sky.bin'
   energy.value.fromArray(cfg.gain)
   drift.value.set(...cfg.shifts.flat())
   lattice.image.data=data
   lattice.needsUpdate=true
   return true
  }catch{return url+'light.json'}
 })()
 const water=image(url+'depth.png',false,true,4)
 return {skyAngles:param(lattice),skyIce:param(water),energy,drift}
}
export function chapelWeight(p){
 // Use a continuous transition at both completed precincts. Under planar
 // reflections p is always the original eye, never the mirror's camera.
 const {x,z}=p
 const t=Math.min(Math.max(Math.abs(x+12)-72,Math.abs(z-6)-72,0),
                  Math.max(Math.abs(x-384)-76,Math.abs(z-144)-75,0))
 return 1-T.MathUtils.smoothstep(t,0,18)
}
export const octoberAir=/*glsl*/`
 uniform float skyBlend;
 uniform sampler2D skyAngles,skyIce;
 uniform vec3 energy;
 uniform vec4 drift;
 vec2 cloudCoord(vec3 d,float h){
   float v=max(0.,d.y);
   float ray=2.*h/(sqrt(v*v+2.*h/6371.)+v);
   vec2 p=d.xz*ray+.001*cameraPosition.xz;
   return mat2(.883,.469,-.469,.883)*p;
 }
 vec3 daylight(vec3 d){
   float v=sat(d.y);
   float a=dot(d.xz,sun.xz)*inversesqrt(max(1.e-16,dot(d.xz,d.xz)*dot(sun.xz,sun.xz)));
   float az=acos(clamp(a,-1.,1.))*.31830988618;
   vec2 uv=(vec2(pow(az,.606060606),sqrt(v))*vec2(175.,155.)+.5)/vec2(176.,156.);
   vec3 clearSky=texture2D(skyAngles,uv).rgb;
   float timeWind=90.*atan(clockTime/90.);
   vec2 hi=drift.zw+(cloudCoord(d,7.63)+timeWind*vec2(-.01320,.0009))/vec2(85.,52.);
   vec2 lo=drift.xy+(cloudCoord(d,3.81)+timeWind*vec2(-.00691,-.00042))/vec2(35.,29.);
   float tuft1=texture2D(skyIce,hi*vec2(5.79,11.69)).a-.5;
   float tuft2=texture2D(skyIce,hi*vec2(12.01,2.9)+vec2(.5,.24)).a-.5;
   float ice=texture2D(skyIce,hi+vec2(tuft2*.00193,tuft1*.00101)).r;
   ice*=max(.036,.789+.739*tuft1+.466*tuft2);
   float slant=inversesqrt(v*v+.051);
   float limb=smoothstep(.017,.261,v);
   float cirrus=(1.-exp(-.368*slant*ice))*limb;
   float s=sat(dot(sun,d));
   vec3 beam=vec3(1.,.869,.718)*(pow(s,4.)+1.31*pow(s,23.)+4.1*pow(s,135.));
   vec3 flake=vec3(.868,.936,1.028)+.913*beam+.12*clearSky;
   vec3 upper=mix(clearSky,flake,cirrus);
   float ds=.157*inversesqrt(v*v+.0059);
   vec2 stepCloud=ds*(mat2(.883,.469,-.469,.883)*d.xz)/vec2(35.,29.);
   float grain=texture2D(skyIce,lo*vec2(5.13,5.03)).a-.5;
   float trans=1.,lit=0.;
   for(int i=0;i<6;i++){
    float h=(float(i)+.5)/6.;
    vec2 q=lo+stepCloud*(h-.50)+grain*vec2(.0014,-.0016);
    vec3 cell=texture2D(skyIce,q).gba;
    float edge=texture2D(skyIce,q*vec2(8.7,8.3)+vec2(.009*h,.077)).a-.5;
    float f=edge*.62+.8*(cell.z-.5)+.41*grain;
    float rho=max(0.,cell.x*(1.+f*.77)-.98*(h-.45)*(h-.45)-.025+.089*f);
    float extinction=exp(-rho*slant*.196);
    float rayLit=exp(-max(0.,2.708*(cell.y-.235*f)*(1.09-h)));
    lit+=trans*(1.-extinction)*rayLit;
    trans*=extinction;
   }
   float low=(1.-trans)*limb;
   vec3 path=(vec3(.242,.311,.412)+.103*clearSky)*low+(vec3(1.28,1.109,.987)+.948*beam)*(lit*limb);
   vec3 rgb=(upper*(1.-low)+path)*energy;
   rgb+=vec3(74.,59.,39.)*(1.-smoothstep(.00431,.00503,length(d-sun)))*(1.-cirrus)*(1.-low);
   return mix(vec3(.405,.463,.504),rgb,smoothstep(-.091,.004,d.y));
 }
`

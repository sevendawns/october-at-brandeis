// Single scattering on the unobstructed portions of the optical path.
// The primary depth buffer stops the ray. The two light-space depth
// fields decide which points on it actually see the Sun.
export const rayIntegral=/*glsl*/`
 uniform mat4 eyeMatrix,mat0,mat1;
 uniform sampler2D depthMap,sm0,sm1;
 uniform vec2 screenSlope;
 uniform float nearPlane,farPlane;
 varying vec2 vUv;
 void main(){
  float z=textureLod(depthMap,vUv,0.).r;
  float depth=nearPlane*farPlane/((nearPlane-farPlane)*z+farPlane);
  vec3 dir=(eyeMatrix*vec4((2.*vUv-1.)*screenSlope,-1.,0.)).xyz;
  float path=min(64.,depth*length(dir));
  vec3 stepRay=normalize(dir)*path/40.;
  vec3 a=(mat0*eyeMatrix[3]).xyz*.5+.5;
  vec3 b=(mat1*eyeMatrix[3]).xyz*.5+.5;
  vec3 du=(mat0*vec4(stepRay,0.)).xyz*.5;
  vec3 dv=(mat1*vec4(stepRay,0.)).xyz*.5;
  float seed=fract(52.982*fract(.06711056*gl_FragCoord.x+.00583715*gl_FragCoord.y));
  float received=0.;
  for(int k=0;k<40;k++){
   float t=float(k)+fract(seed+.75487766*float(k));
   vec3 p=a+du*t;
   if(max(abs(p.x-.5),abs(p.y-.5))<.497){
    received+=step(p.z-.000014,textureLod(sm0,p.xy,0.).r);
   }else{
    p=b+dv*t;
    received+=step(p.z-.000029,textureLod(sm1,p.xy,0.).r);
   }
  }
  gl_FragColor=vec4(received/40.,path,0.,1.);
 }`
export const opticalPath=/*glsl*/`
 uniform sampler2D pathMap;
 uniform mat4 eyeMatrix;
 uniform vec3 sun;
 uniform float airShare;
 uniform bool viewAir;
 float skyOpening(vec2 uv,float path){
  // Smooth the estimator only along neighbouring rays of similar length.
  // At isolated leaf tips, fall back to the least incompatible length.
  vec2 size=vec2(textureSize(pathMap,0));
  vec2 p=uv*size-.5;
  vec2 f=fract(p),o=(floor(p)+.5)/size;
  float sum=0.,ws=0.;
  for(int i=0;i<4;i++){
   vec2 s=vec2(i%2,i/2);
   vec2 w=1.-abs(f-s);
   vec2 sampleRay=textureLod(pathMap,o+s/size,0.).rg;
   float dz=(sampleRay.g-path)/(.087+.084*path);
   float weight=w.x*w.y/(1.+dz*dz);
   sum+=sampleRay.r*weight;
   ws+=weight;
  }
  return sum/max(.0000001,ws);
 }
 float phaseLobe(float cosine,float g){
  float den=1.+g*g-2.*g*cosine;
  return .07957747*(1.-g*g)/max(.00001,den*sqrt(den));
 }
 vec3 scatterAt(vec3 eye,vec2 uv){
  vec3 view=(mat3(eyeMatrix)*eye);
  float path=min(64.,length(view));
  float s=clamp(dot(normalize(view),sun),-1.,1.);
  float molecule=.059683104*(1.+s*s);
  float dust=.874*phaseLobe(s,.775)+.12*phaseLobe(s,.937)+.006*phaseLobe(s,-.25);
  vec3 sigma=vec3(.00601,.01336,.02998)*molecule+vec3(.02289,.02938,.03775)*dust;
  float lit=skyOpening(uv,path);
  vec3 gain=vec3(9.267698,7.162831,4.806637)*(.001*path*lit);
  vec3 direct=sigma*gain;
  // The distant sky calculation already contains its light path.
  return eye.z< -5100.?vec3(0.):direct*airShare;
 }`

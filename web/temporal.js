// Linear HDR temporal accumulation. No offline frames. History lives on the unjittered grid.
// Disocclusion rejection uses stored metric eye depth and a small YCoCg variance neighbourhood.
export const reprojection=/*glsl*/`
 uniform sampler2D master,accum,depthMap;
 varying vec2 vUv;
 uniform mat4 backward;
 uniform float nearPlane,farPlane,trust;
 uniform vec2 pixel;
 vec3 ycocg(vec3 c){
  return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),.5*c.g-.25*(c.r+c.b));
 }
 vec3 rgb(vec3 y){
  return vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);
 }
 float linear(float raw){return nearPlane*farPlane/((nearPlane-farPlane)*raw+farPlane);}
 vec3 historyAt(vec2 uv){
  vec2 p=uv/pixel-.5;
  vec2 f=fract(p),f2=f*f,f3=f*f2;
  vec2 a=-.5*f3+f2-.5*f;
  vec2 b=1.5*f3-2.5*f2+1.;
  vec2 c=-1.5*f3+2.*f2+.5*f;
  vec2 d=.5*f3-.5*f2;
  vec2 m=b+c;
  vec2 q=(floor(p)+.5)*pixel;
  vec2 inside=q+c/m*pixel,lo=q-pixel,hi=q+pixel*2.;
  float coeff=m.x*m.y+(a.x+d.x)*m.y+(a.y+d.y)*m.x;
  vec3 sum=texture2D(accum,inside).rgb*(m.x*m.y);
  sum+=texture2D(accum,vec2(lo.x,inside.y)).rgb*(a.x*m.y);
  sum+=texture2D(accum,vec2(hi.x,inside.y)).rgb*(d.x*m.y);
  sum+=texture2D(accum,vec2(inside.x,lo.y)).rgb*(m.x*a.y);
  sum+=texture2D(accum,vec2(inside.x,hi.y)).rgb*(m.x*d.y);
  return max(vec3(0.),sum/coeff);
 }
 void main(){
  vec4 sampleNow=textureLod(master,vUv,0.);
  vec3 current=max(sampleNow.rgb,vec3(0.));
  float rawZ=textureLod(depthMap,vUv,0.).r;
  float z=linear(rawZ);
  vec4 prev=backward*vec4(vUv*2.-1.,rawZ*2.-1.,1.);
  vec2 uv=prev.xy/prev.w*.5+.5;
  if(trust<=0.||prev.w<=0.||any(greaterThan(abs(uv-.5),vec2(.499)))){
   gl_FragColor=vec4(current,z);return;
  }
  float oldZ=texture2D(accum,uv).a;
  float diff=abs(oldZ-z*prev.w);
  float mismatch=smoothstep(.008+.01*z,.023+.078*z,diff);
  vec3 c=ycocg(current),mu=vec3(0.),m2=mu;
  vec3 mx=c,mn=c;
  float crown=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec4 s=textureLod(master,vUv+vec2(float(i),float(j))*pixel,0.);
   vec3 a=ycocg(s.rgb);
   crown=max(crown,s.a);
   mu+=a;m2+=a*a;mx=max(a,mx);mn=min(a,mn);
  }
  mu/=9.;
  vec3 stdv=sqrt(abs(m2/9.-mu*mu));
  float speed=length((uv-vUv)/pixel);
  float motion=smoothstep(.6,12.,speed);
  float radius=mix(1.63,1.04,motion);
  vec3 low=min(c,max(mn,mu-stdv*radius)),high=max(c,min(mx,mu+stdv*radius));
  vec3 his=ycocg(historyAt(uv));
  vec3 center=.5*(low+high);
  vec3 unit=(his-center)/(.5*(high-low)+.00025);
  vec3 e=abs(unit);
  vec3 safe=center+(his-center)/max(max(max(e.x,e.y),e.z),1.);
  float unstable=clamp(abs(his.x-safe.x)/(max(.018,c.x)+max(.018,his.x)),0.,1.);
  float settle=mix(.868,.692,motion)*mix(1.,mix(.78,.12,motion),mismatch);
  settle*=mix(1.,.38,unstable);
  if(crown>1.01&&sampleNow.a>=0.){
   // MSAA resolves the colour of a thin branch against sky but stores
   // a single depth. The local colour bounds still guard disocclusion.
   float certainty=1.-smoothstep(.09,.7,unstable);
   settle=max(settle,certainty*mix(.846,.59,motion));
  }
  // A transparent pane exposes both a foreground solid depth and a
  // reflected view. Rotation is common to both. Reproject a second time
  // at infinity, and compare evidence over the two incompatible offsets.
  float covered=1.-smoothstep(-.094,-.001,sampleNow.a);
  if(covered>0.){
   vec4 farPoint=backward*vec4(vUv*2.-1.,1.,1.);
   vec2 farUV=farPoint.xy/farPoint.w*.5+.5;
   float gap=length((uv-farUV)/pixel);
   float reactive=covered*smoothstep(.18,1.29,gap);
   if(reactive>.001){
    vec2 alt=mix(uv,farUV,.869);
    vec3 other=ycocg(historyAt(alt));
    vec3 scale=.5*(high-low)+.00025;
    vec3 offAxis=abs((other-center)/scale);
    vec3 inBounds=center+(other-center)/max(max(max(offAxis.x,offAxis.y),offAxis.z),1.);
    vec3 error=abs(his-c)-abs(other-c);
    float score=dot(error,vec3(1.,.382,.365))/(.016+c.x+stdv.x);
    float pass=smoothstep(-.087,.059,score)*reactive;
    safe=mix(safe,inBounds,pass);
    float prior=clamp(abs(other.x-inBounds.x)/(.014+other.x+c.x),0.,1.);
    float disagree=abs(inBounds.x-c.x)/(.028+c.x+stdv.x);
    settle=mix(settle*(1.-reactive*.625),.653*max(.1,1.-prior-.873*disagree),pass);
    vec3 avg=clamp(mu-c,-.82*stdv,.82*stdv);
    current=max(vec3(0.),current+rgb(avg)*reactive*.349);
   }
  }
  float t=settle*trust;
  float l0=1./(1.+c.x),l1=1./(1.+max(0.,safe.x));
  vec3 result=(l0*(1.-t)*current+l1*t*max(vec3(0.),rgb(safe)))/max(1.e-6,l0*(1.-t)+l1*t);
  gl_FragColor=vec4(result,z);
 }`
function halton(index,base){
 let x=0,q=1
 while(index){q/=base;x+=q*(index%base);index=Math.floor(index/base)}
 return x-.5
}
export const pattern=Array.from({length:16},(_,i)=>[halton(i+1,2),halton(i+1,3)])

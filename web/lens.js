// Camera-space processing is limited to the photographic display pass.
// All coefficients below act on scene-linear RGB before the display LUT.
export const optics=/*glsl*/`
 uniform float opticWeight;
 uniform bool noResolve;
 float lensY(vec3 c){return dot(vec3(.2126,.7152,.0722),c);}
 vec3 localDetail(vec2 uv,vec3 c){
  float Y=max(.00001,lensY(c));
  vec4 s=vec4(lensY(textureLod(master,uv-pixel*vec2(1.,0.),0.).rgb),
              lensY(textureLod(master,uv+pixel*vec2(1.,0.),0.).rgb),
              lensY(textureLod(master,uv-pixel*vec2(0.,1.),0.).rgb),
              lensY(textureLod(master,uv+pixel*vec2(0.,1.),0.).rgb));
  float lo=min(min(s.x,s.y),min(s.z,s.w));
  float hi=max(max(s.x,s.y),max(s.z,s.w));
  float span=(max(hi,Y)-min(lo,Y))/(hi+Y+lo+.015);
  // Constrain the correction on high contrast silhouettes and highlights,
  // including the sun through a canopy. No channel can change sign.
  float strength=.373*(1.-smoothstep(.32,.756,span))*(1.-smoothstep(.69,1.7,Y));
  float delta=(Y-dot(s,vec4(.25)))/(.008+Y);
  return c*(1.+clamp(delta*strength,-.097,.097));
 }
 vec3 ring(vec2 uv,float mip,vec2 offset){
  vec2 b=vec2(-offset.y,offset.x);
  return .25*(textureLod(haze,uv+offset*pixel,mip).rgb+
              textureLod(haze,uv-offset*pixel,mip).rgb+
              textureLod(haze,uv+b*pixel,mip).rgb+
              textureLod(haze,uv-b*pixel,mip).rgb);
 }
 vec3 glare(vec2 uv){
  // Conservative point-spread tail. A small total fraction of the bright
  // flux is redistributed, with a broad low-weight falloff at 2–5 degrees.
  vec3 glow=textureLod(haze,uv,.0).rgb*.233;
  glow+=ring(uv,0.,vec2(3.07,.71))*.241;
  glow+=ring(uv,1.1,vec2(5.31,4.85))*.192;
  glow+=ring(uv,2.21,vec2(13.61,3.4))*.147;
  glow+=ring(uv,3.45,vec2(25.6,23.08))*.114;
  glow+=ring(uv,4.91,vec2(63.,17.2))*.073;
  return glow;
 }
 vec3 restoreChromaticity(vec3 display,vec3 exposed){
  float linearY=lensY(exposed),displayY=lensY(display);
  vec3 chroma=exposed*displayY/max(.00001,linearY);
  vec3 diff=chroma-display;
  float chromaRange=max(diff.r,max(diff.g,diff.b))-min(diff.r,min(diff.g,diff.b));
  float a=(.088+.078*smoothstep(.16,.51,displayY))*(1.-smoothstep(.63,.89,displayY));
  a*=1.-.67*smoothstep(.41,1.21,chromaRange);
  // Stop inside the display gamut without clipping a single primary.
  vec3 headroom=mix(display,1.-display,step(0.,diff))/max(abs(diff),vec3(.00001));
  a=min(a,.86*min(headroom.x,min(headroom.y,headroom.z)));
  return display+diff*a;
 }
`
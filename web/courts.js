// Ground-specific sampling only in the 192 × 160 m Three Chapels tile.
// Two appearance maps serve both walking directions and reflected cameras.
export const bituminous=/*glsl*/`
#ifdef OLD_GROVE
 uniform sampler2D tar;
 vec3 randomPatch(vec2 i){
  vec3 t=fract(vec3(i.xyx)*vec3(.13731,.21913,.17831));
  t+=dot(t,t.yxz+31.79);
  return fract((t.xxy+t.yzz)*t.zyx);
 }
 // The map is in perceptual brightness plus normal x/y. Compute the
 // derivatives outside the address permutation: no mip seam at a triangle.
 vec3 pitchAt(vec2 cell,vec2 m,vec2 dx,vec2 dy){
  vec3 u=randomPatch(cell);
  float a=6.2831853*u.z;
  vec2 dir=vec2(cos(a),sin(a));
  mat2 turn=mat2(dir,vec2(-dir.y,dir.x));
  mat2 rot=turn*((.933+.161*fract(u.x*19.6))/2.47);
  vec3 q=textureGrad(tar,rot*m+u.xy,rot*dx,rot*dy).rgb-vec3(.49412,.5,.5);
  return vec3(q.r,transpose(turn)*(q.gb*vec2(1.,-1.)));
 }
 vec3 aggregate(vec2 m,vec2 dx,vec2 dy){
  vec2 tri=mat2(1.,0.,-.577350269,1.154700538)*m*.843;
  vec2 corner=floor(tri),f=fract(tri);
  float b=step(1.,f.x+f.y);
  vec3 points=abs(vec3(1.-f.x-f.y,f-vec2(b)));
  // Hermite weights remove the change of first derivative at the cell
  // boundaries. A variance correction keeps worn grit visible in blends.
  vec3 w=points*points*(3.-2.*points);
  w*=inversesqrt(max(.001,dot(w,w)));
  vec3 x=pitchAt(corner+b,m,dx,dy);
  vec3 y=pitchAt(corner+vec2(1.-b,b),m,dx,dy);
  vec3 z=pitchAt(corner+vec2(b,1.-b),m,dx,dy);
  return w.x*x+w.y*y+w.z*z;
 }
 float courtEdge(vec2 m){
  vec2 fade=1.-smoothstep(vec2(69.,58.),vec2(84.,74.),abs(m+vec2(4.,0.)));
  return fade.x*fade.y;
 }
#endif
`

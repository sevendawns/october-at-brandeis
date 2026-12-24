// December. At runtime only these replacements enter the winter programs.
// They share all geometry, stone/brick detail, relief and BRDF parameters,
// the measured glass transmission, solar cascade code (aimed at the moon)
// and the actual reflected views with the October pipeline.
export const winterSky=/*glsl*/`
 uniform vec4 lightChannels;
 vec3 skyLight(vec3 d){
  float q=pow(sat(d.y),.54);
  float m=max(0.,dot(d,sun));
  vec3 dome=mix(vec3(.035,.051,.086),vec3(.0031,.0085,.029),q);
  vec3 rim=vec3(.027,.051,.088)*pow(m,5.);
  rim+=vec3(.112,.152,.199)*pow(m,41.)+vec3(.39,.476,.588)*pow(m,408.);
  return dome+rim;
 }`
export const skyDome=/*glsl*/`
 vec3 d=normalize(ray);
 vec3 col=skyLight(d);
 // Snow-bearing strata have a pale underside towards the horizon.
 // There is no clear sun disc. The broad terminator never follows the eye.
 vec2 horizon=d.xz/(.176+max(d.y,0.));
 vec2 a=horizon*vec2(1.91,2.62)+vec2(3.71+.0019*clockTime,-8.17);
 float sheet=fbm(a*.749);
 float drift=fbm(a*1.866+vec2(sheet*.79,.0027*clockTime));
 float clouds=smoothstep(.24,.88,.62*sheet+.38*drift);
 float opening=pow(max(0.,dot(d,sun)),183.);
 vec3 low=mix(vec3(.038,.05,.069),vec3(.0095,.017,.039),smoothstep(-.02,.61,d.y));
 col=mix(col,mix(low,low*.649,drift)+opening*vec3(.087,.135,.162),clouds*.73);
 col+=vec3(.012,.01,.0065)*exp(-13.*abs(d.y));
 col=mix(vec3(.012,.016,.023),col,smoothstep(-.119,.02,d.y))*lightChannels.x;`
export const veil=/*glsl*/`
 vec3 aerial(vec3 c,vec3 d,float dist){
  float h=pow(max(0.,dot(d,sun)),7.);
  vec3 sky=mix(vec3(.039,.055,.083),vec3(.015,.028,.052),smoothstep(-.078,.63,d.y));
  sky+=vec3(.02,.031,.061)*h;
  float a=exp(-max(dist-3.,0.)*.00218);
  return mix(sky*lightChannels.x,c,a);
 }`

// Four scalar relief channels, static transport, visibility and a compact
// list of actual lamps share a pair of samplers in the forward pipeline.
export const lookup=/*glsl*/`
 precision highp sampler2DArray;
 uniform sampler2DArray winterAtlas;
 uniform highp sampler2D lamps;
 uniform int lampOffset;
 uniform float winterPlate;
 // lightChannels carries sky, directional, baked and local contributions.
 uniform vec4 stateChannels; // glass, water, snowpack, falling
 const vec3 lunarBeam=vec3(.08,.133,.198);
 vec3 snowAddress(vec2 xz){
  vec2 at=clamp((xz+vec2(480.,400.))*3.,vec2(.001),vec2(4063.999));
  vec2 tile=floor(at/1016.);
  return vec3(at-tile*1016.+4.,tile.x+4.*tile.y);
 }
 vec4 packedRegion(vec3 at){
  vec2 g=vec2(mod(at.z,2.),mod(floor(at.z*.5),2.));
  return textureLod(winterAtlas,vec3((g+at.xy/1024.)*.5,16.+floor(at.z*.25)),0.);
 }
 vec4 skyCell(vec3 at){return textureLod(winterAtlas,vec3(at.xy/1024.,at.z),0.);}
 float ceilingAt(vec3 at){
  vec2 code=texelFetch(winterAtlas,ivec3(at),0).rg;
  return dot(code,vec2(326.4,1.275))-80.;
 }
 // Do the comparison before filtering where roofs change height.
 float underCover(vec3 at,float h){
  vec2 q=at.xy-.5;
  vec3 k=vec3(floor(q),at.z);
  vec4 v=vec4(ceilingAt(k),ceilingAt(k+vec3(1,0,0)),
              ceilingAt(k+vec3(0,1,0)),ceilingAt(k+vec3(1,1,0)));
  vec4 cover=smoothstep(h+.056,h+.265,v);
  vec2 pair=mix(cover.xz,cover.yw,fract(q.x));
  return mix(pair.x,pair.y,fract(q.y));
 }
 vec3 lightField(vec3 p,vec3 bn,vec3 at,vec4 skyMap,vec4 region,vec2 chart){
  float agl=p.y-region.r*96.+44.;
  float high=smoothstep(.42,5.3,agl);
  float roof=step(p.y+.284,dot(skyMap.rg,vec2(326.4,1.275))-80.);
  #ifdef PROBED
   // Upright reveals, window panels and freestanding metalwork have no
   // bake chart. Test each neighbouring top at the receiver height
   // before filtering, a little way out on the exposed face. Blending
   // the heights first would project false triangular eaves on a wall.
   if(high>.001&&abs(bn.y)<.6){
    roof=underCover(snowAddress(p.xz+bn.xz*.184),p.y+.12);
   }
  #endif
  float up=sat(.53+.47*bn.y);
  float open=mix(skyMap.b,.96,high);
  open*=1.-.675*roof*high;
  float bounce=skyMap.a*skyMap.a*(1.-.87*high);
  #ifdef WALL_BAKE
   if(winterPlate>=0.){
    float sheet=floor(winterPlate*.25);
    vec2 a=vec2(mod(winterPlate,2.),mod(floor(winterPlate*.5),2.));
    vec2 uv=.5*(a+clamp(chart,vec2(.001),vec2(.999)));
    vec3 m=textureLod(winterAtlas,vec3(uv,20.+sheet),0.).rgb;
    float w=smoothstep(.3,.99,m.b);
    open=mix(open,m.r,w);
    bounce=mix(bounce,m.g*m.g,w);
   }
  #endif
  float needles=region.g*(1.-smoothstep(2.,10.,agl));
  open*=1.-.524*needles;
  vec3 hemi=mix(vec3(.024,.032,.046),vec3(.043,.082,.144),up);
  vec3 sky=hemi*(.092+.908*open)*lightChannels.x;
  vec3 warm=vec3(1.,.574,.298)*bounce*.534*lightChannels.z;
  return sky+warm;
 }
 vec3 limbSky(vec3 p,vec3 bn){
  vec3 at=snowAddress(p.xz);
  return lightField(p,bn,at,skyCell(at),packedRegion(at),vec2(0.));
 }
 vec4 recordAt(int i){return texelFetch(lamps,ivec2(i&1023,i>>10),0);}
 // Real lamp shades get an integrated vertical photometric profile.
 // The same curve is used in the static bounce and on falling flakes.
 float photometry(vec4 b,vec3 dir){
  if(b.w>=0.)return sat((dot(dir,b.xyz)-b.w)/(1.-b.w));
  float power=.76+.24*sat(-dir.y);
  if(b.w< -1.5){
   float bin=clamp(dir.y*64.+64.,0.,127.99997);
   vec2 cell=recordAt(int(b.x)+int(bin)).rg;
   power*=cell.x+fract(bin)*cell.y;
  }
  return power;
 }
 #ifdef ROOM_BOUNCE
 uniform int roomStart;
 vec4 roomSample(int id,vec2 q){
  ivec2 origin=ivec2(id%112,(id/112)%112)*9;
  return textureLod(winterAtlas,vec3((vec2(origin)+q+.5)/1024.,float(roomStart+id/12544)),0.);
 }
 vec3 returnFromRoom(vec3 p,vec3 n){
  p+=n*.263;
  vec2 at=(p.xz+vec2(480.,400.))*.25;
  ivec2 uv=ivec2(floor(at));
  if(uv.x<0||uv.x>=336||uv.y<0||uv.y>=320)return vec3(0.);
  vec2 bank=recordAt(uv.x+uv.y*336).zw;
  if(bank.x<.5)return vec3(0.);
  float y=clamp((p.y-bank.y)/.75,.0,26.999);
  int id=(int(bank.x)-1)*28+int(y);
  vec2 q=fract(at)*8.;
  vec4 sampleA=roomSample(id,q);
  vec4 sampleB=roomSample(id+1,q);
  float power=mix(sampleA.r*sampleA.r,sampleB.r*sampleB.r,fract(y));
  vec3 dir=mix(sampleA.gba,sampleB.gba,fract(y))-.5;
  float cosine=clamp(1.+3.4*dot(dir,n),.27,2.31);
  // The second interreflection is approximated as a diffuse tail in
  // pale enclosed rooms. The angular term comes from ray hits, not UV.
  return vec3(1.,.643,.386)*(power*(cosine+.39)*lightChannels.z);
 }
 #endif
 ivec2 cluster(vec3 p){
  ivec2 u=ivec2(floor((p.xz+vec2(480.,400.))*.25));
  if(u.x<0||u.y<0||u.x>=336||u.y>=320)return ivec2(0);
  return ivec2(recordAt(u.x+u.y*336).xy);
 }
 float atlasDist(ivec3 pt,bool upper){
  vec4 v=texelFetch(winterAtlas,pt,0);
  return dot(upper?v.ba:v.rg,vec2(65280.,255.)/65535.);
 }
 #if defined(ROOM_BOUNCE) || defined(MARBLE_MARKER)
 // Area sources in an enclosed room. The ray across a broad diffuser
 // illuminates both sides of a narrow grill shadow. Compare against
 // the extrapolated receiver plane so the filter won't shade the wall
 // itself. Footprint is measured in the light atlas, never on screen.
 float roomPenumbra(int id,vec2 q,vec3 ray,float d,float reach,vec3 n,float size){
  int tile=id>>1;
  ivec3 start=ivec3(ivec2(tile&7,(tile>>3)&7)*128,25+(tile>>6));
  vec2 nearest=floor(q+.5);
  float radius=clamp(1.36+size*5.7/max(.83,d),1.73,3.);
  float bias=.024+.007*d;
  float weight=0.,lit=0.;
  float signAt=dot(n,ray);
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
   vec2 tap=nearest+vec2(float(i),float(j));
   vec2 off=tap-q;
   float w=max(0.,1.-dot(off,off)/(radius*radius));
   if(w<=0.)continue;
   float z=atlasDist(start+clamp(ivec3(tap,0.),ivec3(0),ivec3(127)),(id&1)==1)*reach;
   vec2 oct=(tap-63.5)/63.;
   vec3 dir=vec3(oct.x,1.-abs(oct.x)-abs(oct.y),oct.y);
   if(dir.y<0.)dir.xz=(1.-abs(oct.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),oct));
   float limit=min(reach,d*clamp(abs(signAt)/max(.013,abs(dot(normalize(dir),n))),.57,1.56));
   lit+=w*smoothstep(limit-1.73*bias,limit-.32*bias,z);
   weight+=w;
  }
  return lit/max(.001,weight);
 }
 #endif
 float litFrom(int index,vec3 ray,float dist,float reach,float cosA,vec3 n,float area){
  vec2 o=ray.xz/dot(abs(ray),vec3(1.));
  if(ray.y<0.)o=(1.-abs(o.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),o));
  int i=index>>1;
  vec2 q=o*63.+63.5;
  float value=1.;
  #if defined(ROOM_BOUNCE) || defined(MARBLE_MARKER)
   if(area>.19&&dist>.7)value=roomPenumbra(index,q,ray,dist,reach,n,area);
   else
  #endif
  {
  ivec3 a=ivec3(ivec2(i&7,(i>>3)&7)*128+ivec2(q),25+(i>>6));
  bool second=(index&1)==1;
  vec4 z=vec4(atlasDist(a,second),atlasDist(a+ivec3(1,0,0),second),
              atlasDist(a+ivec3(0,1,0),second),atlasDist(a+ivec3(1,1,0),second))*reach;
  // Compare before the 2x2 filter. Account for slope at the receiver.
  float slope=sqrt(max(0.,1.-cosA*cosA))/max(.22,cosA);
  float pad=min(.298,.032+(.005+.021*slope)*dist);
  vec4 hit=smoothstep(dist-pad*1.51,dist-pad*.355,z);
  vec2 row=mix(hit.xz,hit.yw,fract(q.x));
  value=mix(row.x,row.y,fract(q.y));
  }
  return value;
 }
`
export const localFlux=/*glsl*/`
 // Look through a physical dorm sash into a shallow virtual room. Face
 // intersections give a changing view of the side walls as one walks past.
 // For full-size public glazing, actual walls, furniture and lamps are used.
 #ifdef CLOSED_SASH
 vec3 behindSash(vec3 d,vec3 axis,vec2 span,vec3 tint,vec3 eye,int i){
  vec3 right=vec3(axis.z,0.,-axis.x);
  vec2 uv=vec2(dot(right,d),d.y);
  if(any(greaterThan(abs(uv),span*.505))||abs(dot(axis,d)+.052)>.026)return vec3(0.);
  float seed=fract(float(i)*.618034+.2771);
  float facing=max(.001,dot(axis,eye));
  vec2 slope=vec2(-dot(right,eye),-eye.y)/facing;
  float depth=2.47+seed*1.61;
  vec2 reach=.5*span+vec2(.61,.49);
  vec2 hit=(reach-sign(slope)*uv)/max(abs(slope),vec2(.001));
  float at=min(depth,min(hit.x,hit.y));
  vec2 wall=uv+slope*at;
  // Light on linen and painted walls, sill shadow and a ceiling lamp.
  float shade=step(hit.x,at)*.34+step(hit.y,at)*(.71-.66*step(.0,wall.y));
  float back=smoothstep(depth-.03,depth,at);
  float seam=1.-smoothstep(.039,.067,abs(wall.x-(seed-.5)*1.37));
  float spandrel=1.-smoothstep(-.72,-.66,wall.y);
  float gradient=.66+.31*sat(.64+.64*wall.y);
  float cupboard=(.52*seam+.73*spandrel)*back;
  vec3 hue=tint/max(tint.r,.0001);
  vec3 room=hue*max(.027,(.74-.47*shade-.31*cupboard)*gradient);
  vec2 lamp=vec2((seed-.5)*1.32,reach.y-.38);
  vec2 c=(uv+slope*(.62+.64*seed)-lamp)*vec2(.84,1.57);
  float cone=(1.-smoothstep(.239,.274,length(c)))*smoothstep(.76,1.13,at);
  room+=hue*2.84*cone;
  // Partially drawn blinds. Their position is constant in room space.
  float fabric=step(.37,seed)*smoothstep(.49-.64*seed,.508-.64*seed,uv.y/span.y);
  float fold=.019*cos(uv.y*174.);
  room=mix(room,(.318+fold)*hue*gradient,fabric);
  float surround=smoothstep(.0,.11,min(.5*span.x-abs(uv.x),.5*span.y-abs(uv.y)));
  return room*(.36+.88*fract(seed*17.8))*(.45+.55*surround)*smoothstep(.01,.21,facing);
 }
 #endif
 float materialLobe(float nv,float nl,float nh,float a2){
  float v=1.-(1.-a2)*nh*nh;
  float d=a2/max(.000041,v*v);
  float g=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+.003);
  return d*g;
 }
 void onCampus(vec3 p,vec3 n,vec3 eye,float rough,
               out vec3 local,out vec3 shiny,out vec3 source){
  local=vec3(0.);shiny=vec3(0.);source=vec3(0.);
  if(lightChannels.w<=0.)return;
  ivec2 list=cluster(p);
  float nv=sat(dot(n,eye));
  for(int j=list.x;j<list.x+list.y;j++){
   int i=int(recordAt(j>>2)[j&3]);
   int k=lampOffset+i*4;
   vec4 a=recordAt(k);
   vec3 delta=p-a.xyz;
   float d2=dot(delta,delta),r2=a.w*a.w;
   if(d2>=r2)continue;
   vec4 b=recordAt(k+1),c=recordAt(k+2);
   #if defined(CLOSED_SASH)||defined(LIGHT_FACE)||defined(UPLIGHT_LENS)
    vec4 type=recordAt(k+3);
    #ifdef UPLIGHT_LENS
     // The diffuser sits inside the existing hood, 25 mm behind the light.
     if(type.y==2.&&d2<.013&&dot(n,b.xyz)>.93){
      float r=length(delta-dot(delta,b.xyz)*b.xyz);
      source+=c.rgb*(1.35+2.1*(1.-smoothstep(.008,.097,r)));
     }
    #elif defined(CLOSED_SASH)
     if(type.y==1.)source+=behindSash(delta,b.xyz,type.zw,c.rgb,eye,i);
    #else
     if(type.y==0.){
      float side=length(delta.xz);
      float center=b.w>=0.?type.w*.5+.032:0.;
      if(abs(delta.y-center)<.54*type.w+.022&&side<.52*type.z+.035){
       vec3 colour=c.rgb/max(.001,c.r);
       source+=colour*(b.w>=0.?4.17:3.13)*(.61+.39*nv);
      }
     }
    #endif
   #endif
   #ifdef GROUND
    if(b.w< -1.5&&delta.y< -1.8){
     // The solid flared foot is still in contact with the grade.
     // Ambient occlusion close to the rim only, independent of azimuth.
     float base=1.-smoothstep(.112,.635,length(delta.xz));
     source.z=max(source.z,base);
    }
   #endif
   float d=sqrt(max(.000001,d2));
   vec3 dir=delta/d;
   float incidence=-dot(n,dir);
   #ifdef THIN_MAT
    float nl=mix(abs(incidence),max(0.,incidence),.71);
   #else
    float nl=max(0.,incidence);
   #endif
   if(nl<.001)continue;
   float emit=photometry(b,dir);
   float cut=1.-d2/r2;
   float scale=emit*cut*cut*nl/(d2+c.w*c.w);
   if(scale*c.r<.00055)continue;
   float unblocked=litFrom(i,dir,d,a.w,abs(incidence),n,c.w);
   vec3 power=c.rgb*(scale*unblocked);
   local+=power;
   #ifndef THIN_MAT
    float width=min(1.,rough*rough+c.w*.53/max(.38,d));
    vec3 h=normalize(eye-dir);
    float nh=sat(dot(n,h));
    float coat=.034+.966*pow(1.-sat(dot(h,eye)),5.);
    shiny+=power*min(12.,coat*materialLobe(nv,nl,nh,width*width));
   #endif
  }
  local*=lightChannels.w;
  source*=lightChannels.w;
  shiny*=lightChannels.w;
 }
`
export const onStone=/*glsl*/`
  vec3 at=snowAddress(P.xz);
  vec4 skyMap=skyCell(at),region=packedRegion(at);
  vec3 amb=lightField(P,bn,at,skyMap,region,L);
  #ifdef ROOM_BOUNCE
   amb+=returnFromRoom(P,bn);
  #endif
  /*snowReceiver*/
  float nv=sat(dot(n,v));
  float nd=dot(n,sun);
  float lit=lightChannels.y*vis(P,bn);
  #ifdef RAKED_BEDS
   lit*=bedLight;
  #endif
  #ifdef WALTHAM
   lit*=localSun;
  #endif
  #ifdef FINE_GROUND
   lit*=attenuation.x;amb*=attenuation.y;
  #endif
  vec3 lampsOn,sheenLocal,fixture;
  onCampus(P,n,v,rough,lampsOn,sheenLocal,fixture);
  #ifdef GROUND
   float contact=sat(fixture.z);
   amb*=1.-.52*contact;
   lit*=1.-.33*contact;
   lampsOn*=1.-.56*contact;
   sheenLocal*=1.-.68*contact;
  #endif
  float s=sat(nd);
  vec3 diffuse=c*amb*cavity;
  vec3 direct=c*(lunarBeam*s*lit+lampsOn);
  #if defined(CANOPY)||defined(KALE)
   direct+=lit*c*lunarBeam*max(0.,-nd)*.31;
  #endif
  vec3 H=normalize(sun+v);
  float nh=sat(dot(n,H)),a2=rough*rough*rough*rough;
  vec3 refl=lunarBeam*s*lit*.031*materialLobe(nv,s,nh,a2)+sheenLocal;
`
export const emit=/*glsl*/`
  #if defined(LIGHT_FACE)||defined(UPLIGHT_LENS)
   col+=fixture;
  #endif
  #ifdef CLOSED_SASH
   col+=fixture*(1.-.91*pow(1.-nv,3.));
  #endif
`
export const transparent=/*glsl*/`
  #ifdef PANE
   #ifdef CLOSED_SASH
    gl_FragColor.a=mix(gl_FragColor.a,.96,smoothstep(.0004,.012,fixture.r));
   #endif
  #endif
  #if defined(PANE)||defined(GLASS)
   gl_FragColor.a*=stateChannels.x;
  #endif
`
export const reflecting=/*glsl*/`
 vec3 bottom=mix(vec3(.008,.013,.016),vec3(.016,.031,.029),noise(p*.35));
 vec3 shelfTint=mix(vec3(.118,.11,.081),vec3(.071,.082,.059),noise(p*5.3+scatter*55.));
 vec3 basin=limbSky(wp,normal)+lunarBeam*shade*lightChannels.y;
 vec3 deep=mix(shelfTint, bottom,depth)*basin;
 vec3 col=mix(deep,r*vec3(.903,.951,.968),fr*stateChannels.y);
 col*=.769+.231*br;
 float nl=pow(sat(dot(reflect(-v,normal),sun)),1085.);
 col+=lunarBeam*nl*.942*shade*lightChannels.y;
 col=aerial(col,-v,distance(cameraPosition,wp));
`
// Outdoor meshes have independent material programs in October. Keep
// their original texture, transmittance and microgeometric normals. They
// now sample the same incident field as the path immediately beside them.
export const woody=/*glsl*/`
  received=limbSky(P,n);
  vec3 branchFlux,ignored,incandescence;
  onCampus(P,n,v,.813,branchFlux,ignored,incandescence);
  #ifdef LEAF
   c=mix(c,vec3(dot(c,vec3(.289,.634,.077))),.239);
   c*=vec3(.701,.872,.893);
   float transmittance=.146+.163*pow(sat(dot(-v,sun)),3.);
   float beamOn=.717*sat(nl)+transmittance*(.51+.49*abs(nl));
   float surround=.61+.354*sat(canopy.y);
  #else
   float beamOn=sat(dot(n,sun));
   float surround=.69+.31*sat(woodOcclusion);
  #endif
  /*snowBranch*/
  indirect=c*received*surround;
  direct=c*(lunarBeam*lightChannels.y*beamOn*shadow+branchFlux);
`
export const grass=/*glsl*/`
   vec3 scattered=limbSky(P,n);
   vec3 lowFlux,unused,unused2;
   onCampus(P,n,v,.79,lowFlux,unused,unused2);
   c*=vec3(.863,.819,.762);
   /*snowBlade*/
   vec3 direct=c*(lunarBeam*lightChannels.y*sunStrength*visibility+lowFlux);
   vec3 indirect=c*scattered;
`
export const soilLitter=/*glsl*/`
  vec3 sky=limbSky(P,n);
  vec3 beam=lunarBeam*lightChannels.y;
  /*snowLitter*/
`
export const litterLit=/*glsl*/`
   vec3 lowFlux,unused,unused2;
   onCampus(P,n,v,.734,lowFlux,unused,unused2);
   direct=c*(beam*visibility*sat(dot(n,sun))+lowFlux);
   indirect=c*sky;
`
export const roots=/*glsl*/`
  vec3 lowFlux,unused,unused2;
  onCampus(P,n,eye,.745,lowFlux,unused,unused2);
  vec3 env=limbSky(P,n);
  /*snowChips*/
`
export const needles=/*glsl*/`
  vec3 lowFlux,unused,unused2;
  onCampus(P,n,v,.745,lowFlux,unused,unused2);
  /*snowNeedle*/
  vec3 direct=c*((.069+.776*sat(nl)+transmit)*lunarBeam*lightChannels.y*shadow+lowFlux);
  vec3 indirect=c*limbSky(P,n);
`
export const spurs=/*glsl*/`
  vec3 lowFlux,unused,unused2;
  onCampus(P,n,v,.791,lowFlux,unused,unused2);
  vec3 direct=pigment*((.75*sat(dot(n,sun))+through)*lunarBeam*lightChannels.y*shadow+lowFlux);
  vec3 indirect=pigment*limbSky(P,n);
`
export const eveningMeter=/*glsl*/`
  float bias=log2(.041)-avg/weight;
  float high=smoothstep(.019,.225,bright/weight);
  float correction=clamp(bias*.209-.239*high,-.527,.408);
`
export const eveningRate=/*glsl*/`
  float rate=prior>goal?1.541:.769;
`
export const optics=/*glsl*/`
  if(!manual&&post){
   float mx=max(c.r,max(c.g,c.b));
   c*=1.+.108*(1.-smoothstep(.001,.027,mx));
  }
`

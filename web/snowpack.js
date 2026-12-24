// An accumulation pass in the surface shader. Coordinates are in world
// metres in every route, reflection, level of detail and district.
// No change to the collidable survey or the depth of a stair.
export const materialHeader=/*glsl*/`
 uniform int walkBank,frostLayer;
 #ifdef WINTER_HEDGE
  flat varying float hedgeRole;
 #endif
 // X is interior coverage, Y is the centre of a cleared route.
 // Z is an exposed tread nose. W marks a real registered flight.
 vec4 walkway(vec3 p){
  ivec2 id=ivec2(floor((p.xz+vec2(480.,400.))*.25));
  if(id.x<0||id.x>=336||id.y<0||id.y>=320)return vec4(0.);
  ivec2 indices=ivec2(recordAt(walkBank+id.x+id.y*336).xy);
  for(int j=indices.x;j<indices.y;j+=3){
   vec4 m=recordAt(j);
   vec2 t=p.xz-m.xy;
   float x=dot(t,m.zw);
   vec4 b=recordAt(j+1);
   if(x<b.x-.017||x>b.y+.017)continue;
   float side=abs(t.y*m.z-t.x*m.w);
   if(side>b.z+.012)continue;
   vec2 ramp=recordAt(j+2).xy;
   if(abs(p.y-b.w-x*ramp.x)>.079)continue;
   float a=b.z-side;
   float edge=min(.286,b.z*.257);
   float nearEdge=min(x-b.x,b.y-x);
   return vec4(1.,smoothstep(.06*edge,edge,a),ramp.y*(1.-smoothstep(.016,.073,nearEdge)),ramp.y);
  }
  return vec4(0.);
 }
 vec4 crystalAt(vec2 pos,float mip){
  float w=1024.*exp2(-mip);
  float offset=max(0.,1024.-w*2.);
  vec2 uv=(vec2(offset,0.)+2.+fract(pos)*(w-4.))/1024.;
  return textureLod(winterAtlas,vec3(uv,float(frostLayer)+min(1.,mip)),0.);
 }
 vec4 packedPowder(vec2 pos,float lod){
  vec4 a=crystalAt(pos,floor(lod));
  vec4 b=crystalAt(pos,min(6.,floor(lod)+1.));
  return mix(a,b,fract(lod));
 }
 float exposureToSnow(vec3 p,vec3 at,float y){
  // Account for the slope across one 33 cm sample, especially on
  // the curved translucent roofs of the old courtyard.
  float tolerance=.035+.188*sqrt(max(0.,1.-y*y))/max(.31,y);
  return 1.-underCover(at,p.y+tolerance);
 }
 void drift(vec3 p,vec3 face,vec3 at,vec4 region,float marked,float footprint,
             inout vec3 surface,inout vec3 n,inout float rough,
             out float dust,out float damp){
  dust=0.;damp=0.;
  #if defined(HOUSE_DRY)||defined(WIRE_GRID)||defined(ROOM_BOUNCE)||defined(LIGHT_FACE)||defined(PANE)||defined(GLASS)||defined(STORM)||defined(NETTING)||defined(BOG)
   return;
  #else
   if(face.y<.31)return;
   #ifdef GROUND
    vec4 walk=vec4(0.);
   #else
    vec4 walk=walkway(p);
   #endif
   float ground=region.r*96.-44.;
   float rooted=1.-smoothstep(.184,.541,abs(p.y-ground));
   float cover=region.g*(1.-smoothstep(.64,8.,p.y-ground));
   float roots=region.a*rooted;
   float clear=region.b*4.-2.;
   float clearStrip=smoothstep(-.223,.21,clear);
   float open=exposureToSnow(p,at,face.y);
   // The planter intercepts some fresh snow. Its 33 cm mask can
   // overstate that footprint, so distinguish low neighbours from a roof.
   bool turf=walk.w<-.5;
   #ifdef UNCLEARED
    turf=true;
   #endif
   if(turf)open=max(open,.911*(1.-underCover(at,p.y+.972)));
   if(open<.004)return;
   vec2 xz=p.xz;
   // The two rotated scales decouple the snow grain from the concrete
   // seams. Derivatives are taken before the surface classification.
   float lod=clamp(log2(max(.001,footprint*423.)),0.,6.);
   float coarse=noise(xz*vec2(.362,.647)+vec2(9.526,.621));
   float veins=noise(xz*2.631+vec2(89.,21.));
   float moss=coarse*.67+veins*.33;
   vec2 sampleAt=xz*.419+.043*vec2(veins,coarse);
   vec4 ice=packedPowder(sampleAt,lod);
   mat2 turn=mat2(.8,.6,-.6,.8);
   vec4 cap=packedPowder(turn*xz*.132+vec2(.015,.899),max(0.,lod-1.677));
   float driftNoise=moss-.49+.31*(ice.b-.618)+.54*(cap.b-.627);
   float layer=1.08+.24*driftNoise-.305*cover;
   float sweep=0.;
   float margin=0.;
   float toe=0.;
   #ifdef GROUND
    // The original near-surface mask resolves the actual pavement
    // edge. The registered clearance only controls ploughed depth.
    // Only the surveyed vehicle lanes (green channel) get the
    // more continuous plough line. Pavements keep the broken edge.
    bool roadway=marked<0.;
    float lane=smoothstep(.23,.815,abs(marked));
    lane=max(lane,clearStrip*.86*rooted);
    // Displaced, slushy ridges belonging to the cleared side of the
    // pavement. The continuous field is common to all survey cells.
    float crumble=noise(xz*12.171+coarse*.663);
    float cleared=noise(xz*vec2(.178,.122)+vec2(58.,39.));
    float patchMix=smoothstep(.383,.782,cleared);
    float windrow=(.365*driftNoise+.149*(veins-.46)+.112*(crumble-.53));
    float bank=.116+.236*(coarse-.5)+.119*(cleared-.461)+mix(.192,.921,patchMix)*windrow;
    if(!roadway)bank=.167+.462*driftNoise+.292*(veins-.46)+.179*(crumble-.53);
    float edgeCut=clear-clamp(bank,-.081,.392);
    float ridge=1.-smoothstep(.064,.551,abs(edgeCut+.209));
    margin=ridge;
    sweep=lane*smoothstep(-.177,.443,edgeCut);
    sweep=max(sweep,lane*.741*(1.-ridge));
    float salt=(1.-smoothstep(.057,.537,abs(edgeCut)))*.166*(crumble-.618);
    float fine=mix(.213,.422,patchMix)*driftNoise;
    if(!roadway){
     salt=(1.-smoothstep(.057,.537,abs(edgeCut)))*.38*(crumble-.618);
     fine=.487*driftNoise;
    }
    layer=.929+mix(.487*driftNoise,fine,ridge)-.363*roots-.653*cover+.122*ridge+salt;
   #else
    toe=max(0.,walk.z);
    float tread=walk.y-.428*driftNoise-.142*(veins-.5);
    float motion=smoothstep(.04,1.,sat(tread));
    sweep=walk.x*motion;
    float walkwayTop=clearStrip*rooted*(1.-walk.x);
    sweep=max(sweep,walkwayTop);
    if(turf){
     sweep=0.;
     layer=.919+.312*driftNoise;
    }
    #ifdef OPAL_DOME
     sweep=0.;
     layer=.92+.314*driftNoise;
    #endif
    #ifdef STRIPE
     sweep=1.;
    #endif
    #ifdef DISTANT
     layer=.765+.197*driftNoise;
    #endif
   #endif
   float slope=smoothstep(.37+.085*driftNoise,.863,face.y);
   layer*=slope;
   layer-=sweep*(.997+.212*veins+.073*ice.b);
   float front=smoothstep(.115,.871,toe);
   layer=mix(layer,.101,front*.932);
   float shape=smoothstep(.097,.796,layer);
   float crystal=clamp(.856+.111*(ice.b-.63)+.166*driftNoise,.636,.98);
   float snow=shape*open;
   // Some submerged soil and lawn texture remains at the feet of
   // trunks, in tall grass, on shaded low spots and below needles.
   float through=.073+.192*cover+.246*roots;
   #ifdef GROUND
    through+=.037*noise(xz*9.227);
    float partial=through*(1.-.821*margin);
    snow*=1.-partial*clamp(.352-.477*driftNoise,.034,.88);
   #endif
   #ifdef WINTER_HEDGE
    if(hedgeRole>.5){
     // A connected crown can hold snow. The isolated cut-outs around
     // its perimeter are the tips of leaves, not broad snow shelves.
     float fleck=noise(xz*10.26+p.y*.974);
     float coverEdge=.695+.17*(veins-.5)+.237*(fleck-.5)+.131*driftNoise;
     float clump=smoothstep(coverEdge-.272,coverEdge+.144,face.y);
     snow=open*clump*(.907+.082*(coarse-.51));
     if(hedgeRole>1.5){
      // Tips a few centimetres above an upward shrub mass share
      // its cover even if the crown is in a different GLB packet.
      float support=(hedgeRole-2.)/15.;
      float rim=smoothstep(.317,.893,face.y);
      float nest=smoothstep(.114,.934,support+.162*(fleck-.5));
      snow=open*mix(.089*clump,.49+.41*rim,nest);
     }
     sweep=0.;
    }
   #endif
   #ifdef ASSEMBLY
    // Main foot traffic runs through both open ends. Keep the margins and joints damp.
    vec2 dp=p.xz-vec2(223.75,84.45);
    float edge=abs(dot(dp,vec2(.88295,-.46947)))+.269*driftNoise;
    float swept=1.-smoothstep(.49,1.22,edge);
    float seatRoof=smoothstep(1.235,1.52,length(dp))*smoothstep(.78,1.22,edge);
    snow=mix(snow,min(snow,.076+.48*max(0.,driftNoise+.16)),swept)*(1.-.854*seatRoof);
    sweep=max(sweep,swept);
   #endif
   #ifdef ARMILLARY
    if(marked<.5 || abs(marked-2.)<.5)snow*=.24;
    if(marked>2.5)snow*=.121+.18*driftNoise;
   #endif
   #ifdef DUALITY
    if(p.y>5.088 && p.y<6.255)snow*=.058;
   #endif
   #ifdef CURVED_SEAT
    float height=p.y-11.63;
    if(height>.315) snow=open*smoothstep(.43,.98,face.y)*(.819+.218*driftNoise);
    else snow*=.388;
   #endif
   #ifdef SCHOOL_FLAGS
    snow=0.;
   #endif
   dust=sat(snow);
   damp=sat(open*(sweep+.277*margin+toe)*(.621+.472*veins)*(1.-dust));
   surface*=1.-.191*damp;
   rough=mix(rough,min(rough,.386+.182*ice.w+.162*(coarse-.5)),damp);
   if(dust>.003){
    vec3 substrate=mix(surface*.584,vec3(crystal),smoothstep(.01,.68,dust));
    vec3 newSnow=vec3(1.018,1.,.991)*substrate;
    newSnow*=1.-.061*(1.-cap.b)-.029*coarse;
    surface=mix(surface,newSnow,dust);
    // The actual displaced normal of the older substrate is attenuated,
    // never carried at full amplitude through a fresh cover.
    vec2 fine=(ice.xy-.5)*vec2(1.,-1.);
    vec2 scale=transpose(turn)*((cap.xy-.5)*vec2(1.,-1.));
    vec2 gradient=.384*fine+.543*scale;
    float r=1.-smoothstep(.018,.078,footprint);
    gradient*=.49+.51*r;
    gradient+=vec2(veins-.48,driftNoise)*(.051+.088*margin);
    vec3 coverNormal=normalize(face+vec3(gradient.x,0.,gradient.y));
    n=normalize(mix(n,coverNormal,dust*.881));
    rough=mix(rough,clamp(.642+.357*ice.a+.067*driftNoise,.581,.83),dust);
   }
  #endif
 }
`
export const snowReceiver=/*glsl*/`
 float snowMark=0.;
 #ifdef ARMILLARY
  snowMark=Q.x;
 #endif
 #ifdef GROUND
  snowMark=lane>paving?-lane:paving;
 #endif
 vec2 dxWinter=dFdx(P.xz),dzWinter=dFdy(P.xz);
 float sampleWidth=sqrt(max(dot(dxWinter,dxWinter),dot(dzWinter,dzWinter)));
 float dust=0.,damp=0.;
 if(stateChannels.z>.5){
  drift(P,bn,at,region,snowMark,sampleWidth,c,n,rough,dust,damp);
  cavity=mix(cavity,1.,dust*.52);
  #ifdef DISTANT
   if(batchLimit<-.5)c=mix(c,vec3(.047,.055,.046),.81);
  #endif
 }
`
export const wetLight=/*glsl*/`
 if(damp>.01){
  vec3 r=reflect(-v,n);
  float fres=.035+.57*pow(1.-nv,4.17);
  float range=sat(amb.g*10.3);
  refl+=fres*damp*mix(.19,1.,range)*skyLight(r)*.741*lightChannels.x;
 }
`
// The crown and its near shoots share a slope and drift rule. Most
// upright bark never qualifies. Snow is kept on upward branches only.
export const branchHeader=/*glsl*/`
 float capFraction(vec3 p,vec3 face,float twig){
  if(face.y<.41)return 0.;
  vec3 at=snowAddress(p.xz);
  if(ceilingAt(at)>p.y+.19)return 0.;
  float shape=noise(p.xz*1.89+p.y*.73)*.72+.28*noise(p.xz*7.41+p.y*2.43);
  float cap=smoothstep(.47,.965,face.y);
  float thick=smoothstep(.255,.68,shape+twig*.12);
  return cap*thick;
 }
`
export const snowBranch=/*glsl*/`
  if(stateChannels.z>.5){
   #ifdef LEAF
    float cap=capFraction(P,normalize(N),.618);
    float evergreen=1.-smoothstep(.122,.186,F.r);
    c=mix(c,vec3(.69,.707,.714),cap*(.182+.677*evergreen));
   #else
    float cap=capFraction(P,normalize(N),.441);
    c=mix(c,vec3(.716,.743,.751),cap*.923);
   #endif
  }
`
export const snowNeedle=/*glsl*/`
 if(stateChannels.z>.5)c=mix(c,vec3(.68,.699,.728),capFraction(P,normalize(N),.61)*.888);
`
export const snowBlade=/*glsl*/`
 if(stateChannels.z>.5){
  #ifdef BLADE
   float tip=smoothstep(.01,.97,variation.y);
   float curl=noise(P.xz*4.23);
   vec3 strawDry=mix(vec3(.14,.099,.061),vec3(.412,.316,.187),variation.z*.58+tip*.32);
   c=mix(c,strawDry,.736);
   c=mix(c,vec3(.719,.728,.731),smoothstep(.366,.83,curl)*(.653-.518*tip));
  #else
   c=mix(c,vec3(.151,.081,.042),.381);
  #endif
 }
`
export const snowChips=/*glsl*/`
 if(stateChannels.z>.5){
  vec3 a=snowAddress(P.xz);
  vec4 r=packedRegion(a);
  if(ceilingAt(a)<P.y+.21&&r.g+.42*r.a<.523&&r.b<.54)discard;
 }
`
export const snowLitter=/*glsl*/`
 // The same instance has already passed the snow depth test in the
 // vertex shader. Contacts and the visible fold share a single seed.
`
export const coverHeader=/*glsl*/`
 uniform highp sampler2DArray winterAtlas;
 uniform vec4 stateChannels;
 // All vertices of a culm clump or of a leaf, including its two contact
 // meshes, have the same immutable centre. Do not cut triangles randomly.
 float buried(vec3 anchorP){
  vec2 q=clamp((anchorP.xz+vec2(480.,400.))*3.,vec2(.001),vec2(4063.999));
  vec2 tile=floor(q/1016.);
  vec3 at=vec3(q-1016.*tile+4.,tile.x+4.*tile.y);
  vec2 packedHeight=texelFetch(winterAtlas,ivec3(at),0).rg;
  if(dot(packedHeight,vec2(326.4,1.275))-80.>anchorP.y+.226)return .028;
  vec2 g=vec2(mod(at.z,2.),mod(floor(at.z*.5),2.));
  vec4 aux=textureLod(winterAtlas,vec3((g+at.xy/1024.)*.5,16.+floor(at.z*.25)),0.);
  float sparse=smoothstep(.428,.576,aux.b);
  return clamp(1.087-.668*aux.g-.293*aux.a-.483*sparse,.155,1.);
 }
 float flakeSeed(vec2 q){
  vec3 p=fract(q.xyx*vec3(.13313,.13303,.12721));
  p+=dot(p,p.yzx+17.41);
  return fract((p.x+p.y)*p.z);
 }
`
export const coverAnchor=/*glsl*/`
 if(stateChannels.z>.5){
  #ifdef WATER_LEAF
   gl_Position=vec4(3.,3.,3.,1.);return;
  #endif
  float depth=buried(anchor.xyz);
  float choice=flakeSeed(anchor.xz*.7146);
  #ifdef BLADE
   float curlback=.024*depth;
   if(choice<smoothstep(.01,1.,depth)*.632&&anchor.w<.158){gl_Position=vec4(3.,3.,3.,1.);return;}
   ctr.y-=min(curlback,anchor.w*.49);
  #else
   if(choice<.71+.259*depth){gl_Position=vec4(3.,3.,3.,1.);return;}
  #endif
 }
`
export const foldAnchor=/*glsl*/`
 if(stateChannels.z>.5){
  float depth=buried(anchor.xyz);
  if(flakeSeed(anchor.xz*.7146)<.622+.361*depth){gl_Position=vec4(3.,3.,3.,1.);return;}
 }
`
export function enable(map){
 const layers={...map,coverHeader,coverAnchor,foldAnchor}
 layers.shrubVertex=`
  #ifdef WINTER_HEDGE
   attribute float sprayKind;
   flat varying float hedgeRole;
  #endif`
 layers.shrubFlag=`
  #ifdef WINTER_HEDGE
   hedgeRole=sprayKind;
  #endif`
 layers.lighting+=materialHeader
 layers.thinLighting+=branchHeader
 layers.onStone=layers.onStone.replace('/*snowReceiver*/',snowReceiver)+wetLight
 for(const [k,v] of Object.entries({woody:snowBranch,needles:snowNeedle,grass:snowBlade,roots:snowChips,soilLitter:snowLitter})){
  layers[k]=layers[k].replace(/\/\*snow[A-Za-z]+\*\//,v)
 }
 return layers
}

import {TreeWindow,primeExtent} from './treewindow.js'
import {CanopyCells,makeBatches,fillBatches} from './canopy.js'
import * as T from 'three'
import {closeShoot,makeSpruce} from './needles.js'
import {makePetioles} from './petioles.js'
import {share} from './branches.js'
import {BoleVisibility} from './woodcuts.js'
import {SunTrees} from './casters.js'
import {ambientCube} from './volume.js'
import {westBed,rootGrade} from './west.js'
import {fieldPattern} from './turf.js'
import {image,air,occlusion,output,relief} from './light.js'
const litVertex=/*glsl*/`
${ambientCube}
${closeShoot}
attribute vec2 uv1;
attribute vec2 stepsLOD;
#ifdef TWIG_FOOTPRINT
 uniform float radiusPx;
#endif
#ifdef PHENOLOGY
 attribute vec2 ageBand;
 attribute vec4 season;
#endif
#ifdef LEAF
 attribute vec3 budOffset;
#else
 attribute vec2 bedSlope;
 #ifdef SKIN_CHART
  attribute vec4 stemUV;
  varying vec3 sheet;
 #endif
#endif
uniform vec3 visitor;
varying vec2 level;
varying vec3 irradiance;
uniform float clockTime;
varying vec3 P,N,F;
varying vec2 Q;
varying vec3 canopy;
#ifdef LEADER
 varying vec3 localBark,localNorm;
#endif
void main(){
 #ifdef LEADER
  localBark=position;
  localNorm=normal;
 #endif
 vec3 p=position;
 Q=uv;
 #ifdef SKIN_CHART
  sheet=vec3(stemUV.xy+vec2(Q.x,1.-Q.y)*stemUV.zw,step(.00001,stemUV.z));
 #endif
 vec4 wp;
 vec3 origin=instanceMatrix[3].xyz;
 vec2 offset=clamp(stepsLOD*.073,vec2(2.45),vec2(10.));
 float lodD=length(origin.xz-visitor.xz);
 level=smoothstep(stepsLOD-offset,stepsLOD+offset,vec2(lodD));
 #ifdef LEAF
  // Each level grows from the same branch. Switch projected leaf area, not pixel coverage.
  float extent=sqrt(clamp(level.x-level.y,0.,1.));
  #ifdef NEAR_FIR
   vec3 bud=(instanceMatrix*vec4(position-8.*budOffset,1.)).xyz;
   extent*=sqrt(1.-branchMix(uv1,length(bud-visitor)));
  #endif
  /*:dec.sparse*/
  /*:end*/
  p-=(1.-extent)*8.*budOffset;
 #endif
 wp=instanceMatrix*vec4(p,1.);
 #ifndef LEAF
  // Align the full collar with each tree's own grade. The derivative is
  // carried into the normal and the same transform is used for shadow depth.
  float heightScale=max(.13,abs(instanceMatrix[1].y));
  float rootFade=clamp((p.y-.035)/1.12,0.,1.);
  float strength=1.-rootFade*rootFade*(3.-2.*rootFade);
  float lift=dot(wp.xz-origin.xz,bedSlope);
  wp.y+=strength*lift;
  float strain=max(.1,1.-6.*rootFade*(1.-rootFade)*lift/(heightScale*1.12));
 #endif
 float factor=clamp(abs(instanceMatrix[1].y)*1.85,.17,1.);
 float sway=clamp(p.y/18.,0.,1.)*factor;
 float t=clockTime*.82;
 float gust=sin(t*1.81+origin.x*.108+origin.z*.156)+.63*sin(t*.67+origin.z*.72);
 wp.x+=.046*gust*sway*sway;
 wp.z+=.032*sin(t+origin.z*.91)*sway;
 #ifdef LEAF
  float twitch=.014*sin(wp.x*1.37+wp.z*.32+t*2.53)+.012*sin(wp.z*2.25+wp.x*.46+t*3.61);
  #ifdef BLADE_3D
   twitch*=.68*smoothstep(.061,.923,1.-fract(uv.y*4.));
  #elif defined(AXIL)
   twitch*=.61*smoothstep(.109,.903,1.-fract(uv.y*4.));
  #endif
  wp.x+=twitch*.82*factor;
  wp.y+=twitch*1.02*factor;
 #endif
 P=wp.xyz;
 mat3 B=mat3(instanceMatrix);
 N=normalize(B*(normal/vec3(dot(B[0],B[0]),dot(B[1],B[1]),dot(B[2],B[2]))));
 #ifndef LEAF
  N.xz=N.xz*strain-N.y*strength*bedSlope;
  N=normalize(N);
 #endif
 #ifndef DEPTH
  #ifdef LEAF
   irradiance=probe(P,origin.y,normalize(vec3(N.x,.67+.5*abs(N.y),N.z)));
  #else
   irradiance=probe(P,origin.y,N);
  #endif
 #endif
 canopy=vec3(uv1,p.y);
 /*:dec.leafColour*/
 F=instanceColor;
 /*:end*/
 gl_Position=projectionMatrix*viewMatrix*wp;
 #ifdef TWIG_FOOTPRINT
  if(uv1.y<.04){
   // The tiny tube UV flag is inverted by the GLTF exporter.
   // Keep the original shaded surface and axial depth.
   vec3 slope=mat3(viewMatrix)*N;
   float edge=smoothstep(0.,9.,min(lodD-stepsLOD.x,stepsLOD.y-lodD));
   gl_Position.xy+=(radiusPx*edge*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.)*slope.xy)*gl_Position.w;
  }
 #endif
 #ifdef PHENOLOGY
  // The growth and abscission fields are fixed per blade. Whole blades
  // are absent, rather than fading with the location of the viewer.
  // A hand-shaped hedge or evergreen may use the same silhouette.
  // Without an annual record keep all blades and the survey colour,
  // as in the Cycles scene. Bare crowns have no submitted leaf rows.
  /*:dec.deciduous*/
  if(season.x>0.){
   if(ageBand.x>season.x)gl_Position=vec4(-2.,-2.,-2.,1.);
   #ifndef DEPTH
    vec2 stand=wp.xz-origin.xz;
    float prospect=dot(stand,season.zw)*inversesqrt(dot(stand,stand)+1.);
    float age=clamp(ageBand.y+prospect,0.,1.);
    float shift=age-season.y;
    float lime=step(F.r,F.g*1.072);
    vec3 fresh=mix(vec3(.083,.158,.030),F,.24*lime);
    vec3 russet=vec3(.203,.044,.010);
    vec3 gold=mix(F,vec3(.519,.282,.043),mix(.28,.76,lime));
    vec3 peak=mix(F,russet,.115);
    F=mix(fresh,gold,smoothstep(-.104,.092,shift));
    F=mix(F,peak,smoothstep(.083,.233,shift));
    F=mix(F,russet,.39*smoothstep(.81,1.06,age));
   #endif
  }
  /*:end*/
 #endif
}`
const litFragment=/*glsl*/`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 ${occlusion}
 ${relief}
 uniform float enableProbes;
 #if defined(UNDERSTORY) || defined(BROADLEAF)
  uniform vec3 walkingEye;
  uniform float leafStep;
  uniform mat4 mat2Sun;
  uniform vec2 detailStep;
  uniform sampler2D smL,sm2;
 #endif
 varying vec3 irradiance;
 varying vec3 P,N,F,canopy;
 varying vec2 level;
 varying vec2 Q;
 uniform sampler2D map,nmap;
 uniform float threshold;
 uniform vec2 woodSize;
 #ifdef SKIN_CHART
  varying vec3 sheet;
  uniform sampler2D woodyLight;
 #endif
 #ifdef ROOT_EARTH
  ${fieldPattern}
  uniform highp sampler2DArray loamLayers;
  ${rootGrade}
 #endif
 #ifdef LEADER
  varying vec3 localBark,localNorm;
  uniform sampler2D oldTreeColor,oldTreeNormal;
  #ifdef WEST_SOIL
   uniform sampler2D rootMap;
   ${westBed}
  #endif
  // Directional hemispherical reflectance of the very broad bark
  // lobe from qa/bark_ggx.py. F0=.034, not for polished materials.
  float woodSky(float nv,float r){
   float x=1.-sqrt(nv),y=(1.-r)/.38;
   vec4 b=vec4(-0.0946012,-0.1634159,0.0827721,-0.1750404);
   b=vec4(0.1704406,0.1740091,-0.1313297,0.1584175)+x*b;
   b=vec4(-0.0194551,0.0011874,0.0975525,0.0296428)+x*b;
   b=vec4(0.019876,-0.0001673,-0.0412493,0.0098297)+x*b;
   b=vec4(0.010381,0.0122073,0.0102108,-0.0052899)+x*b;
   return b.x+y*(b.y+y*(b.z+y*b.w));
  }
  float woodSun(vec3 n,vec3 eye,float nv,float nl,float r){
   vec3 h=normalize(eye+sun);
   float nh=sat(dot(n,h)),u=1.-sat(dot(eye,h));
   float F=.034+.966*u*u*u*u*u;
   float a2=r*r*r*r;
   float w=1.-(1.-a2)*nh*nh;
   float D=a2/(w*w);
   float V=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
   return D*V*F;
  }

  void barkAt(vec2 point,vec3 normal,float weight,inout vec3 al,inout vec3 nr,inout float r){
   vec3 encoded=texture2D(nmap,point/woodSize).xyz;
   al+=weight*texture2D(map,point/woodSize).rgb;
   nr+=weight*mappedRelief(normal,P,point,(encoded.xy-.5)*vec2(1.436,-1.436));
   r+=weight*encoded.z;
  }
 #endif
 void main(){
 #ifdef LEAF
  vec4 s=texture2D(map,Q,-.4);
  float cov=s.a;
  #if defined(BLADE_3D) && !defined(DEPTH)
   vec3 rib=texture2D(nmap,Q,-.12).rgb;
   vec3 leafN=mappedRelief(normalize(N),P,Q,(rib.xy-.5)*vec2(1.29,-1.29));
  #endif
  #if defined(UNDERSTORY) || defined(BROADLEAF)
    vec3 outline=cross(dFdx(P),dFdy(P));
    outline*=inversesqrt(max(1.e-21,dot(outline,outline)));
  #endif
  if(cov<threshold)discard;
 #endif
 #ifndef LEAF
  if(level.x<.5||level.y>=.5)discard;
 #endif
 #ifdef DEPTH
  gl_FragColor=vec4(1.);
 #else
  vec3 v=cameraPosition-P;
  float dist=length(v);v=normalize(v);
  vec3 n=normalize(N);
  float shadow;
  vec3 received=irradiance;
  vec3 direct,indirect;
  #ifdef LEAF
   #ifndef UNDERSTORY
    float u=(canopy.x-.78)*1.64;
    vec3 c=s.rgb*F*canopy.x*mix(vec3(1.11,.75,.79),vec3(.92,1.18,1.),u);
   #else
    vec3 c;
   #endif
   #if defined(UNDERSTORY) || defined(BROADLEAF)
    // The 135 mm offset for tall crowns skips much of a small plant's
    // sun-facing growth. Use the 5 mm foliage layer where available.
    shadow=vis(P+sun*.012,n*.145);
    if(detailStep.x>0. && leafStep>0.){
     #ifdef BROADLEAF
      vec3 high=outline*sign(dot(outline,sun));
      vec3 b=(mat2Sun*vec4(P+sun*.0019+high*.00075,1.)).xyz*.5+.5;
     #else
      vec3 b=(mat2Sun*vec4(P+sun*.0062+n*.0019,1.)).xyz*.5+.5;
     #endif
     vec3 d=P-walkingEye;
     float q=1.-smoothstep(5.16,6.91,length(d-dot(sun,d)*sun));
     q*=1.-smoothstep(16.,24.,length(d));
     if(q>0. && max(abs(b.x-.5),abs(b.y-.5))<.486){
      #ifdef BROADLEAF
       float nearShade=pcf(smL,b,leafStep,.0000025)*pcf(sm2,b,detailStep.x,.000004);
      #else
       float nearShade=pcf(smL,b,leafStep,.000009)*pcf(sm2,b,detailStep.x,.000011);
      #endif
      shadow=mix(shadow,nearShade,q);
     }
    }
   #else
    if(dist>155.)shadow=.74;else shadow=vis(P+sun*.135,n*.52);
   #endif
   #ifdef BLADE_3D
    n=leafN;
   #endif
   #if defined(UNDERSTORY) || defined(BROADLEAF)
    // Direct and transmitted lobes use opposite sides of the leaf.
    n*=dot(n,outline)<0.?-1.:1.;
    n=normalize(.66*n+.473*outline);
   #endif
   #ifdef UNDERSTORY
    vec3 dye=mix(vec3(1.042,.736,.854),vec3(1.014,1.114,1.038),sat((canopy.x-.506)*1.46));
    c=s.rgb*F*dye*mix(1.,clamp(canopy.x,.60,1.34),.51);
   #endif
   float nl=dot(n,sun);
   float b=pow(max(0.,dot(-v,sun)),4.);
   #if !defined(UNDERSTORY) && !defined(BROADLEAF)
    float through=(.27+.73*b)*mix(.50,1.,1.-sat(dot(n,v)));
    float tr=through*(.5+.73*abs(nl));
    #ifdef BLADE_3D
     tr*=mix(.48,1.43,rib.b);
    #endif
   #endif
   #ifdef BLADE_3D
    float oxidation=smoothstep(.36,.81,rib.b);
    c*=mix(vec3(.893,.819,.708),vec3(1.046,1.141,1.10),oxidation);
   #endif
   float ao=clamp((canopy.y-.37)*1.49,.25,1.);
   indirect=c*mix(vec3(.22,.26,.29),vec3(.48,.58,.72),ao)*(.7+n.y*.29);
   #ifdef UNDERSTORY
    // Visibility at the scale of a blade modulates the unresolved sky
    // component. Preserve a diffuse floor for secondary light.
    ao=clamp(canopy.y,0.,1.);
    if(viewMode!=3 && enableProbes>.5)indirect=c*irradiance*(.167+.893*ao*mix(.452,1.,ao));
   #else
    if(viewMode!=3 && enableProbes>.5)indirect=c*irradiance*(.78+.22*ao);
   #endif
   vec3 H=normalize(sun+v);
   float wax=.021+.039*pow(1.-sat(dot(v,H)),4.);
   #if defined(UNDERSTORY) || defined(BROADLEAF)
    #ifdef BROADLEAF
     // Match the thin-sheet split used by the Cycles reference.
     float trans=.122+.242*rib.b;
     float diffuse=(1.-trans)*max(nl,0.)+trans*max(-nl,0.);
     direct=c*vec3(2.66,2.20,1.49)*shadow*diffuse;
    #else
     float gate=.251+.394*b;
     #ifdef BLADE_3D
      gate*=mix(.636,1.38,rib.b);
     #endif
     direct=c*vec3(2.66,2.20,1.49)*shadow*(.011+.866*max(0.,nl)+gate*max(0.,-nl)*vec3(1.24,.94,.69));
    #endif
    direct+=vec3(1.,.875,.693)*wax*2.59*pow(max(dot(n,H),0.),32.)*shadow*sat(nl*3.5);
   #else
    direct=c*vec3(2.66,2.20,1.49)*shadow*(.14+.67*max(.0,nl)+tr*vec3(1.2,.87,.66));
    direct+=vec3(1.,.875,.693)*wax*pow(max(dot(n,H),0.),27.)*shadow;
   #endif
  #else
   float woodOcclusion=canopy.x;
   vec2 uv=vec2(Q.x,Q.y-1.)/woodSize;
   float collar=1.-smoothstep(.16,.28,abs(canopy.y-.47));
   // The seam closes after complete scanner widths. V is a separate
   // physical dimension. Retain its grain from the root to the first fork.
   vec2 pulse=vec2(cos(uv.x*6.283185),sin(uv.x*6.283185));
   vec2 f=vec2(noise(pulse*3.+uv.y*.74),noise(pulse*2.3-uv.y*1.33));
   uv+=vec2(.003,.004)*collar*(f-.5);
   vec2 alt=vec2(uv.x+.413+uv.y*.031,uv.y*.937+.261);
   float cuticle=collar*(.049+.23*smoothstep(.38,.72,noise(pulse*1.39+uv.y*1.78)));
   vec3 c=mix(texture2D(map,uv).rgb,texture2D(map,alt).rgb,cuticle)*F;
   vec3 normalR=mix(texture2D(nmap,uv).xyz,texture2D(nmap,alt).xyz,cuticle);
   vec2 normal=normalR.xy-.5;
   float moss=(1.-smoothstep(.0,1.47,canopy.z))*smoothstep(.34,.97,f.x*.68+f.y*.36-.25*n.z);
   c*=mix(vec3(.93+.18*f.x),vec3(.74,1.17,.51),moss);
   shadow=dist>165.?.73:vis(P,n);
   vec3 surface=n;
   n=mappedRelief(n,P,Q,normal*vec2(1.61,-1.61));
   #ifdef WILD_BARK
    // Negative second UV heights in the source encode the stem side of
    // the junction. On upload GLTF has inverted that coordinate.
    bool grown=canopy.y>2.;
    float sss=grown?1.-smoothstep(.009,.277,1.-Q.y):collar;
    if(sss>.0001){
     vec2 pt=grown?vec2(canopy.x,3.-canopy.y):vec2(Q.x,Q.y-1.);
     pt/=woodSize;
     float axis=-pt.y,angle=6.28318530718*pt.x;
     float phase=axis*1.422+.126*sin(3.*angle+axis*2.43)+.087*cos(2.*angle-axis*3.76);
     float j=2.*floor(.5*(phase+1.));
     float k=2.*floor(.5*phase)+1.;
     float between=smoothstep(.277,.762,abs(phase-j));
     vec2 ca=pt+vec2(j*.389314+.071*sin(1.82*j),-j*.18777-.043*cos(2.362*j));
     vec2 cb=pt+vec2(k*.389314+.071*sin(1.82*k),-k*.18777-.043*cos(2.362*k));
     vec2 du=dFdx(pt),dv=dFdy(pt);
     vec3 layer=mix(textureGrad(map,ca,du,dv).rgb,textureGrad(map,cb,du,dv).rgb,between);
     vec3 nr=mix(textureGrad(nmap,ca,du,dv).xyz,textureGrad(nmap,cb,du,dv).xyz,between);
     vec3 relief=mappedRelief(surface,P,pt,(nr.xy-.5)*vec2(1.48,-1.48));
     vec3 tint=mix(vec3(.93+.18*f.x),vec3(.74,1.17,.51),moss);
     c=mix(c,layer*F*tint,sss);
     n=normalize(mix(n,relief,sss));
     normalR.z=mix(normalR.z,nr.z,sss);
    }
    if(grown){
     woodOcclusion=.965-.153*sss*(1.-sss)*4.;
     c*=.944+.056*smoothstep(.027,.369,1.-Q.y);
    }
   #endif
   #ifdef LEADER
    // The west trunk has one developed chart. Its width closes at the
    // same turn as the geometry. Both axes are measured independently.
    if(abs(canopy.y-.47)<.017){
     vec2 pos=vec2(Q.x/1.30,(Q.y-1.+.36)/3.425);
     c=texture2D(oldTreeColor,pos).rgb*F*mix(vec3(.93+.18*f.x),vec3(.74,1.17,.51),moss);
     normalR=texture2D(oldTreeNormal,pos).xyz;
     n=mappedRelief(surface,P,pos,(normalR.xy-.5)*vec2(1.48,-1.48));
     #ifdef WEST_SOIL
      vec2 chart=bedCoord(P.xz);
      vec2 dx=dFdx(P.xz),dy=dFdy(P.xz);
      if(P.y<3.65 && max(abs(chart.x-.5),abs(chart.y-.5))<.44){
       vec3 earth=bedParams(chart).rgb;
       float h=P.y-(3.17+.307*earth.r);
       float gather=earth.b;
       // Sediment favours sheltered, up-facing ridges and cracks.
       // It is a partial replacement of bark reflectance. No dark
       // occlusion multiplier or painted shadow at the trunk's foot.
       float cracks=1.-smoothstep(.034,.174,dot(c,vec3(.24,.68,.08)));
       float score=.061+.32*gather+.23*cracks+.34*max(surface.y,0.);
       float edge=.004+.045*score;
       float amount=(1.-smoothstep(.0,edge,h))*.82;
       amount+=.41*score*(1.-smoothstep(.009,.066+.107*gather,h));
       amount=clamp(amount*(.81+.21*normalR.x+.12*normalR.y),0.,.958);
       vec3 dirt=bedColor(P.xz,dx,dy);
       c=mix(c,dirt,amount);
       vec3 grit=bedRelief(chart).rgb;
       // A shallow apron of settled fines has the soil's relief as well
       // as its colour. Use the gradient of the same ENU receiver.
       // Protect upright grain and avoid flattening steep sidewalls.
       vec2 horizontal=vec2(2./288.,0.);
       vec2 vertical=vec2(0.,2./200.);
       float de=bedParams(chart+horizontal).r-bedParams(chart-horizontal).r;
       float dn=bedParams(chart+vertical).r-bedParams(chart-vertical).r;
       vec2 gradient=vec2(-de,dn)*vec2(288.,200.)*(.307/(4.*2.72));
       float size=max(length(dx),length(dy));
       float smoothGrain=1.-smoothstep(.0041,.016,size);
       vec2 tilt=gradient+1.65*(grit.xy-.5)*smoothGrain;
       vec3 ground=normalize(vec3(tilt.x,1.,tilt.y));
       float settle=amount*smoothstep(.26,.962,surface.y);
       n=normalize(mix(n,ground,settle));
       normalR.b=mix(normalR.b,mix(.762,grit.b,smoothGrain),amount);
      }
     #endif
    }
    // The smooth fork has four divergent UV directions. Project onto
    // each of the local physical axes to avoid pinching at the saddle.
    if(abs(canopy.y-.67)<.017 || (abs(canopy.y-.47)<.017 && localBark.y>2.204)){
     vec3 weights=pow(abs(normalize(localNorm)),vec3(4.));
     weights/=dot(weights,vec3(1.));
     vec3 color=vec3(0.),grad=vec3(0.);
     float rough=0.;
     vec3 st=localBark+vec3(.374,.917,.085);
     barkAt(vec2(st.z,-st.y),surface,weights.x,color,grad,rough);
     barkAt(vec2(st.x,st.z),surface,weights.y,color,grad,rough);
     barkAt(vec2(st.x,-st.y),surface,weights.z,color,grad,rough);
     float shoulder=smoothstep(2.204,2.618,localBark.y);
     c=mix(c,color*F,shoulder);
     n=normalize(mix(n,grad,shoulder));
     normalR.b=mix(normalR.b,rough,shoulder);
    }
   #endif
   #ifdef ROOT_EARTH
    // Conform the deposit on the bark to the height at this fragment,
    // in a different coordinate system from the growth UV. Never make
    // the lowest point of the model a proxy for the grade.
    float region=yardWeight(P.xz)*exterior(P.xz)*(1.-smoothstep(13.,24.,dist));
    vec2 dy=dFdy(P.xz),dx=dFdx(P.xz);
    if(region>.001&&canopy.z<1.49){
     float rise=P.y-gradeAt(P.xz);
     if(rise<.181){
      vec4 b=growthAt(loamLayers,P.xz);
      vec2 peat=peatUV(P.xz),grit=gritUV(P.xz);
      vec2 tx=peatTurn*dx/2.11,ty=peatTurn*dy/2.11;
      vec2 gx=gritTurn*dx/1.30,gy=gritTurn*dy/1.30;
      vec2 height=vec2(textureGrad(loamLayers,vec3(peat,9.),tx,ty).r,
                       textureGrad(loamLayers,vec3(grit,9.),gx,gy).g);
      float chips=noise(P.xz*19.);
      float macro=fbm(P.xz*.17)+.052*(noise(P.xz*8.)-.5);
      vec2 distribution=mixCut(P.xz,b,exposedBand(b,.9,0.),0.,macro,height,chips);
      vec3 humus=textureGrad(loamLayers,vec3(peat,5.),tx,ty).rgb;
      vec3 sand=textureGrad(loamLayers,vec3(grit,6.),gx,gy).rgb;
      vec3 earth=earthMix(b,distribution,humus,sand);
      float facing=smoothstep(.043,.923,surface.y);
      float crevice=1.-smoothstep(.034,.166,dot(c,vec3(.24,.68,.08)));
      float grain=clamp(.357*crevice+.263*chips+.17*b.a+.381*facing,0.,1.);
      float margin=.009+.041*grain+.034*facing;
      float apron=1.-smoothstep(.001,margin,rise);
      float tuft=1.-smoothstep(.004,.047+grain*.121,rise);
      float settle=region*clamp(.842*apron+.425*tuft*grain,0.,.966);
      c=mix(c,earth,settle);
      vec3 a=textureGrad(loamLayers,vec3(peat,7.),tx,ty).rgb;
      vec3 m=textureGrad(loamLayers,vec3(grit,8.),gx,gy).rgb;
      vec2 d=mix(transpose(peatTurn)*(a.xy-.5),transpose(gritTurn)*(m.xy-.5),distribution.x);
      vec3 crumbled=normalize(vec3(d.x,.781,d.y));
      n=normalize(mix(n,crumbled,settle*facing));
      normalR.b=mix(normalR.b,mix(a.b,m.b,distribution.x)-.035,settle);
     }
    }
   #endif
   #ifdef LEADER
    float perceptual=clamp(normalR.b,.62,1.);
    float nv=clamp(dot(n,v),.025,1.),nl=sat(dot(n,sun));
    float lobe=woodSky(nv,perceptual);
    vec3 ambient=mix(vec3(.20,.20,.19),vec3(.33,.4,.56),.58+.42*n.y)*woodOcclusion;
    if(viewMode!=3 && enableProbes>.5)ambient=irradiance*(.77+.23*woodOcclusion);
    #ifdef STEM_LIGHT
     // Continuous trunk chart on the original vertices. Both levels
     // share the coordinates, with probes taking over on the saddle.
     if(viewMode!=3&&enableProbes>.5&&abs(canopy.y-.47)<.017){
      vec2 sampleAt=vec2(552.+390.*(1.-Q.y),1694.+258.*Q.x);
      vec3 q=textureLod(rootMap,sampleAt/vec2(2048.,2688.),0.).rgb;
      vec3 measured=(exp(q*4.17438727)-1.)*.125;
      float coverage=1.-smoothstep(2.066,2.502,localBark.y);
      coverage*=1.-smoothstep(19.,38.,dist);
      // Occupancy is in Cycles already, so replace the old estimate.
      ambient=mix(ambient,measured,coverage);
      received=ambient;
     }
    #endif
    // Reuse the wide irradiance lobe for the broad reflected sky.
    // This retains probe occlusion but cannot resolve thin highlights.
    indirect=(c*(1.-lobe)+vec3(lobe))*ambient;
    direct=(c*(1.-lobe)+vec3(woodSun(n,v,nv,nl,perceptual)))*vec3(2.95,2.28,1.53)*shadow*nl;
   #else
   indirect=c*mix(vec3(.20,.20,.19),vec3(.33,.4,.56),.58+.42*n.y)*woodOcclusion;
   if(viewMode!=3 && enableProbes>.5)indirect=c*irradiance*(.77+.23*woodOcclusion);
   #ifdef SKIN_CHART
    // Sample on the actual inclined bole. The ground below this point is
    // hidden inside the trunk. It cannot stand in for exterior irradiance.
    if(viewMode!=3&&enableProbes>.5&&abs(canopy.y-.47)<.017&&sheet.z>.0&&canopy.z<.982){
     vec3 value=textureLod(woodyLight,sheet.xy,0.).rgb;
     vec3 outside=(exp(value*4.17438727)-1.)*.125;
     float strength=1.-smoothstep(.618,.982,canopy.z);
     strength*=sheet.z*(1.-smoothstep(14.,23.,dist))*yardWeight(P.xz);
     received=mix(irradiance*(.77+.23*woodOcclusion),outside,strength);
     indirect=c*received;
    }
   #endif
   float wax=.006+.037*(1.-normalR.b);
   direct=(c+vec3(wax*pow(sat(dot(n,normalize(sun+v))),14.)))*vec3(2.95,2.28,1.53)*shadow*sat(dot(n,sun));
   #endif
  #endif
  /*:dec.woody*/
  /*:end*/
  vec3 col=direct+indirect;
  if(viewMode==1)col=indirect;
  if(viewMode==2)col=direct;
  if(viewMode==4)col=received;
  if(viewMode==5)col=vec3(shadow);
  if(viewMode==0||viewMode==3)col=aerial(col,-v,dist);
  ${output}
  #ifdef LEAF
   gl_FragColor.a=smoothstep(threshold-.08,threshold+.24,cov);
  #elif defined(RASTER_TWIG)
   // Positive coverage tag for the resolved floating point colour pass.
   if(canopy.y<.04)gl_FragColor.a=5.;
  #endif
 #endif
 }`
const colors={willow:0x96a53c,shrub:0x507136,amber:0xeb8927,russet:0xb0542a,green:0x6f842c,gold:0xffc134,red:0xc5351e,lime:0xb2b83f,pine:0x567335,bare:0x68442a}
function canopyMat(env,leaf,band,depth=false,kind=0,needles=false,autumn=false,wild=false){
 const woodKey=kind===6||kind===2?'ash':kind===7||kind===1||kind===11?'oak':'bark'
 let set=env.mapsFor(woodKey)
 if(wild&&!leaf&&!depth&&woodKey!=='ash'&&!new URLSearchParams(location.search).has('stockbark')){
  const pore=env.trunkColor??={}
  pore[woodKey]??=image('assets/trees/'+woodKey+'pores.jpg',true)
  set={...set,color:pore[woodKey]}
 }
 if(leaf&&!env.sprays)env.sprays=[0,1,2,3].map(i=>image('assets/trees/spray'+i+'.webp',true,false,4))
 if(leaf&&band===4&&!depth&&!env.nerves)env.nerves=image('assets/trees/nerves.jpg',false,false,4)
 if(wild&&!leaf&&!depth&&kind===11&&!env.oldTree){
  env.oldTree={oldTreeColor:{value:image('assets/trees/oldtree-a.jpg',true)},
   oldTreeNormal:{value:image('assets/trees/oldtree-n.jpg')}}
 }
 const earth=wild&&!leaf&&!depth&&kind!==11&&env.rootMap&&env.loam&&env.lawnStudy?.ROOT_EARTH
 const sleeveGI=earth&&env.bindings?.stems?.charts&&!new URLSearchParams(location.search).has('stemprobe')
 const soil=wild&&!leaf&&!depth&&kind===11&&env.rootMap&&env.loam&&env.bindings.roots?.west?.seed===862233
 const sleeve=soil&&env.bindings.roots.west.irradiance&&!new URLSearchParams(location.search).has('stemprobe')
 const mat=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:litVertex,fragmentShader:litFragment,
  uniforms:{...env.U,...(!leaf&&!depth&&kind===11?env.oldTree:{}),...((soil||earth)?{rootMap:env.rootMap,loamLayers:env.loam}:{}),...(sleeveGI?{woodyLight:{value:env.lightmap('stems')}}:{}),woodSize:{value:new T.Vector2(env.params[woodKey].size,env.params[woodKey].height)},map:{value:leaf?env.sprays[band===4?3:Math.min(band,2)]:set.color},nmap:{value:leaf&&band===4&&!depth?env.nerves:set.normal},threshold:{value:[.37,.36,.39,.35,.31][band]}},
  defines:{...(sleeveGI?{SKIN_CHART:1}:{}),...(earth?env.lawnStudy:{}),...(sleeve?{STEM_LIGHT:1}:{}),...(soil?{WEST_SOIL:1}:{}),...(wild?{WILD_BARK:1}:{}),...(autumn?{PHENOLOGY:1}:{}),...(needles?{NEAR_FIR:1}:{}),...(wild&&!leaf&&!depth&&kind===11&&(band===4||band===0)?{LEADER:1}:{}),...(leaf?{LEAF:1}:{}),...(depth?{DEPTH:1}:{}),...(band===4?{BLADE_3D:1}:{})},alphaToCoverage:leaf&&!depth,colorWrite:!depth})
 return mat
}
function attachOffsets(geometry,band,anchors){
 const p=geometry.attributes.position,n=band===4?6:band===0?9:4
 if(p.count%n!==0)throw Error('枝梢分组不匹配 '+band)
 const out=new Int16Array(p.count*3),a=p.array
 for(let i=0;i<p.count;i+=n){
  // The coarse stem is not at the centre of the lower edge. Trimming
  // the atlas changes its barycentric coordinates independently per tile.
  let base=0,x=0,y=0,split=0
  if(anchors&&band===0){
   const uv=geometry.attributes.uv,j=i+4
   const tile=Math.floor(uv.getX(j)*4)+4*Math.floor(uv.getY(j)*4)
   const a=anchors[tile]
   base=i+Math.floor(2*a[0])
   x=2*a[0]-(base-i);y=2*a[1];split=Math.min(x,y)
  }
  for(let k=0;k<3;k++){
   let v=0
   if(anchors&&band===0){
    const o=base*3+k
    v=a[o]*(1-x-y+split)+a[o+3]*(x-split)+a[o+9]*(y-split)+a[o+12]*split
   }else if(band===4||band===0)v=a[(i+1)*3+k]
   else for(let j=i;j<i+n;j++)v+=a[j*3+k]*.25
   for(let j=i;j<i+n;j++){
    const diff=a[3*j+k]-v
    out[j*3+k]=Math.max(-32767,Math.min(32767,Math.round(diff*4095.875)))
   }
  }
 }
 geometry.setAttribute('budOffset',new T.BufferAttribute(out,3,true))
}
// Materials are fully assembled here, including the needle, leaf and
// close trunk flags. Only identical colour programs and uniforms can
// share one binding. Per-instance attributes and depth draws stay private.
export function shareCanopy(forest,env,includeView=false){
 const bank=new Map()
 let count=0,shared=0
 const U=env.U
 const keyOf=mat=>{
  const extras=[]
  for(const name in mat.uniforms){
   const u=mat.uniforms[name]
   if(u===U[name])continue
   // The two live radius uniforms depend on viewport and quality.
   if(name==='radiusPx'){
    if(!radii.has(u))radii.set(u,radii.size)
    extras.push([name,radii.get(u)])
    continue
   }
   const v=u.value
   if(v?.isTexture)extras.push([name,v.uuid])
   else if(v?.isVector2)extras.push([name,v.toArray()])
   else if(Number.isFinite(v))extras.push([name,v])
   else return null
  }
  return JSON.stringify([mat.defines,extras,mat.alphaToCoverage,mat.depthTest,mat.depthWrite,mat.transparent,mat.side])
 }
 const radii=new Map()
 for(const slot of forest.lists)for(const g of slot.items)for(const mesh of [g.wood,g.leaf]){
  const m=mesh.material,k=keyOf(m)
  if(k===null)continue
  const other=bank.get(k)
  if(!other)bank.set(k,m)
  else if((includeView||slot.group!==forest.primary)&&m.vertexShader===other.vertexShader&&m.fragmentShader===other.fragmentShader){
   shared++;mesh.material=other
  }
  count++
 }
 return {count,materials:bank.size,shared}
}
export class Grove{
 constructor(world,assets,grove=null){
  this.world=world
  this.groups=[];this.coarse=[]
  this.sunTrees=new URLSearchParams(location.search).has('fullcasters')?null:new SunTrees(this)
  this.primary=new T.Group()
  this.secondary=new T.Group()
  this.secondary.visible=false
  world.scene.add(this.primary,this.secondary)
  world.env.U.visitor={value:new T.Vector3()}
  this.trees=world.cfg.trees.map(([x,y,h,r,c,s,manual],i)=>{
   // Negative survey tags select a recorded branching habit in both renderers.
   let kind=manual<0?-manual:c==='willow'?10:c==='shrub'?9:i===0?6:i===1?7:c==='pine'?4:(h>15&&s%7<3?6+s%3:(c==='red'?(s%2?0:3):[0,1,2,3,5][s%5]))
   const stem=world.cfg.treeForms?.[s]
   if(stem)kind=stem.form
   // A seed is not a campus-wide identifier. Both the survey index and
   // the tree at that coordinate must agree before using a local form.
   const site=grove?.sites?.get(i)
   if(site&&(site.s!==s||site.kind!==kind||site.origin[0]!==x||site.origin[1]!==y))throw Error('树位已改变 '+i)
   const place=new T.Object3D()
   const external=world.cfg.fringe?.[s]
   place.position.set(x,site?.origin[2]??((external??world.get(x,y))-(kind===9?.014:.043)),-y)
   place.rotation.y=(s*.247)%6.28318+(stem?.spin||0)
   let a=r/(kind===4?6.7:7.95)
   place.scale.set(a*(.85+.27*((s%827)/827)),h/18.05,a)
   place.updateMatrix()
   const local=!!site||!!grove?.contains(x,y)
   const habit=kind===9&&local?(site?.habit??grove.brush.plants[s]??-1):-1
   if(kind===9&&local&&habit===-1)throw Error('样区灌木缺少枝形 '+s)
   const shade=habit>=0?[0x679947,0x586925,0x6e712e,0x4e6e36,0x817d39,0x7d813a,0x53642a][habit]:colors[c]
   const color=new T.Color(shade).multiplyScalar(.79+.44*(s%77)/77)
   if(kind===9&&habit<0)color.lerp(new T.Color(0x715226),.45*(s%9)/9)
   const wood=new T.Color().setScalar(.72+.45*((s%161)/161))
   const t=Math.max(.27,Math.min(.92,r*.101))
   const deriv=(a,b)=>T.MathUtils.clamp((a-b)/Math.max(.001,2*t),-.83,.83)
   const slope=(external!==undefined||habit>=0)?[0,0]:[deriv(world.get(x+t,y),world.get(x-t,y)),deriv(world.get(x,y-t),world.get(x,y+t))]
   const chart=world.env.bindings?.stems?.charts?.[s]||null
   return {x,y,h,r,c,s,i,kind,habit,slope,chart,lift:stem?.lift??grove?.lift[s]??0,fall:grove?.stages?(site?site.fall:grove.stages.trees[s]):null,wall:site?site.wall:stem?.wall??grove?.walls[s],local,matrix:place.matrix,color,wood,manual,edges:new Float32Array(6)}
  })
  // Independent arrays for local cube views, glazing and pond reflections.
  // Reactivating one must never affect a draw already queued for another.
  this.lists=[{group:this.primary,items:this.groups},...Array.from({length:4},(_,i)=>({
    group:new T.Group(),items:i?[]:this.coarse,camera:null,epoch:-1
  }))]
  this.lists.slice(1).forEach(o=>this.secondary.add(o.group))
  world.env.forest=this
  this.epoch=0
  this.canTrim=!new URLSearchParams(location.search).has('fullbands')
  this.noCull=new URLSearchParams(location.search).has('allgrove')
  // Keep the multi-shoot crown between opposite banks and at the
  // edge of Chapels Field. Only the local study uses this range.
  this.extent=new URLSearchParams(location.search).has('shortcrown')?45:96
  this.geom=assets
  const needles=!!grove&&!new URLSearchParams(location.search).has('oldsprays')
  const query=new URLSearchParams(location.search)
  // The camera pass covers the subpixel width of a tiny tube. Across
  // either density transition it falls back to the ordinary section.
  const radius=Number(query.get('twigSize')??.220)
  const span=Number.isFinite(radius)?T.MathUtils.clamp(radius,0,.4):.220
  const radiusPx={get value(){
   return world.high?2*span/Math.max(832,world.env.renderer.domElement.height):0
  }}
  // Subpixel reconstruction of the physical fine wood in the high
  // colour pass. Leave the shadow depth and all socket locations intact.
  const fineRadius={get value(){
   return world.high ? 2*.08/Math.max(832,world.env.renderer.domElement.height) : 0
  }}
  const jointMap=grove&&!query.has('earlyshoot')?image('assets/trees/sprayAxil.webp',true,false,4):null
  // All LODs, shadows, glass, pond and cube passes use the same active
  // subset. Keep tree.i aligned with the source data, including December.
  const standing=this.trees.filter(t=>!world.omittedTrees.has(t.i))
  const groupOf=(o,band,reduced=false,local=false,unique=null,gain=0,habit=-1)=>{
   const kind=habit>=0?9:Number(o.name.slice(4).split('_')[0])
   if(kind===9&&band===3)return
   const split=(kind===9&&!!grove?.thickets)||grove?.has(kind,band)
   if(!unique&&split&&!local){
    if(kind===9&&grove.thickets){
     for(const [id,node] of grove.thickets[band])groupOf(node,band,reduced,true,null,0,id)
    }else groupOf(o,band,reduced,true)
   }
   let match=unique?[unique]:standing.filter(t=>t.kind===kind&&(!split||t.local===local)&&(habit<0||habit===t.habit))
   if(!unique&&grove){
    if(local&&!gain){
     for(const u of new Set(match.map(t=>t.lift)))if(u)groupOf(o,band,reduced,local,null,u)
    }
    match=match.filter(t=>t.lift===gain)
    for(const t of match)if(t.wall)groupOf(o,band,reduced,local,t,gain,habit)
    match=match.filter(t=>!t.wall)
   }
   if(!match.length)return
   const parts={}
   o.traverse(obj=>{
    if(!obj.isMesh)return
    const leaf=obj.material.name==='leaves'
    const base=local&&habit<0?grove.select(kind,band,leaf,obj.geometry):obj.geometry
    const crown=gain?grove.grow(band,leaf,base,gain):base
    const proto=unique?grove.trim(unique,band,leaf,crown):crown
    if(leaf&&!reduced)attachOffsets(proto,band,local&&grove?.layout.anchors)
    const geom=reduced?share(proto):proto
    const autumn=!!geom.attributes.ageBand
    const im=new T.InstancedMesh(geom,canopyMat(world.env,leaf,band,false,kind,needles&&leaf&&local&&kind===4&&band===4&&!reduced,autumn,local&&!leaf&&(band===4||band===0)),match.length)
    if(habit>=0&&leaf&&grove.brush.transfer)im.material.defines.UNDERSTORY=1
    if(local&&leaf&&band===4&&kind!==4&&kind!==9)im.material.defines.BROADLEAF=1
    if(local&&band===0&&leaf)im.material.defines.AXIL=1
    if(!leaf&&local&&!reduced&&kind!==9&&(band===0||band===4&&kind!==4)){
     if(!query.has('twigRaw'))im.material.defines.RASTER_TWIG=1
     im.material.defines.TWIG_FOOTPRINT=1
     im.material.uniforms.radiusPx=band===4?fineRadius:radiusPx
    }
    im.name='tree.'+kind+'.'+band+'.'+(leaf?'leaf':'wood')
    im.userData.court=local
    im.count=0;im.frustumCulled=false
    if(im.material.defines.SKIN_CHART)geom.setAttribute('stemUV',new T.InstancedBufferAttribute(new Float32Array(match.length*4),4).setUsage(T.DynamicDrawUsage))
    im.userData.shadowMaterial=canopyMat(world.env,leaf,band,true,kind,false,autumn)
    if(local&&band===0&&leaf)im.userData.shadowMaterial.defines.AXIL=1
    if(local&&band===0&&leaf&&jointMap){
     im.material.uniforms.map.value=jointMap
     im.userData.shadowMaterial.uniforms.map.value=jointMap
    }
    if(autumn)geom.setAttribute('season',new T.InstancedBufferAttribute(new Float32Array(match.length*4),4).setUsage(T.DynamicDrawUsage))
    im.instanceMatrix.setUsage(T.DynamicDrawUsage)
    im.geometry.setAttribute('stepsLOD',new T.InstancedBufferAttribute(new Float32Array(match.length*2),2).setUsage(T.DynamicDrawUsage))
    if(!leaf)geom.setAttribute('bedSlope',new T.InstancedBufferAttribute(new Float32Array(match.length*2),2).setUsage(T.DynamicDrawUsage))
    im.setColorAt(0,new T.Color())
    parts[leaf?'leaf':'wood']=im
    if(reduced){im.userData.noShadow=true;this.lists[reduced].group.add(im)}
    else this.primary.add(im)
   })
   const form=habit>=0?grove.brush.forms[habit]:null
   if(!reduced&&band===0&&local)grove.fit(kind,parts.wood.geometry,parts.leaf.geometry,form??undefined)
   if(!reduced&&band===4&&form&&unique)grove.fitTips(parts.wood.geometry,parts.leaf.geometry,form)
   const target=this.lists[reduced||0].items
   target.push({match,kind,band,local,habit,form,pass:band===4?0:band+1,...parts})
  }
  for(let i=0;i<5;i++)assets[i].children.forEach(o=>groupOf(o,i))
  for(let j=1;j<5;j++)for(let i=(j===2||j===4?0:1);i<=3;i++)assets[i].children.forEach(o=>groupOf(o,i,j))
  if(!query.has('individualtrees')&&!query.has('cutwood'))
   this.canopyStats=shareCanopy(this,world.env,query.has('sharetrees'))
  for(const l of this.lists)for(const g of l.items){
   primeExtent(g.wood.geometry);primeExtent(g.leaf.geometry)
  }
  const bounds=[]
  for(const g of this.groups){
   const box=bounds[g.kind]??=new T.Box3()
   for(const obj of [g.wood,g.leaf]){
    const geom=obj.geometry
    if(!geom.boundingBox)geom.computeBoundingBox()
    box.union(geom.boundingBox)
   }
  }
  // Actual union of the five levels. Include sway, bent bases and the wind.
  for(let t of this.trees){
   const b=bounds[t.kind].clone().applyMatrix4(t.matrix)
   const c=b.getCenter(new T.Vector3()),v=b.getSize(new T.Vector3()).multiplyScalar(.5)
   t.cx=c.x;t.cy=c.y;t.cz=c.z
   t.rx=v.x+.23;t.ry=v.y+.63;t.rz=v.z+.23
   t.radius=Math.hypot(t.rx,t.ry,t.rz)
  }
  this.boles=(query.has('cutwood')&&!query.has('fullwood'))?new BoleVisibility(this,Number(query.get('span')||2048),Number(query.get('skip')||5)):null
  if(needles)this.needleRange=makeSpruce(this)
  if(grove?.stems)this.petioleRange=makePetioles(this,grove.stems.shape)
  this.cells=new CanopyCells(this)
  this.payload=makeBatches(this)
  this.treeWindow=query.has('keeptrunks')?null:new TreeWindow(this)
  this.current=new T.Vector3(999,999,999)
  this.forward=new T.Vector3()
  this.frustum=new T.Frustum()
  this.window=new T.Matrix4()
  this.transform=new T.Matrix4()
  this.sight=new T.Vector3()
  world.scene.onBeforeRender=(r,scene,camera,target)=>{
   if(this.secondary.visible)this.selectReflection(camera,target)
   else if(camera.isPerspectiveCamera)world.cover?.grassView(camera)
   this.treeWindow?.open(camera,target)
   world.surfaceWindow?.open(camera,target)
  }
  world.scene.onAfterRender=()=>{world.surfaceWindow?.close();this.treeWindow?.close()}
 }
 // Include eye motion up to the next culling refresh, even for a thin
 // branch skimming the edge. World coordinates are Y up and Z south.
 inside(t,p,planes){
  const x=p.x-t.cx,y=p.y-t.cy,z=p.z-t.cz
  const extra=1.25+.131*(Math.sqrt(x*x+y*y+z*z)+t.radius)
  for(let i=0;i<6;i++){
   const a=planes[i],n=a.normal
   const r=t.rx*Math.abs(n.x)+t.ry*Math.abs(n.y)+t.rz*Math.abs(n.z)
   if(t.cx*n.x+t.cy*n.y+t.cz*n.z+a.constant+r+extra<0)return false
  }
  return true
 }
 separate(cam){
  this.transform.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  return this.frustum.setFromProjectionMatrix(this.transform).planes
 }
 selectReflection(cam,target){
  const w=this.world,g=w.glazing
  const glass=g&&target===g.mirror.getRenderTarget()
  const second=g&&target===g.secondMirror.getRenderTarget()
  const slot=glass?2:second?4:w.mirrors.some(l=>target===l.getRenderTarget())?3:1
  for(let i=1;i<5;i++)this.lists[i].group.visible=i===slot
  if(slot===1){
   const cube=this.lists[1]
   if(cube.epoch!==this.epoch){this.populate(1);cube.epoch=this.epoch}
   return
  }
  const list=this.lists[slot]
  const direction=this.sight.set(0,0,-1).transformDirection(cam.matrixWorld)
  const pos=cam.position
  const a=this.window.copy(cam.projectionMatrix).elements
  if(target.scissorTest){
   const s=target.scissor,h=s.w/target.height,w=s.z/target.width
   const x=2*s.x/target.width+w-1,y=2*s.y/target.height+h-1
   a[0]/=w;a[5]/=h;a[8]=(a[8]+x)/w;a[9]=(a[9]+y)/h
  }
  const wide=a[0],tall=a[5]
  if(Math.abs(list.cx-a[8])<.014&&Math.abs(list.cy-a[9])<.014&&list.epoch===this.epoch&&list.camera===cam&&list.forward.dot(direction)>.9938&&list.pos.distanceToSquared(pos)<.86&&
   Math.abs(wide-list.wide)<.0005&&Math.abs(tall-list.tall)<.0005)return
  list.cx=a[8];list.cy=a[9];list.wide=wide;list.tall=tall;list.epoch=this.epoch;list.camera=cam
  list.pos??=new T.Vector3();list.forward??=new T.Vector3()
  list.forward.copy(direction);list.pos.copy(pos)
  this.transform.multiplyMatrices(this.window,cam.matrixWorldInverse)
  const planes=this.frustum.setFromProjectionMatrix(this.transform).planes
  this.cells.reflect(slot,pos,planes)
  this.populate(slot)
 }
 // A caster can be behind the viewer. The fallback still submits the
 // entire range. Each solar pass can draw its own conservative prefix.
 showCasters(active,eye){
  if(active&&eye)this.sunTrees?.open(eye,this.world.env.sun,this.world.env.tiers)
  else this.sunTrees?.close()
  for(const g of this.groups)for(const a of [g.wood,g.leaf]){
   a.count=active?a.userData.allCount:a.userData.eyeCount
   a.visible=a.count>0
  }
 }
 update(camera,force=false,all=false){
  const here=camera.position,direction=camera.getWorldDirection(this.sight)
  this.world.env.U.visitor.value.copy(here)
  this.needleRange?.(here,direction,camera.projectionMatrix.elements,force,all)
  this.petioleRange?.(here,direction,camera.projectionMatrix.elements,force,all)
  const wide=camera.projectionMatrix.elements[0],tall=camera.projectionMatrix.elements[5]
  if(!force&&here.distanceToSquared(this.current)<.86&&direction.dot(this.forward)>.9938&&wide===this.wide&&this.tall===tall)return
  this.wide=wide;this.tall=tall
  ++this.epoch
  this.forward.copy(direction);this.current.copy(here)
  this.trimWood=this.canTrim&&!all&&here.x>=-96&&here.x<=85&&here.z>=-80&&here.z<=94
  camera.updateMatrixWorld()
  const planes=this.separate(camera),high=this.world.high
  this.cells.update(here,planes,high,all)
  this.populate(0)
 }
 populate(slot){fillBatches(this,slot)}
}

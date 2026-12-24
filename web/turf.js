// Outline in east/south coordinates, side in metres and array layer.
// Tile-centred lighting stays independent of the biological coordinates.
export const districts=[
 {source:'keep',at:[384,144,192,10],tiles:['t44','t45']},
 {source:'garden',at:[0,282,192,11],tiles:['t23','t24']},
 {source:'library',at:[192,68,192,12],tiles:['t34','t35']},
 {source:'usdan',at:[290,64,192,13],tiles:['t34','t35','t44','t45']}
]
export const survey=/*glsl*/`
 #ifdef GARDEN_MAP
  uniform vec4 yardPlan;
  uniform vec2 yardOrigin;
 #else
  const vec4 yardPlan=vec4(0.,6.,96.,2.);
  const vec2 yardOrigin=vec2(0.);
 #endif
 #ifdef YARD_STACK
  uniform vec4 yardExtra[YARD_STACK];
 #endif
 vec2 mapYardUV(vec2 p,vec4 plan){return .5+(p-plan.xy)*vec2(1.,-1.)/plan.z;}
 float fieldWeight(vec2 p,vec4 plan){
  vec2 d=vec2(plan.z*.5)-abs(p-plan.xy);
  return smoothstep(1.34,7.62,min(d.x,d.y));
 }
 float yardWeight(vec2 p){
  float w=fieldWeight(p,yardPlan);
  #ifdef YARD_STACK
   // One population. Match the composition of return-light charts.
   for(int i=0;i<YARD_STACK;i++){
    float v=fieldWeight(p,yardExtra[i]);
    w+=v*(1.-w);
   }
  #endif
  return w;
 }
 vec4 growthAt(highp sampler2DArray soilTexture,vec2 p){
  #ifdef YARD_STACK
   // The newest measurement covers the previous one, feathered only
   // along its edge. Fetch the lower layer only where it can contribute.
   float remaining=1.;
   vec4 weighted=vec4(0.);
   for(int offset=0;offset<YARD_STACK;offset++){
    vec4 plan=yardExtra[YARD_STACK-1-offset];
    float f=fieldWeight(p,plan);
    if(f>0.&&remaining>0.){
     vec4 sampleAt=textureLod(soilTexture,vec3(mapYardUV(p,plan),plan.w),0.);
     weighted+=remaining*f*sampleAt;
     remaining*=1.-f;
    }
   }
   if(remaining<=0.)return weighted;
   if(remaining<1.){
    float lower=remaining*fieldWeight(p,yardPlan);
    if(lower>0.)weighted+=lower*textureLod(soilTexture,vec3(mapYardUV(p,yardPlan),yardPlan.w),0.);
    float total=1.-remaining+lower;
    if(total>.00001)return weighted/total;
   }
   // Outside every new layer, multiplying and dividing by lower
   // loses a rounding bit near the old perimeter. Sample it directly.
   // Some colour terms also use the autumn sample under zero influence.
   // Preserve the first atlas' edge values there.
  #endif
  return textureLod(soilTexture,vec3(mapYardUV(p,yardPlan),yardPlan.w),0.);
 }
 vec2 tileUV(vec2 p){return (p-yardOrigin+vec2(96.,80.))/vec2(192.,160.);}
`
// Meadow colour and low-frequency senescence are shared by ground and grass.
// P is in metres, along east / south. Never sample a distant pixel of the
// rendered image. Every blade stays attached to a fixed point on the tile.
export const fieldPattern=/*glsl*/`
 #ifdef TURF_ECOLOGY
  ${survey}
   // Prepared from physical scans measuring 2.11 m and 1.30 m.
   // Rows run south. The slope layers are in that same convention.
   const mat2 peatTurn=mat2(.829148,.559029,-.559029,.829148);
   const mat2 gritTurn=mat2(-.276547,.961000,-.961000,-.276547);
   vec2 peatUV(vec2 p){return peatTurn*p/2.11+vec2(.332,.177);}
   vec2 gritUV(vec2 p){return gritTurn*p/1.30-vec2(.670,.167);}
   float exposedBand(vec4 b,float wet,float edge){
    return .543*b.z+.335*wet+.126*b.w+.127*edge;
   }
   vec2 mixCut(vec2 p,vec4 b,float band,float verge,float macro,vec2 bump,float grain){
    float detritus=.261*noise(p*3.1)+.342*noise(p*9.238)+.229*noise(p*32.14)+.168*grain-.5;
    // Protruding granules and the washed mineral shoulder interrupt
    // a bed of twigs or peat. Deeper infill at the bases of shrubs.
    float ridge=bump.y-.522;
    float damp=1.-b.y;
    float grit=.289+.228*b.y+.286*verge-.368*b.w-.136*damp+.226*detritus+.23*(.5-macro);
    float mineral=smoothstep(-.187,.691,grit+.98*ridge-1.39*(bump.x-.34));
    float upper=mix((bump.x-.35)*1.6,ridge,mineral);
     // Interleaved patches of grass / mineral on the scale of clippings
     // rather than a thresholded scatter of one-centimetre freckles.
     float intrusion=.48*noise(p*.677+73.)+.31*noise(.87*p.yx-39.)+.21*noise(p*3.47)-.5;
     band+=(.4*intrusion+.137*(macro-.5))*smoothstep(.018,.22,band)*(1.-smoothstep(.646,.932,band));
     float seam=smoothstep(.109,.782,band+.37*detritus+.32*upper);
    // Leave single specks of mineral in the thinning green. Keep
    // the maintained lawns outside this transitional zone intact.
    float breaking=smoothstep(.21,.69,noise(p*42.)+.174*upper-.056);
    float soil=smoothstep(.11,.908,seam+.861*(breaking-.5)*seam*(1.-seam)*3.75);
     // Keep the dirt granules. Partly reveal the fine fibres between
     // them, under the places that can still support rooted blades.
     soil=mix(seam,soil,.323);
    return vec2(mineral,soil);
   }
   vec3 earthMix(vec4 b,vec2 share,vec3 humus,vec3 stone){
    vec3 mud=stone*vec3(.695,.717,.798);
    vec3 dark=humus*vec3(.997,1.016,1.073);
    float wetness=.76*(1.-b.y)+.24*b.w;
    return mix(dark,mud,share.x)*(1.048-.162*wetness);
   }
   float exterior(vec2 p){
    // West seat and S83 have their own modelled basins and cut lines.
    return min(smoothstep(1.14,1.52,length(p-vec2(-18.49,3.49))),
               smoothstep(1.07,1.65,length(p-vec2(-17.586,17.58))));
   }
   // The two calibrated lawn scans cover 2.51 m and 2.00 m squares.
   // Rotate the other projection in the plane. Do not distort away
   // the blade imprint to hide the repetition of the broad meadows.
   const mat2 turfShift=mat2(.58168309,.8134155,-.8134155,.58168309);
   const mat2 fieldShift=mat2(.9317821,-.3630186,.3630186,.9317821);
   vec2 lawn1(vec2 p){return p/2.51+vec2(.173,.064);}
   vec2 lawn2(vec2 p){return turfShift*p/2.51+vec2(.913,.318);}
   vec2 field1(vec2 p){return fieldShift*p*.5+vec2(.243,.709);}
   // A quarter-metre to two-metre pattern. Average scan overlap is
   // limited to an ecotone. Leafier grasses run down the cooler cuts.
   vec2 mosaic(vec2 p,vec4 biome,float macro,float dry){
    float n=.36*noise(p*1.63)+.52*noise(p*.887+vec2(64.,32.))+.12*noise(p*4.1);
    float group=.52*noise(p*.611-vec2(9.,7.))+.31*noise(p*2.31)+.17*noise(p*6.19);
    float phase=.24*(macro-.51)+.223*(dry-.5)+.23*biome.w+.15*biome.z-.096*biome.y;
    return vec2(smoothstep(.279,.688,n),.814*smoothstep(.267,.764,group+phase));
   }
   vec3 swardColor(vec2 p,vec4 biome,vec3 lawnA,vec3 lawnB,vec3 leafy,float macro,float dry){
    vec2 r=mosaic(p,biome,macro,dry);
    // Bring two albedo calibrations closer at their shared borders.
    float ref=.16+.53*dry;
    vec3 lawn=mix(lawnA,lawnB,r.x);
    vec3 color=mix(lawn,leafy,r.y)*mix(vec3(.68,.69,.63),vec3(1.27,1.31,1.2),macro);
    return color*(1.+(ref-r.y)*vec3(.47,.29,.13));
   }
  vec3 condition(vec3 lawn,vec4 biome,float weather,float small){
   float shelter=biome.x,drought=biome.y,exposed=biome.z,scatter=biome.w;
   // Relative grass pigment, independent of the penumbra and wind.
   float amber=smoothstep(.291,.736,drought+.175*(weather-.658)+.137*(small-.5));
   vec3 late=mix(vec3(.706,.904,.809),vec3(1.315,1.048,.786),amber);
   vec3 shade=mix(vec3(1.),vec3(.863,.996,1.035),shelter);
   float moisture=mix(.913,1.067,smoothstep(.21,.643,drought));
   vec3 base=lawn*late*shade*moisture;
    // Thatch among the surviving blades under the crown. Late fallen
    // leaves block regeneration. Bleach the lower fibres to straw and
    // russet, with the least change in the mown centre of the court.
    float under=smoothstep(.115,.683,.71*exposed+.62*scatter+.111*shelter);
    float loss=under*(.71+.174*small+.133*weather);
    float chlorophyll=dot(base,vec3(.257,.683,.06));
    base=mix(base,chlorophyll*vec3(1.002,.704,.437),loss*.723);
    base*=1.-.169*loss;
   return base*mix(1.,.839,exposed);
  }
 #endif
 vec2 lawnUV(vec2 p){
  return p/3.1+vec2(.052*noise(p*.46),.046*noise(-p*.39));
 }
 vec2 grainUV(vec2 p){return mat2(.55,.84,-.84,.55)*p/6.8;}
 vec2 fieldUV(vec2 p,vec2 jitter){return p/2.65+jitter*.34;}
 float drying(vec2 p,float macro){
  return smoothstep(.18,.88,.31*noise(p*1.44)+.56*noise(p*.29)+.31*macro);
 }
 vec3 groundGrass(vec3 nearLawn,vec3 distantLawn,vec3 fine,float macro,float dry){
  vec3 hue=mix(nearLawn,distantLawn,.32);
  hue=mix(hue,fine,.16+.53*dry);
  return hue*mix(vec3(.68,.69,.63),vec3(1.27,1.31,1.2),macro);
 }
`
export const overGrass=/*glsl*/`
  vec3 overGrass(vec2 p,float height,vec3 probeValue){
   // Match the 1/128 gutter and north-up lighting UV of t25.
   #ifdef GARDEN_MAP
    vec2 primary=tileUV(p);
   #else
    vec2 primary=(p+vec2(96.,80.))/vec2(192.,160.);
   #endif
   vec2 chart=primary*.984375+.0078125;
   vec3 v=textureLod(turfLight,chart,0.).rgb;
   vec3 bounce=(exp(v*4.17438727)-1.)*.125;
   #ifdef ROOT_LIGHT
    vec4 toe=rootLight(p);
    bounce=mix(bounce,toe.rgb,toe.a);
   #endif
   return mix(bounce,probeValue,.056+.321*height);
  }
`
export const blades=/*glsl*/`
 #ifdef SWARD
  #ifdef TURF_ECOLOGY
   uniform highp sampler2DArray loamLayers;
  #endif
  varying vec2 leafFoot;
  varying vec3 bedNormal;
  uniform sampler2D albedo,fieldTex,turfLight;
   uniform sampler2D turfGrade,verge,fines,organicSoil;
  ${fieldPattern}
  vec3 hueAt(vec2 p,vec3 id){
   vec2 jitter=(vec2(noise(p*4.47),noise(p.yx*3.31))-.5)*.174;
   float macro=fbm(p*.17)+.052*(noise(p*8.)-.5);
   float dry=drying(p,macro);
   // 12-18 mm footprints average across the immediate root zone.
   vec3 local=groundGrass(textureLod(albedo,lawnUV(p),3.25).rgb,
     textureLod(albedo,grainUV(p),2.15).rgb,
     textureLod(fieldTex,fieldUV(p,jitter),2.48).rgb,macro,dry);
   float t=id.y;
   #ifdef TURF_ECOLOGY
    float influence=yardWeight(p);
    vec4 biome=growthAt(loamLayers,p);
      vec3 correct=swardColor(p,biome,textureLod(albedo,lawn1(p),3.61).rgb,
      textureLod(albedo,lawn2(p),3.61).rgb,textureLod(fieldTex,field1(p),2.92).rgb,macro,dry);
     local=mix(local,correct,influence);
    local=mix(local,condition(local,biome,dry,noise(p*19.)),influence);
   #endif
    // The same canopy opening and litter transitions as t25. Coarse
    // mineral colour, not the exact pixels of the leaf behind the blade.
    vec2 k=tileUV(p+jitter);
    vec3 grades=textureLod(turfGrade,k,0.).rgb;
    vec3 foot=textureLod(verge,k,.67).rgb;
    float litterFloor=grades.b*(1.-max(grades.r,grades.g));
    float pocket=litterFloor+.17*noise(p*9.1)+.23*macro-.12;
    float filling=smoothstep(.21,.91,pocket)*.91;
    float organic=smoothstep(.48,1.13,pocket)*.82;
    float shoulder=smoothstep(.52,.96,foot.g)*(.36+.44*noise(p*19.));
    float necromass=smoothstep(.28,.92,foot.r+.16);
    float ageDarkening=.41*foot.r+.129*necromass;
     // Vegetation rooted in the cut sees the same peat and mineral
     // transition as the bed, averaged over about 15 mm at the base.
     float season=exposedBand(biome,litterFloor,foot.g);
     float receipt=influence*exterior(p)*smoothstep(.012,.211,season+litterFloor*.51);
     float roots=0.;
     vec3 ochre=local;
     if(receipt>.0001){
      vec2 peat=peatUV(p),sand=gritUV(p);
      vec2 heights=vec2(textureLod(loamLayers,vec3(peat,9.),2.93).r,
                        textureLod(loamLayers,vec3(sand,9.),3.53).g);
      vec2 amount=mixCut(p,biome,season,foot.g,macro,heights,noise(p*19.));
      vec3 soil=earthMix(biome,amount,textureLod(loamLayers,vec3(peat,5.),2.93).rgb,
                         textureLod(loamLayers,vec3(sand,6.),3.53).rgb);
      roots=amount.y;ochre=mix(local,soil,roots);
      ageDarkening*=1.-receipt*.828*roots;
     }
    if(filling+shoulder+necromass>.002
     || roots*receipt>.001
    ){
     vec3 grit=textureLod(fines,mat2(.88,.47,-.47,.88)*p/2.45,3.68).rgb;
     vec3 remnant=textureLod(organicSoil,p/2.42,3.41).rgb;
     vec3 plant=mix(local,grit,filling);
     plant=mix(plant,remnant,organic);
     plant=mix(plant,grit,shoulder);
      plant=mix(plant,ochre,receipt*(1.-.918*grades.r));
      filling=mix(filling,roots,receipt);
     // Preserve living colour. Pale new growth emerges into the open
     // above an older, darker and sometimes moss-covered thatch layer.
     float y=dot(local,vec3(.2126,.7152,.0722));
     float l=dot(plant,vec3(.2126,.7152,.0722));
     float ratio=(l+.008)/(y+.008);
     float base=mix(1.,ratio,.82)*max(.42,1.-ageDarkening);
     local*=mix(1.,base,.894-.378*t);
     local=mix(local,plant*(1.-ageDarkening),(.258-.177*t)*filling);
    }
   float blade=fract(157.141*id.z+41.231*id.x+.24);
   float age=.36*dry+.29*blade+.28*fract(87.36*id.x)+.07*id.z;
   vec3 olive=mix(vec3(.68,.909,.569),vec3(1.19,1.105,.72),smoothstep(.06,.82,age));
   vec3 amber=vec3(2.02,1.29,.994);
   float gold=smoothstep(.653,.917,age+.052*t);
   vec3 tint=mix(olive,amber,gold);
    // Low, worn grass near the understorey. Keep even nominally dry tufts
    // close to their local soil value at the base.
    float tooth=.22*noise(p*3.94)+.24*noise(p*.83);
    tint*=mix(vec3(.888,.879,.791),vec3(1.149,1.103,1.017),smoothstep(.077,.416,tooth));
   tint=mix(vec3(.87,.926,.84),tint,smoothstep(-.16,.53,t));
   return local*tint*(.87+.27*blade)*(.864+.29*t);
  }
  float grassFlux(vec3 n,vec3 v,float t){
   vec3 b=normalize(bedNormal);
   float across=dot(n,sun);
   float lobe=pow(max(0.,dot(-v,sun)),3.);
   float horizontal=max(0.,dot(b,sun));
    // Leaf groups are mostly erect. Integrate the fine edge normals as
    // they approach the pixel footprint, and limit forward scattering
    // to genuinely backlit tips. Keep the visible contribution of sky.
    float side=dot(v,n);
    float face=sign(side)*across;
    float bent=smoothstep(.097,.878,t);
    float reflected=.471*max(face,0.);
    float transmitted=max(-face,0.)*(.243+.369*lobe);
    float diffuse=.067+.084*horizontal;
    float fibre=(reflected+transmitted+diffuse)*(.824+.155*bent);
    return mix(horizontal*(.851+.194*bent),fibre,.178+.518*bent);
  }
  ${overGrass}
 #endif
`

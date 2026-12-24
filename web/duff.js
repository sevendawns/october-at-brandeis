import {inLeafBed} from './groundplots.js'
// Three-dimensional dry scans use the same point and normal on every pass.
// The contact pass only attenuates light reaching the receiving surface.
import {woodScales} from './fragments.js'
import * as T from 'three'
import {air,image,occlusion,output,relief,grounding} from './light.js'
import {overGrass} from './turf.js'
import {rootGrade} from './west.js'
import {ambientCube} from './volume.js'
const vertex=/*glsl*/`
 ${ambientCube}
 #ifdef LEAF_BED
  uniform highp sampler2DArray loamLayers;
  ${rootGrade}
  varying float pasture;
  #if defined(LEAF_WEATHER) && !defined(CONTACT)
   varying vec2 weather;
  #endif
 #endif
 uniform sampler2D folds;
 uniform float coverDistance;
 uniform vec3 sun;
 /*:dec.coverHeader*/
 /*:end*/
 attribute vec4 anchor,form,bed;
 #if defined(LEAF_SHAPE) && !defined(CONTACT)
  attribute float foldTile;
  varying vec3 leafTile;
 #endif
 varying vec3 P,N,amb,variation;
 varying vec2 Q;
 varying float apparent;
 void main(){
  /*:dec.foldAnchor*/
  /*:end*/
  float d=length(cameraPosition-anchor.xyz);
  float detail=1.-smoothstep(.67*coverDistance,coverDistance,d);
  if(detail<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
  float s=anchor.w*detail;
  #ifdef CONTACT
   detail*=1.-smoothstep(11.,19.,d);
   if(detail<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
  #endif
  #if defined(LEAF_SHAPE) && !defined(CONTACT)
   leafTile=vec3(vec2(mod(foldTile,128.),floor(foldTile/128.))*32.+2.+28.*uv,step(foldTile,65534.));
  #endif
  vec2 slope=form.xy;
  vec3 T=normalize(vec3(1.,slope.x,0.));
  vec3 Y=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 B=cross(T,Y);
  vec2 a=vec2(cos(form.w),sin(form.w));
  mat3 R=mat3(a.x*T+a.y*B,Y,a.x*B-a.y*T);
  int row=int(bed.w+.5);
  int address=2*gl_VertexID;
  vec3 point=texelFetch(folds,ivec2(address,row),0).xyz;
  vec3 normal=texelFetch(folds,ivec2(address+1,row),0).xyz;
  vec3 world=s*(R*point);
  float y=world.y-dot(bed.xy,world.xz)+bed.z;
  vec3 D=normalize(vec3(-bed.x,1.,-bed.y));
  P=anchor.xyz+world;
  N=R*normal;
  amb=probe(anchor.xyz,anchor.y,D);
  apparent=max(y,0.);
  #ifdef LEAF_BED
   // Only use receivers at terrain height. A bench or stair can be
   // close in plan, but belongs to a completely different light chart.
   vec2 shore=vec2(48.)-abs(anchor.xz-vec2(0.,6.));
   pasture=smoothstep(1.34,7.62,min(shore.x,shore.y));
   #ifdef LEAF_PILOT
    pasture*=1.-smoothstep(4.8,6.3,length(anchor.xz-vec2(14.,-12.)));
   #endif
   #if defined(LEAF_WEATHER) && !defined(CONTACT)
    weather=vec2(0.);
   #endif
   if(pasture>0.){
    #if defined(LEAF_WEATHER) && !defined(CONTACT)
     vec2 sampleAt=vec2(.5)+vec2(anchor.x,6.-anchor.z)/96.;
     vec4 site=textureLod(loamLayers,vec3(sampleAt,2.),0.);
     float timeOnGround=fract(form.z*918.528+form.w*.1797);
     weather.x=.052+.393*timeOnGround+.368*site.y+.13*site.w;
     weather.y=clamp(.6*site.z+.27*site.x+.23*site.w,0.,1.);
    #endif
    float datum=anchor.y-bed.z;
    pasture*=1.-smoothstep(.015,.065,abs(gradeAt(anchor.xz)-datum));
   }
  #endif
  int tile=row/8;
  Q=(mix(vec2(.009),vec2(.991),uv)+vec2(float(tile%8),float(tile/8)))*.125;
  variation=vec3(fract(form.z*424.1),float(row%8)/7.,detail);
  #ifdef CONTACT
   vec2 foot=world.xz;
   #ifdef SUNWARD
    float cosA=sun.y-dot(bed.xy,sun.xz);
    if(cosA<.045){gl_Position=vec4(3.,3.,3.,1.);return;}
    float offset=apparent/max(.045,cosA);
    foot-=sun.xz*min(.45,offset);
    variation.x=smoothstep(.045,.18,cosA)*(1.-smoothstep(.315,.45,offset));
   #else
    foot=1.6*s*(R*position).xz;
    Q=(vec2(float(row%16),float(row/16))+uv)/vec2(16.,32.);
    variation.y=1.-.52*smoothstep(.008,.101,bed.z/anchor.w);
   #endif
   P=anchor.xyz+vec3(foot.x,dot(bed.xy,foot)-bed.z+.00032,foot.y);
   N=D;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`

const fragment=/*glsl*/`
 ${air}
 /*:dec.thinLighting*/
 /*:end*/
 uniform vec3 walkingEye;
 #define SOFT_PENUMBRA
 #define CLOSE_SUN
 ${occlusion}
 ${relief}
 ${grounding}
 #ifdef LEAF_BED
  uniform sampler2D turfLight;
  varying float pasture;
  #if defined(LEAF_WEATHER) && !defined(CONTACT)
   varying vec2 weather;
  #endif
  ${overGrass}
 #endif
 varying vec3 P,N,amb,variation;
 varying vec2 Q;
 varying float apparent;
 uniform sampler2D leaves,dry,occluded;
 #ifdef LEAF_WAX
  uniform sampler2D cuticle;
// tools/cuticle_ggx.py. Directional reflectance of the same GGX lobe
// as the sun term, for a uniform incident hemisphere. Roughness includes
// the pixel footprint. Keep the colour from the broad local reflection.
float integratedWax(float nv,float a2){
 float x=1.-sqrt(clamp(nv,.01,1.));
 float y=(clamp(sqrt(sqrt(a2)),.335,.93)-.62)*3.;
 float k0=-5.4467136+y*(-0.7429129+y*(-0.4751057+y*(-0.0708232+y*(0.1029784))));
 float k1=-1.7333832+y*(2.7672306+y*(-0.5099564+y*(1.7449599+y*(-0.8130372))));
 float k2=19.7957295+y*(-22.0173563+y*(12.5260641+y*(-4.7286175+y*(-0.6781447))));
 float k3=-24.6386237+y*(35.8709891+y*(-22.8756926+y*(4.2602875+y*(4.6009202))));
 float k4=9.3585449+y*(-17.4688837+y*(12.0025237+y*(-1.0665224+y*(-3.4506894))));
 return exp2(k0+x*(k1+x*(k2+x*(k3+x*k4))));
}

 #endif
 #if defined(LEAF_SHAPE) && !defined(CONTACT)
  varying vec3 leafTile;
  uniform sampler2D sheetMask;
 #endif
 #if defined(LEAF_TRANSFER) && !defined(CONTACT)
  ${ambientCube}
 #else
  uniform float enableProbes;
 #endif
 void main(){
  vec3 n=normalize(N);
  /*:dec.soilLitter*/
  vec3 sky=amb;
  #ifdef ROOT_LIGHT
   if(viewMode!=3&&enableProbes>.1){
    vec4 foot=rootLight(P.xz);
    sky=mix(amb,foot.rgb,.962*foot.a);
    #ifdef LEAF_BED
     if(pasture>0.)sky=mix(sky,overGrass(P.xz,smoothstep(.0,.064,apparent),amb),pasture);
    #endif
   }
  #endif
  if(viewMode==3||enableProbes<.1)sky=vec3(.319,.417,.593);
  vec3 beam=vec3(2.95,2.28,1.53);
  /*:end*/
  #ifdef CONTACT
   // Estimate the fraction of light from each source on the plane,
   // preserving the other one and the temporal coverage tag.
   vec3 energy=beam*max(0.,dot(n,sun))*vis(P,n);
   vec3 sunShare=energy/max(vec3(.027),energy+sky);
   if(viewMode==1||viewMode==4)sunShare=vec3(0.);
   if(viewMode==2||viewMode==5)sunShare=vec3(1.);
   vec3 loss;
   #ifdef SUNWARD
    float a=texture2D(leaves,Q,.12+min(.82,apparent*19.)).a;
    loss=.88*variation.x*a*sunShare*vec3(.92,.97,1.);
   #else
    float a=texture2D(occluded,Q).r;
    loss=(1.-sunShare)*a*variation.y*vec3(.72,.77,.81);
   #endif
   gl_FragColor=vec4(1.-variation.z*loss,1.);
  #else
   vec4 mark=texture2D(leaves,Q,.055);
   vec3 nerve=texture2D(dry,Q).rgb;
   #ifdef LEAF_WAX
    vec3 surface=texture2D(cuticle,Q).rgb;
    float footprint=max(length(dFdx(Q)),length(dFdy(Q)))*2304.;
   #endif
   float visibility=vis(P,n);
   vec3 v=normalize(cameraPosition-P);
   n=mappedRelief(n,P,Q,(nerve.rg-.5)*vec2(1.29,-1.29));
   if(mark.a<.067)discard;
   if(!gl_FrontFacing)n=-n;
   vec3 c=mark.rgb*(.64+.67*variation.x);
   c*=mix(vec3(.94,.97,1.),vec3(1.08,.96,.83),variation.y);
   #if defined(LEAF_WAX) && defined(LEAF_WEATHER)
    // Estimated weathering after shedding. Rain/standing water is
    // not simulated. The crown, verge and nearby soil determine
    // local senescence. The nearby shadow at 4 pm never enters here.
    vec2 leafPos=fract(Q*8.);
    vec2 origin=vec2(variation.x*83.2+weather.x,variation.y*63.1+weather.y*9.4);
    float wash=noise(leafPos*4.17+origin);
    float speckle=noise(leafPos*19.32+origin.yx);
    float crisp=1.-smoothstep(5.,16.,footprint);
    float pits=mix(.5,noise(leafPos*43.3-origin.xy),crisp);
    float ridge=surface.g;
    float low=1.-smoothstep(.16,.77,ridge);
    float nearEdge=1.-smoothstep(.05,.89,surface.b);
    float touch=1.-smoothstep(.001,.018,apparent);
    float ageOnGround=clamp(weather.x+.17*variation.y+.071*wash,0.,1.);
    float veil=.48*wash+.34*speckle+.18*pits;
    // Brittle points and areas in contact with humus change first.
    float boundary=.134*nearEdge+.088*low+.094*touch*weather.y;
    float stemAge=smoothstep(.66,.92,.62*veil+boundary+.49*ageOnGround);
    float margin=nearEdge*(.45+.55*wash);
    float stain=.43*stemAge+.22*margin+.13*weather.y*touch;
    float yellow=smoothstep(.52,.94,ageOnGround+.16*wash+.12*low);
    float green=smoothstep(.815,1.38,c.g/max(.016,c.r));
    vec3 pigment=c;
    pigment.r+=c.g*(.27+.42*yellow)*green;
    pigment.g*=1.-(.093+.274*yellow)*green;
    pigment=mix(pigment,pigment*vec3(.77,.624,.438),yellow*.54);
    pigment*=mix(vec3(.97,.96,.94),vec3(1.115,1.083,1.022),ridge);
    pigment*=1.-stain*vec3(.887,1.,1.046);
    c=mix(c,pigment,pasture);
   #endif
   float f=dot(n,sun);
   float through=max(0.,-f)*(.128+.36*nerve.b);
   float forward=pow(sat(dot(-v,sun)),4.);
   float glint=.018*pow(sat(dot(n,normalize(v+sun))),14.)*smoothstep(0.,.3,f);
   vec3 direct=beam*(c*(max(f,0.)+through*(.72+.9*forward)*vec3(1.,.79,.58))+glint)*visibility;
   vec3 indirect=(c*(.66+.34*max(n.y,0.))+.003)*sky;
   /*:dec.litterLit*/
   #ifdef LEAF_TRANSFER
    #ifdef LEAF_WAX
     // Cell layer on a weathered, thin dielectric. The near-ground
     // Fresnel response sees a broad reflection of the six-lobe field.
     // Fresnel and directional masking share the sun's visible hemisphere.
     vec3 H=normalize(v+sun);
     float nv=max(.01,dot(n,v)),nl=max(0.,f);
     float nh=max(dot(n,H),0.),vh=max(0.,dot(v,H));
     float age=clamp(.7*variation.x+.3*variation.y,0.,1.);
     float finish=clamp(surface.r+.111*age+.046*variation.y,.335,.856);
     #ifdef LEAF_WEATHER
      finish=clamp(finish+.138*stain+.071*ageOnGround,.335,.879);
      through*=1.-pasture*(.49*stain+.148*yellow);
     #endif
     // A pixel may subtend more than one whole crease. Include
     // the variance of the unresolved folds inside that footprint.
     // The underlying sheet is sampled on 8 by 10 intervals.
     float unresolved=smoothstep(.19,1.32,footprint/28.);
     float variance=.026*smoothstep(.9,7.7,footprint)+.418*unresolved;
     float a2=min(1.,pow(finish,4.)+variance);
     float fres=.028+.972*pow(1.-vh,5.);
     float den=nh*nh*(a2-1.)+1.;
     float visible=.5/max(.0002,nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
     float energy=a2*fres*visible*nl/(den*den);
     vec3 forwardLobe=through*(.72+.9*forward)*vec3(1.,.79,.58);
     vec3 sunlit=beam*(c*((1.-fres)*nl+forwardLobe)+energy)*visibility;
     direct=mix(direct,sunlit,pasture);
     glint=mix(glint,energy,pasture);
    #endif
    // The soil chart is a local measurement in the direction of the
    // grade. Rotate its low frequency lighting with the six-lobe probe.
    // A flat upward lamina retains the local value. The reverse side
    // can only return the illumination actually coming from below.
    if(pasture>0. && viewMode!=3 && enableProbes>.1){
     vec3 front=probe(P,P.y-apparent,n);
     vec3 back=probe(P,P.y-apparent,-n);
     vec3 falloff=sky/max(amb,vec3(.012));
     vec3 environment=max(vec3(.0),sky+(front-amb)*falloff);
     vec3 transmit=back*falloff*vec3(1.,.861,.676)*(.078+.219*nerve.b);
     #ifdef LEAF_WAX
      vec3 mirror=reflect(-v,n);
      vec3 gloss=probe(P,P.y-apparent,mirror)*falloff;
      vec3 reflected=mix(gloss,environment,finish*finish);
      float sheen=integratedWax(nv,a2);
      vec3 varnish=(1.-sheen)*c*(environment+transmit)+reflected*sheen;
      indirect=mix(indirect,varnish,pasture);
     #else
      indirect=mix(indirect,(c+.003)*environment+c*transmit,pasture);
     #endif
    }
   #endif
   #ifdef LEAF_SHAPE
    // The original shadow passes below the leaf affect the substrate.
    // This near-field lookup is between cut-out leaves only. Sun and
    // hemisphere are independent. Never multiply a pre-lit colour map.
    vec2 rayCover=vec2(0.);
    if(leafTile.z>.5&&pasture>0.){
     vec2 local=leafTile.xy/vec2(textureSize(sheetMask,0));
     float lod=clamp(log2(max(.001,.111*footprint)),0.,1.97);
     rayCover=textureLod(sheetMask,local,lod).rg*(255./254.)*pasture*variation.z;
     indirect*=1.-.811*rayCover.x;
     direct*=1.-vec3(.81,.876,.939)*rayCover.y;
    }
   #endif
   /*:end*/
   vec3 col=direct+indirect;
   if(viewMode==1)col=indirect;
   if(viewMode==2)col=direct;
   if(viewMode==4)col=sky;
   if(viewMode==5)col=vec3(visibility);
   ${output}
   gl_FragColor.a=smoothstep(.062,.925,mark.a);
  #endif
 }`
const params=new URLSearchParams(globalThis.location?.search)
function unwrapVisibility(raw,count){
 if(!raw)return null
 const [magic,side,pitch,rows,n,records]=new Uint32Array(raw,0,6)
 const start=24+2*n
 if(magic!==0x46616c6c||n!==count||records>n||side+4!==pitch||pitch!==32||Math.ceil(records/128)!==rows||
    start+128*rows*pitch*pitch*2!==raw.byteLength)throw Error('叶面遮挡图与落叶层不一致')
 const slots=new Uint16Array(raw,24,n)
 const table=new T.DataTexture(new Uint8Array(raw,start),128*pitch,rows*pitch,T.RGFormat,T.UnsignedByteType)
 table.generateMipmaps=true
 table.minFilter=T.LinearMipmapLinearFilter
 table.magFilter=T.LinearFilter
 table.needsUpdate=true
 return {slots,table}
}
export async function loadFolds(){
 if(params.has('flatfall'))return null
 const bytes=async(key,gunzip=false)=>{
  const res=await fetch('assets/'+key)
  if(!res.ok)throw Error('落叶 '+key)
  if(!gunzip)return res.arrayBuffer()
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 }
 const [poses,spots,angular,fragments,visibility]=await Promise.all([bytes('trees/fold.f16'),bytes('habitat/dryspots.gz',true),bytes('trees/shadeLeaf.r8.gz',true),
  params.has('noscraps')?null:bytes('habitat/west.gz',true),
  params.has('looseLeaf')||params.has('noLeafRays')?null:bytes('habitat/occlusions.gz',true)])
 const head=new Uint32Array(spots,0,257)
 const all=new Float32Array(spots,head.byteLength)
 if(angular.byteLength!==2048*4096||head[256]*12!==all.length||poses.byteLength!==512*198*8)throw Error('卷叶数据长度错误')
 const tex=new T.DataTexture(new Uint16Array(poses),198,512,T.RGBAFormat,T.HalfFloatType)
 tex.needsUpdate=true
 const occluded=new T.DataTexture(new Uint8Array(angular),2048,4096,T.RedFormat,T.UnsignedByteType)
 occluded.generateMipmaps=true
 occluded.minFilter=T.LinearMipmapLinearFilter
 occluded.magFilter=T.LinearFilter
 occluded.anisotropy=4
 occluded.needsUpdate=true
 return {head,all,tex,occluded,fragments,sparse:unwrapVisibility(visibility,head[256])}
}
export class Duff{
 constructor(world,beds,leaves,dry,coverDistance){
  this.beds=beds;this.world=world
  const indices=[],position=[],uv=[]
  for(let j=0;j<11;j++)for(let i=0;i<9;i++){
   const k=j*9+i
   position.push(i/8-.5,0,j/10-.5)
   uv.push(i/8,j/10)
   if(i<8&&j<10)indices.push(k,k+9,k+1,k+1,k+9,k+10)
  }
  this.position=new T.Float32BufferAttribute(position,3)
  this.uv=new T.Float32BufferAttribute(uv,2)
  this.index=new T.Uint16BufferAttribute(indices,1)
  const uniforms={...world.env.U,rootMap:world.env.rootMap||{value:null},leaves:{value:leaves},dry:{value:dry},occluded:{value:beds.occluded},folds:{value:beds.tex},coverDistance}
  const layers={}
  if(world.env.lawnStudy?.ROOT_EARTH&&!params.has('looseLeaf')){
   const ground=world.env.material('terrain','t25').uniforms
   Object.assign(uniforms,{turfLight:ground.lightmap,loamLayers:ground.loamLayers})
   layers.LEAF_BED=1
   layers.LEAF_TRANSFER=1
   layers.LEAF_WAX=1
   layers.LEAF_WEATHER=1
   uniforms.cuticle={value:image('assets/trees/cuticle.jpg',false,false,4)}

   if(beds.sparse){
    layers.LEAF_SHAPE=1
    uniforms.sheetMask={value:beds.sparse.table}
   }
  }
  const material=(defines,contact=false)=>new T.ShaderMaterial({
   uniforms,defines:world.env.rootMap?{...layers,...defines,ROOT_LIGHT:1}:defines,
   vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,
   transparent:contact,depthWrite:!contact,forceSinglePass:true,alphaToCoverage:!contact,
   ...(contact?{blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,
                blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
                polygonOffset:true,polygonOffsetFactor:-.11,polygonOffsetUnits:-1}:{}),
  })
  this.materials=[material({})]
  if(!params.has('noFallAO'))this.materials.push(material({CONTACT:1},true))
  if(!params.has('noFallSun'))this.materials.push(material({CONTACT:1,SUNWARD:1},true))
 }
 contains(x,y){
  return inLeafBed(x,y)
 }
 cluster(ii,jj,x,y){
  const {head,all}=this.beds
  const at=jj*16+ii
  const first=head[at],end=head[at+1]
  if(first===end)return null
  const g=new T.InstancedBufferGeometry()
  g.setIndex(this.index.clone())
  g.setAttribute('position',this.position.clone())
  g.setAttribute('uv',this.uv.clone())
  g.instanceCount=end-first
  if(this.beds.sparse)g.setAttribute('foldTile',new T.InstancedBufferAttribute(this.beds.sparse.slots.subarray(first,end),1))
  const buf=new T.InstancedInterleavedBuffer(all.subarray(12*first,12*end),12,1)
  for(const [i,key] of ['anchor','form','bed'].entries())g.setAttribute(key,new T.InterleavedBufferAttribute(buf,4,i*4))
  g.boundingSphere=new T.Sphere(new T.Vector3(x,this.world.get(x,y),-y),12)
  let batch
  for(const m of this.materials){
   let geometry=g
   if(m.defines.CONTACT&&!m.defines.SUNWARD){
    geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,90,8,8,90,98])
    for(const [key,value] of Object.entries(g.attributes))geometry.setAttribute(key,value)
    geometry.instanceCount=g.instanceCount
    geometry.boundingSphere=g.boundingSphere
   }
   const o=new T.Mesh(geometry,m)
   o.userData.noShadow=true;o.userData.groundcover=true
   if(!batch){o.name='Dry oak and maple';batch=o}
   else{
    o.name=m.defines.SUNWARD?'Folded cast':'Folded occlusion'
    o.renderOrder=m.defines.SUNWARD?-4:-3
    batch.add(o)
   }
  }
  if(ii===6&&jj===7&&this.beds.fragments&&this.world.env.bindings?.roots?.west?.fragments&&this.world.env.rootMap){
   if(!this.scales)this.scales=woodScales(this.beds.fragments,this.world.env)
   batch.add(this.scales)
  }
  return batch
 }
}

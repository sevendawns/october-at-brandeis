// Double glazing in the Campus Center. Identical sheets and the air
// gap use an incoherent intensity sum. Angles are measured in air.
// Same scalar assumptions as blender/sheet_glass.py. No measured
// coating curve is available for 2016.
import {glassFlux} from './sheet.js'
export function pairFlux(cosine){
 const [r,t]=glassFlux(cosine)
 const u=t*t/Math.max(.0000001,1-r*r)
 return [r*(1+u),u]
}
export const insulated=`
#ifdef IGU
vec2 pairFlux(float cosine){
 vec2 rt=windowFlux(cosine);
 float twice=rt.y*rt.y/max(1.e-7,1.-rt.x*rt.x);
 return vec2(rt.x*(1.+twice),twice);
}
vec2 paneWave(vec3 p,vec3 n){
 // Subtle waviness in metres on the glass, independent of screen
 // resolution and viewer trajectory. Two differently oriented terms
 // avoid a horizontal wave moving as a single band across the facade.
 vec2 a=vec2(dot(p.xz,vec2(-n.z,n.x)),p.y);
 vec2 ripple=vec2(noise(a*vec2(1.26,.49)),noise(a*.827+18.73))-.5;
 return ripple*vec2(.00281,.00446);
}
#endif`
export const aluminium=`
#ifdef ANODIZED
 // Reflect a rough lobe of the same local radiance that the windows
 // use. The unpolished oxide layer keeps a substantial diffuse term.
 vec3 dirAl=reflect(-v,n);
 vec3 surroundings=textureLod(vicinity,dirAl,1.44+4.73*rough).rgb;
 if(localFade<1.)surroundings=mix(textureLod(earlierVicinity,dirAl,1.44+4.73*rough).rgb,surroundings,localFade);
 vec3 fAl=mix(vec3(.038),c,.61);
 vec3 edgeAl=fAl+(1.-fAl)*pow(1.-nv,5.)*(1.-.54*rough);
 vec3 aroundAl=min(vec3(2.57),surroundings)*clamp(amb*1.79+.152,.11,1.);
 refl=refl*min(edgeAl/.037,vec3(15.))*.779+aroundAl*edgeAl*.788;
 direct*=.397;
 diffuse*=.441;
#endif`
export const facing=`
#ifdef ANODIZED
 if(dist<32.){
  // Irregular polishing on aluminium corners, handling on the first
  // metre of a vertical pull, slight mineral spotting on exposed trim.
  vec2 an=vec2(dot(P.xz,vec2(.733,.68)),P.y);
  float skin=noise(an*vec2(71.81,8.327))-.5;
  float salts=noise(an*vec2(11.43,3.7))*.59+noise(an*vec2(26.6,32.8))*.41;
  float reach=1.-smoothstep(.218,.573,abs(P.y+.26));
  float amount=1.-smoothstep(18.,32.,dist);
  rough=clamp(rough+amount*(.09*skin+.147*(salts-.46)-.032*reach),.201,.89);
  c*=1.+amount*(.041*skin-.095*smoothstep(.6,.78,salts));
 }
#endif
#ifdef CENIA
 // Rain running over joints leaves narrow dark traces below a cap.
 // Most sheltered surfaces have relatively little deposition.
 if(abs(bn.y)<.71&&dist<68.){
  vec2 q=vec2(dot(P.xz,vec2(-bn.z,bn.x)),P.y);
  float u=noise(q*vec2(3.8,.25))*.47+noise(q*vec2(13.7,1.17))*.26
         +noise(q*vec2(39.1,5.26))*.19+noise(q*94.)*.08;
  float drip=smoothstep(.54,.79,u);
  float wash=1.-smoothstep(6.4,10.,P.y);
  float edge=smoothstep(.43,.81,noise(q*vec2(.71,.49)+1.9));
  float strength=mix(.05,.61,wash*edge)*(1.-smoothstep(44.,68.,dist));
  c*=1.-vec3(.967,.92,.872)*strength*drip;
  rough=mix(rough,.69,strength*drip);
 }
#endif
#ifdef CAMPUS_COPPER
 // Long runoff and uneven brown/green patina between individual folds.
 vec2 wallUV=vec2(dot(P.xz,vec2(-bn.z,bn.x)),P.y);
 float layer=noise(wallUV*vec2(.227,.186))*.538+noise(wallUV*vec2(1.56,.49))*.332+noise(wallUV*vec2(16.1,1.95))*.13;
 float spot=smoothstep(.55,.84,layer);
 c*=mix(vec3(1.04,1.095,1.107),vec3(.871,.613,.594),spot);
 rough=mix(rough,.617,spot*.46);
#endif`

// Reuse original signed 2 mm terrain readings for wet marks, salt and
// earth contact on masonry. Integer sampling follows the actual triangle.
// No downsampling near the crest of a retaining wall.
import * as T from 'three'
const stride=2048
const patches=['shore','kane','fellows','ledge','eastface']
export function wallAtlas(world){
 const entries=[...world.tiles.values()].map(t=>[8*Number(t.key[1])+Number(t.key[2]),t])
 patches.forEach((name,i)=>entries.push([56+i,world[name]]))
 let row=1
 for(const [,t]of entries)row+=Math.ceil(t.data.length/stride)
 const data=new Int16Array(row*stride)
 let start=1
 for(const [i,t] of entries){
  const [x,y,u,v]=t.rect
  const w=1+(u-x)/t.step,h=1+(v-y)/t.step
  if(w*h!==t.data.length)throw new Error('height grid '+i)
  data.set([x,y,16/t.step,w,h,start],i*8)
  data.set(t.data,start*stride)
  start+=Math.ceil(t.data.length/stride)
 }
 const tex=new T.DataTexture(data,stride,row,T.RedIntegerFormat,T.ShortType)
 tex.internalFormat='R16I'
 tex.name='Grade at foot of wall'
 tex.magFilter=tex.minFilter=T.NearestFilter
 tex.generateMipmaps=false;tex.needsUpdate=true
 return tex
}
export const weathering=/*glsl*/`
 #if defined(MASONRY) && (!defined(BANK) || defined(SHORE))
 uniform highp isampler2D gradeGrid;
 int datumWord(int address){
  return texelFetch(gradeGrid,ivec2(address&2047,address>>11),0).r;
 }
 int gradeIndex(vec2 q){
  ivec2 t=ivec2(floor(q/vec2(192.,160.)+vec2(2.5,5.5)));
  if(t.x<0||t.y<0||t.x>6||t.y>7)return -1;
  int i=t.x*8+t.y;
  if(i==21&&q.x>=-57.&&q.x<19.&&q.y>=-27.&&q.y<32.)return 56;
  if(q.x>=-92.&&q.x< -32.&&q.y>=-183.&&q.y< -121.)return 57;
  if(q.x>=24.&&q.x<58.&&q.y>=-238.&&q.y< -182.)return 58;
  if(q.x>=317.&&q.x<354.&&q.y>=-193.&&q.y< -162.)return 59;
  if(q.x>=409.&&q.x<432.&&q.y>=-190.&&q.y< -165.)return 60;
  return i;
 }
 float atToe(vec2 q){
  int offset=gradeIndex(q)*8;
  if(offset<0)return -70.;
  int start=datumWord(offset+5)*2048;
  if(start==0)return -70.;
  vec2 xy=vec2(datumWord(offset),datumWord(offset+1));
  int w=datumWord(offset+3),h=datumWord(offset+4);
  vec2 pos=(q-xy)*(.0625*float(datumWord(offset+2)));
  ivec2 ij=clamp(ivec2(floor(pos)),ivec2(0),ivec2(w-2,h-2));
  int u=start+ij.y*w+ij.x;
  vec2 f=pos-vec2(ij);
  float s=f.x+f.y-1.;
  float mid=float(datumWord(u+1))*f.x+float(datumWord(u+w))*f.y;
  if(s>0.)mid+=s*float(datumWord(u+w+1)-datumWord(u+1)-datumWord(u+w));
  else mid-=s*float(datumWord(u));
  return mid*.002;
 }
 #endif`

import * as T from 'three'
import {air,occlusion} from './light.js'
import {ambientCube} from './volume.js'

// A floating aerator, small fan of droplets at the outflow. Sample each
// trajectory at the display frame time. Vary the emission phase and wind
// with launch time so the jet can be seen from either bank and in reflection.
const vertexShader=/*glsl*/`
 ${ambientCube}
 uniform float clockTime;
 attribute vec4 seed;
 attribute vec3 drop;
 varying vec2 q;
 varying vec3 P,softLight;
 varying float glint,density;
 void main(){
  float speed=seed.y;
  float duration=(speed+sqrt(speed*speed+19.62*.126))/9.81;
  float t=fract(seed.w+clockTime/duration)*duration;
  float t0=clockTime-t;
  float a=seed.x+.016*sin(t0*5.63+seed.y);
  vec2 e=vec2(cos(a),sin(a));
  float b=seed.z*(1.+sin(t0*7.34)*.026);
  vec2 wind=vec2(.227+.127*sin(t0*1.17),-.085);
  vec2 d=(.073+b*t)*e+wind*t*t;
  P=modelMatrix[3].xyz+vec3(d.x,.126+(speed-4.905*t)*t,d.y);
  vec2 u=e*b+2.*wind*t;
  vec3 v=mat3(viewMatrix)*vec3(u.x,speed-9.81*t,u.y);
  vec2 along=normalize(v.xy+vec2(.0001,0.));
  vec2 across=vec2(along.y,-along.x);
  q=position.xy;
  vec4 h=viewMatrix*vec4(P,1.);
  float px=-h.z*.00134;
  float r=max(px,drop.x);
  density=drop.y*min(1.,drop.x/r);
  h.xy+=q.x*across*r+q.y*along*(r+length(v.xy)*.0051);
  gl_Position=projectionMatrix*h;
  glint=drop.z;
  softLight=probe(P,modelMatrix[3].y,vec3(0.,1.,0.));
 }`
const fragmentShader=/*glsl*/`
 ${air}
 ${occlusion}
 varying vec2 q;
 varying vec3 P,softLight;
 varying float glint,density;
 void main(){
  float d=dot(q,q);
  if(d>1.)discard;
  float lit=vis(P,vec3(0.,1.,0.));
  float shine=pow(max(0.,sin(glint*62.81+clockTime*10.2)),19.);
  vec3 c=softLight*vec3(.89,.96,.98)+lit*vec3(.64,.513,.39)*(.71+shine*3.91);
  c+=vec3(.057,.071,.095);
  gl_FragColor=vec4(linearPass==1?c:film(c),density*(1.-d*d));
  #include <colorspace_fragment>
 }`
export class Jet extends T.Mesh{
 constructor(uniforms,x,y,z){
  const g=new T.InstancedBufferGeometry(),a=[],b=[]
  let state=17814
  const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  for(let i=0;i<9216;i++){
   const spray=i>=6550,core=i<2010
   const theta=spray?rand()*6.28319:(i%36+rand()*.5)*.1745329
   const speed=core?4.7+rand()*.61:spray?2.8+rand()*2.47:4.05+rand()*.76
   const outward=core?.37+rand()*.48:spray?.39+rand()*1.57:1.31+rand()*.46
   a.push(theta,speed,outward,rand())
   b.push((spray?.007:.013)+rand()*.012,spray?.28:.38+rand()*.33,rand())
  }
  g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(a),4))
  g.setAttribute('drop',new T.InstancedBufferAttribute(new Float32Array(b),3))
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.45,0),2.88)
  const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthWrite:false,transparent:true,side:T.DoubleSide,forceSinglePass:true})
  super(g,mat)
  this.position.set(x,y,z)
  this.name='Kane • aerator spray'
  this.userData.noShadow=true
  this.renderOrder=2
 }
}
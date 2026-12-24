import * as T from 'three'
import {seat} from './seat.js'
// Fine geometry only. Walls, roofs, windows and their recessed backs never
// leave the scene. Packet bounds include the furthest stair, letter or rail.
function distance(r,x,y){
 return Math.hypot(Math.max(r[0]-x,0,x-r[2]),Math.max(r[1]-y,0,y-r[3]))
}
export class DistrictStream{
 constructor(world,data,model){
  this.world=world;this.model=model
  this.packets=Object.entries(data).map(([id,p])=>({...p,id,object:null,loading:null}))
  this.eye=[0,0];this.events=[];this.error=null
 }
 show(p){
  const [x,y]=this.eye
  for(const o of p.object.children){
   const {rect,detailRange}=o.userData
   if(!rect||!detailRange)throw Error('细节包没有距离 '+p.id)
   o.visible=distance(rect,x,y)<detailRange+7&&!(o.userData.octoberOnly&&this.world.env.seasons?.active)
   const range=o.userData.castLOD
   if(range&&o.visible){
    const at=Math.hypot(x-range[0],y-range[1])
    o.visible=range[3]===0?at<range[2]:at>=range[2]
   }
  }
 }
 async load(p){
  const w=this.world,t=performance.now()
  const rank=()=>{
   const d=distance(p.rect,this.eye[0],this.eye[1])
   return d>p.maxRange+68?Infinity:d+4
  }
  const group=await this.model(p.id,rank)
  if(!group)return
  if(rank()===Infinity){group.traverse(o=>o.geometry?.dispose());return}
  if(!w.approach?.shelf.known(group))group.traverse(o=>{
   if(!o.isMesh)return
   if(!o.geometry.attributes._support||!o.geometry.attributes._tone)throw Error('缺少顶点属性 '+p.id)
   const name=o.material.name
   if(p.id==='nearGarden_0_-6'&&seat(o.userData.id??o.parent?.userData.id,name.split('@')[0],o.geometry.attributes.position)){
    o.geometry.computeBoundingBox()
    o.geometry.computeBoundingSphere()
   }
   o.material=w.env.material(name,'probe',null,true)
   if(name==='school85@ffffff'){
    w.env.flagsDepth??=new T.ShaderMaterial({
     side:T.DoubleSide,colorWrite:false,uniforms:{clockTime:w.env.U.clockTime},
     vertexShader:`uniform float clockTime;
// Vector offset from the surveyed hoist. Both eyelets are fixed.
// Downwind displacement is shortened when the fabric folds around the staff.
vec3 wave85(vec2 uv85,float id85,float sec85){
 float u=uv85.x,v=uv85.y;
 float phase=2.314*id85+.16*sin(id85*3.77);
 float gust=sin(.81*sec85+phase*.42)+.45*sin(1.14*sec85+phase);
 float limp=.34+.077*sin(phase)-gust*.081+.21*step(7.5,id85);
 float wave=6.85*u-3.12*sec85+phase+1.52*v+.38*gust;
 float fold=12.91*u+4.14*v-4.73*sec85+phase;
 float ruffle=21.4*u-4.78*v-5.36*sec85+phase;
 float wave1=sin(wave),wave2=sin(fold);
 float puff=(.153+.035*gust)*wave1+.072*wave2+.028*sin(ruffle);
 float transverse=u*(.325*sin(phase+.481*sec85)+puff+.248*wave1*(1.-.8*v))
                      +.149*sin(3.142*u)*sin(5.15*v+phase)\n                      +.094*sin(7.81*v+2.7*u-1.542*sec85+phase)*u;
 float drop=u*(.105+limp*(1.87-.75*v)+.158*u+.119*cos(wave)+.054*wave2)+.129*sin(u*3.14)*sin(phase+3.856*v-.59*sec85);
 float gather=u*(.115+.535*limp+v*(.215+limp*.614)+.039*wave1+.023*wave2)+.089*u*sin(phase+2.58*v+sec85);
 return vec3(.78488453,0.,-.61964205)*transverse
       -vec3(.61964205,0.,.78488453)*gather-vec3(0.,drop,0.);
}

      void main(){
       float id=floor(uv.x*.5+.01);
       vec3 d=wave85(vec2(uv.x-2.*id,uv.y),id,clockTime);
       gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position+d,1.);
      }`,fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
    })
    o.userData.shadowMaterial=w.env.flagsDepth
    o.geometry.computeBoundingSphere()
    o.geometry.boundingSphere.radius+=1.15
   }
   if(name==='nymphaea85@ffffff')o.userData.noShadow=true
   if(name.startsWith('paint@')||name.startsWith('lattice@'))o.userData.noShadow=true
  })
  if(p.id==='nearArtForum_3_1')hangForum(group,w)
  w.objects[p.id]=group;p.object=group
  this.show(p)
  if(w.env.seasons)group.traverse(o=>w.env.seasons.shrub(o))
  w.scene.add(group);w.anchor(group)
  this.events.push([p.id,'load',t,performance.now()-t])
  if(this.events.length>256)this.events.shift()
  // Geometry was prefetched well outside the visible range. A jump
  // explicitly refreshes shadows at the destination.
 }
 drop(p){
  this.world.scene.remove(p.object)
  if(!this.world.approach?.shelf.park(p.id,p.object,p.rect,false,p.maxRange+22))p.object.traverse(o=>o.geometry?.dispose())
  delete this.world.objects[p.id];p.object=null
  this.events.push([p.id,'drop',performance.now()])
  if(this.events.length>256)this.events.shift()
 }
 update(x,y,jump=false){
  this.eye[0]=x;this.eye[1]=y
  const pending=[]
  for(let p of this.packets){
   const d=distance(p.rect,x,y)
   if(p.object){
    if(d>p.maxRange+68)this.drop(p)
    else this.show(p)
   }else if(d<p.maxRange+22){
    if(!p.loading)p.loading=this.load(p).catch(e=>{
     this.error=String(e);console.error('细节加载失败',p.id,e)
     if(jump)throw e
    }).finally(()=>p.loading=null)
    if(jump)pending.push(p.loading)
   }
  }
  return Promise.all(pending).then(()=>{if(jump)this.world.dirty=true})
 }
}

// The GPU batches the diffusers. Nothing gets ticked independently in Javascript.
// This fixture is behind the original glass in the regular depth pass.
function hangForum(group,world){
 const shell=group.children.find(o=>o.userData.diffusers)
 if(!shell||shell.userData.hung)return
 const lamps=shell.userData.diffusers
 const g=new T.BoxGeometry(1,1,1)
 const count=g.attributes.position.count
 const uv=g.attributes.uv
 for(let k=0;k<count;k++)uv.setXY(k,.97,0)
 g.setAttribute('uv1',new T.BufferAttribute(new Float32Array(count*2),2))
 g.setAttribute('_support',new T.InstancedBufferAttribute(new Float32Array(lamps.flatMap(()=>[18.10,.67])),2))
 const tones=new T.BufferAttribute(new Float32Array(count*4).fill(1),4)
 for(let k=0;k<count;k++)tones.setW(k,shell.userData.detailRange)
 g.setAttribute('_tone',tones)
 const mat=world.env.material('forum84@ffffff','probe',null,true)
 const batch=new T.InstancedMesh(g,mat,lamps.length)
 const up=new T.Vector3(0,1,0)
 batch.name='Mandel Forum • suspended light'
 batch.userData.noShadow=true
 for(let i=0;i<lamps.length;i++){
  const [x,y,z,dx,dy,dz,r]=lamps[i]
  const line=new T.Vector3(dx,dz,-dy)
  const across=new T.Vector3().crossVectors(up,line).normalize()
  const normal=new T.Vector3().crossVectors(line,across).normalize()
  batch.setMatrixAt(i,new T.Matrix4().makeBasis(line,across.multiplyScalar(.068),normal.multiplyScalar(.082)).setPosition(x,z-50,-y))
  batch.setColorAt(i,new T.Color(r,i/lamps.length,z*.011))
 }
 batch.computeBoundingSphere()
 g.addEventListener('dispose',()=>batch.dispose())
 shell.add(batch)
 shell.userData.hung=true
}


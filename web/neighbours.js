import {SkinPool,GroundShade,skinAsset} from './plumage.js'
import {glide} from './glide.js'
import {inhabit,revisit,escape} from './refuge.js'

const TAU=2*Math.PI
const sat=n=>Math.max(0,Math.min(1,n))
const ease=n=>{n=sat(n);return n*n*(3-2*n)}
const blend=(a,b,u)=>a+(b-a)*u
const toward=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const range=(x,y,X,Y)=>(x-X)**2+(y-Y)**2
const noise=(agent)=>{
 agent.seed=(Math.imul(agent.seed,1664525)+1013904223)>>>0
 return agent.seed/4294967296
}
function forager([a,b,c,d,kind,seed],id){
 const direction=Math.atan2(d-b,c-a),length=Math.hypot(c-a,d-b)
 const q={a,b,c,d,kind,seed,site:seed,id,direction,length,midX:(a+c)/2,midY:(b+d)/2}
 q.tone=.78+.32*noise(q);q.size=.89+.143*noise(q)
 q.phase=noise(q)*56
 q.t=noise(q)<.5?0:1
 q.x=blend(a,c,q.t);q.y=blend(b,d,q.t)
 q.alert=0;q.look=0;q.call=0;q.turn=0
 q.face=q.yaw=direction+q.t*Math.PI+.69*(noise(q)-.5)
 q.moving=false;q.rest=noise(q)*(kind?5.6:8)
 q.prox=0;q.hops=1;q.flying=false;q.seek=noise(q)
 return q
}
function depart(q,x,y,startled){
 const robin=q.kind
 // Pick the safer end. Alert birds make a short low flight instead of
 // hopping toward the observer. No overlaps with trunks, steps or water.
 let dest=q.t<.5?1:0
 if(startled){
  const farEnd=range(q.a,q.b,x,y)<range(q.c,q.d,x,y)?1:0
  if(Math.abs(farEnd-q.t)>.29)dest=farEnd
 }else if(noise(q)<(robin?.58:.3))dest=blend(q.t,dest,.27+.49*noise(q))
 const distance=Math.abs(dest-q.t)*q.length
 q.flying=!!robin&&(startled||distance>5.4||noise(q)<.24)
 const leap=q.flying?distance:robin?.42:.57
 q.hops=1+Math.floor(distance/leap)
 const velocity=robin?(q.flying?4.71:1.57):startled?3.75:2.38
 // Leave a small lateral margin when escaping. Up to 43 cm on a
 // checked flight corridor, and 15 cm on the narrower ground runs.
 const side=(y-q.y)*(q.c-q.a)-(x-q.x)*(q.d-q.b)
 q.offset=(side>=0?-1:1)*(q.flying?.43:.15)
 q.period=q.flying?.36+distance/velocity:distance/velocity+.047
 q.duration=q.period+(q.flying?.22:.14)
 q.elapsed=0;q.moving=true;q.from=q.t;q.dest=dest
 q.turning=q.yaw
 q.face=q.direction+(dest>q.t?0:Math.PI)
 q.height=robin?(q.flying?Math.min(2.42,.76+distance*.22):.047):.078
 q.surprise=startled
 q.prox=1.85
}
function advance(q,x,y,dt,world,sound){
 q.phase+=dt
 q.prox=Math.max(0,q.prox-dt)
 q.call=Math.max(0,q.call-dt)
 const r2=range(q.x,q.y,x,y)
 if(!q.kind&&escape(q,x,y,dt,r2)){
  if(!q.hidden)contact(q,world,range(q.x,q.y,x,y),q.lift,q.run,0,q.beat,q.sway)
  return
 }
 const startle=q.kind&&r2<2.82**2&&q.prox<=0.
 if(!q.moving){
  q.rest-=dt
  if(startle||q.rest<0)depart(q,x,y,startle)
 }
 let run=0,air=0,lift=0,beat=0,sway=0
 if(q.moving){
  q.elapsed=Math.min(q.elapsed+dt,q.duration)
  const u=sat((q.elapsed-(q.duration-q.period))/q.period)
  const turn=ease(q.elapsed/(q.duration-q.period+.065))
  q.yaw=q.turning+toward(q.turning,q.face)*turn
  const easeInOut=u-Math.sin(TAU*u)*.36/TAU
  q.t=blend(q.from,q.dest,easeInOut)
  const s=Math.sin(Math.PI*easeInOut)*q.offset
  q.x=blend(q.a,q.c,q.t)-s*(q.d-q.b)/q.length
  q.y=blend(q.b,q.d,q.t)+s*(q.c-q.a)/q.length
  const r=q.elapsed/q.duration
  run=ease(r*5)*ease((1.-r)*7)
  if(q.flying){
   air=ease(r*5.75)*ease((1-r)*6.4)
   beat=q.elapsed*TAU*7.47
   lift=q.height*Math.sin(Math.PI*u)**1.17+.022*Math.sin(beat-.72)*air
   sway=.37*Math.cos(Math.PI*u)*air
   if(q.elapsed<dt+.011&&q.surprise&&q.call<.001){
    if(sound?.call('robin',q.x,q.y,world.get(q.x,q.y)+.19,.69))q.call=10.
   }
  }else{
   beat=q.hops*TAU*u
   lift=q.height*Math.max(0,Math.sin(.5*(beat%TAU)))**1.4
   sway=.19*Math.sin(beat+.25)*run
  }
  if(q.elapsed>=q.duration){
   q.moving=false
   q.flying=false
   q.face=q.yaw+1.52*(noise(q)-.5)
   q.rest=(q.kind?1.6:5.51)+(q.kind?5.2:6.4)*noise(q)
   q.seek=noise(q)
  }
 }else{
  q.yaw+=toward(q.yaw,q.face)*(1-Math.exp(-3.15*dt))
 }
 const caution=ease((30-r2)/22)*(1.-run)
 q.alert=blend(q.alert,caution,1.-Math.exp(-dt*11))
 contact(q,world,r2,lift,run,air,beat,sway)
}
function contact(q,world,r2,lift,run,air,beat,sway){
 const px=q.x,py=q.y
 // Local tangent over the width of the animal, re-sampled only as it moves.
 if(q.lastX!==px||q.lastY!==py){
  q.ground=world.get(px,py)
  q.dx=(world.get(px+.089,py)-world.get(px-.089,py))/.178
  q.dn=(world.get(px,py+.089)-world.get(px,py-.089))/.178
  q.lastX=px;q.lastY=py
 }
 q.slope=(Math.cos(q.yaw)*q.dx+Math.sin(q.yaw)*q.dn)*(1.-air)
 q.bank=(Math.cos(q.yaw)*q.dn-Math.sin(q.yaw)*q.dx)*(1.-air)
 q.distance=r2
 q.lift=Math.max(lift,0);q.run=run;q.air=air;q.beat=beat;q.sway=sway
}

function squirrel(q,b){
 const {phase:t,yaw,alert,run,beat}=q
 const pause=1.-run
 // Nose to the turf, alternating paw scrapes. Then sit with forepaws
 // tucked, a few small bites, and an occasional ear-level scan.
 const seated=ease(.50+2.47*Math.sin(.878*t+.12*q.site))
 const nibble=seated*(1-alert)*pause*ease(.47+1.17*Math.sin(3.11*t))
 const scratch=(1.-seated)*(1-alert)*pause*ease(.58+1.05*Math.cos(4.2*t))
 const watch=Math.max(alert,seated)*pause
 if(!q.retreat)q.activity=q.moving?'bound':watch>.5?'sit':'forage'
 const nuzzle=(.52+.31*Math.sin(t*7.43)+.14*Math.sin(14*t))*(1-watch)*pause
 const glances=(.53*Math.sin(1.29*t)*Math.sin(.59*t)*(1-nibble)+.17*scratch*Math.sin(5*t))*pause
 const up=.867*watch-.249*nuzzle+(1.-watch)*.016*Math.sin(4*t)-.042*nibble*Math.sin(t*22.3)
 const shock=Math.sin(beat)*run
 const shift=.025*Math.sin(beat-.5)*run
 b.actor(q.x,q.y,q.ground,yaw,q.size,q.tone,q.lift+.004,q.slope+q.sway,q.bank,q.presence)
 b.hinge(1,0,-.063,.078,0,up,0,0,shift)
 b.hinge(2,1,.064,.102,0,-.56*up-.33*nuzzle+.063*Math.sin(8*t)-nibble*(.21+.075*Math.sin(t*22.3)),glances,glances*.28)
 b.hinge(3,0,-.091,.091,0,.187+.811*run+.13*Math.sin(1.74*t)-.092*shock,.081*Math.cos(3.61*t),.144*Math.sin(2.06*t))
 b.hinge(4,3,-.168,.187,0,-.197+.44*run+.15*Math.sin(t*3.79)-.12*shock,.177*Math.sin(3.6*t),.11*Math.sin(3.47*t))
 for(let k=0;k<=1;k++){
  const sign=2*k-1
  b.hinge(5+k,0,-.067,.081,.042*sign,.69*Math.sin(beat+.7+sign*.25)*run)
  b.hinge(7+k,1,.051,.087,.026*sign,watch*.957+.727*Math.sin(beat+3.85+sign*.168)*run+
    .235*nuzzle+.37*sign*scratch*Math.sin(t*15.)+nibble*(.22+.061*Math.sin(t*22.3)),sign*.237*watch)
 }
}
function robin(q,b){
 const {phase:t,yaw,alert,run,air,beat}=q
 const scan=.73*Math.sin(t*2.46)*(.51+.45*Math.tanh(4.*Math.sin(t*2.47)))
 const bite=(1-alert)*(1.-run)*ease((Math.sin(2.83*t)-.61)/.26)*(.76+.24*Math.sin(18*t))
 const posture=-.947*bite-.16*air+.074*Math.sin(4.1*t)
 b.actor(q.x,q.y,q.ground,yaw,q.size,q.tone,q.lift+.005,q.slope+q.sway,q.bank)
 b.hinge(1,0,-.004,.065,0,posture)
 b.hinge(2,1,.036,.109,0,-.43*bite+.097*alert+.068*Math.sin(6.*t),scan*(1.-run),.11*scan)
 b.hinge(3,1,-.045,.078,0,.15*Math.sin(5.2*t)*(1.-air)+.065*air)
 for(let k=0;k<2;k++){
  const sign=2*k-1
  b.hinge(4+k,0,-.014,.066,.014*sign,-1.49*air-.47*Math.sin(beat)*run*(1-air))
  const hum=6+k*2
  const flex=air*(.93*Math.sin(beat)+.25)
  b.hinge(hum,1,.027,.101,.025*sign,-.094*air,-1.13*sign*(1.-air),-sign*flex,0,-.006*(1-air))
  b.hinge(hum+1,hum,.013,.095,.105*sign,-.007*(1-air),-.364*sign*(1-air),-sign*(air*(.424*Math.sin(beat-.98)-.083)+.22*(1-air)))
 }
}

function goose(q,pool,t){
 const time=q.phase+t
 const glance=.75*Math.sin(.51*time)*Math.sin(1.22*time)+.167*Math.cos(2.829*time)
 const dip=ease((Math.sin(.382*time)-.76)/.213)*ease((Math.cos(.166*time)+.52)*2.)
 const bob=.068*Math.cos(2.26*time)
 const roll=.025*Math.sin(time*2.43)
 pool.actor(q.x,q.y,q.level,q.yaw,q.size,1.,.004*Math.cos(time*2.74),-.031*dip+bob*.26,roll)
 pool.hinge(1,0,.207,.188,0,-.13-dip*.847+bob,.14*glance,-.084*glance)
 pool.hinge(2,1,.211,.354,0,.15-dip*.705-.37*bob,glance*.275,.043*glance)
 pool.hinge(3,2,.265,.557,0,-dip*.271-bob+.06*Math.sin(time*1.7),glance,.089*glance)
 pool.hinge(4,3,.336,.539,0,-q.cry*.137)
}
export class Neighbours{
 static async load(world,json){
  const [spec,layout]=await Promise.all([json('wild/spec'),json('wild/paths')])
  const [bird,fur,duck]=await Promise.all([spec.turdus,spec.sciurus,spec.branta].map(skinAsset))
  return new Neighbours(world,layout,bird,fur,duck)
 }
 constructor(world,data,bird,fur,duck){
  this.world=world
  this.squirrels=new SkinPool(world,fur,20,'Eastern grey squirrel')
  this.robins=new SkinPool(world,bird,20,'American robin')
  this.geese=new SkinPool(world,duck,6,'Canada goose')
  this.shade=new GroundShade(world,80)
  const prints=[]
  world.objects.metalOctober.traverse(o=>{
   const marks=o.userData.contacts
   if(marks?.length)prints.push(...marks)
  })
  // Small, fixed tyre and canvas contact patches supplement the real
  // cast shadow, which is also present in front of the sun-facing facades.
  if(prints.length){
   const feet=new GroundShade(world,prints.length)
   for(const p of prints)feet.place(...p)
   feet.send()
   feet.batch.frustumCulled=true
   feet.batch.computeBoundingSphere()
   this.staticFeet=feet
  }
  this.pools=[this.geese,this.squirrels,this.robins,this.shade]
  this.land=data.land.map((row,id)=>{
   const q=forager(row,id)
   return q.kind?q:inhabit(q,data.refuges[q.site])
  })
  this.residents=this.land.filter(q=>!q.kind)
  this.water=[]
  const sent=[0,0]
  for(const t of data.trails){
   const track=glide(t.points)
   const m=world.mirrors[t.pond]
   for(const [delay,size]of t.birds){
    const wake=m.material.uniforms.gliding.value[sent[t.pond]++]
    // Preserve the original Kane timing after retiring the first pair.
    const id=this.water.length,old=id+2
    this.water.push({id,track,delay,size,speed:t.speed,position:[0,0,0],start:t.phase,
      phase:old*5.037+.42,level:m.position.y,wake,cry:0,call:23.+old*2.1})
   }
  }
  this.active=[]
  this.areaX=10000;this.areaY=10000
  this.voices=3.48
  const light=world.env.sun
  this.sunX=-light.x/Math.max(.16,light.y)
  this.sunN=light.z/Math.max(.16,light.y)
  this.bearing=Math.atan2(this.sunN,this.sunX)
 }
 update(x,y,dt,t,sound){
  const winter=this.world.env.seasons
  if(winter?.items.pending)winter.items.returnIfClear()
  for(const q of this.residents)if(q.hidden||q.retreat)revisit(q,range(q.midX,q.midY,x,y))
  if(winter?.active)return
  if(range(this.areaX,this.areaY,x,y)>5*5){
   this.active.length=0
   for(const a of this.land){
    if(range(a.midX,a.midY,x,y)<53*53)this.active.push(a)
   }
   this.areaX=x;this.areaY=y
  }
  for(const item of this.pools)item.clear()
  this.voices-=dt
  for(const g of this.water){
   const s=g.start+t*g.speed+Math.sin(t*.27+g.start)*.207+g.delay
   const p=g.track.sample(s,g.position)
   g.x=p[0];g.y=p[1];g.yaw=p[2]
   g.wake.set(p[0],-p[1],Math.cos(p[2]),-Math.sin(p[2]))
   const d=range(x,y,g.x,g.y)
   g.cry=Math.max(0,g.cry-dt*1.94)
   g.call-=dt
   if(d>159*159)continue
   if(sound?.ready&&this.voices<=0&&g.call<=0&&d<29*29){
    if(sound.call('goose',g.x,g.y,g.level+.517,.721)){
     g.cry=1;g.call=33+Math.random()*27;this.voices=16+Math.random()*21
    }
   }
   goose(g,this.geese,t)
  }
  const shade=this.shade
  for(const a of this.active){
   if(a.hidden||range(a.midX,a.midY,x,y)>(a.kind?36*36:42*42))continue
   advance(a,x,y,dt,this.world,sound)
   if(a.hidden)continue
   if(a.kind)robin(a,this.robins)
   else squirrel(a,this.squirrels)
   if(a.distance>18*18)continue
   const r=a.kind?.138:.21
   const vis=ease((324-a.distance)/184)*(a.presence??1)
   const u=.086+a.lift
   const hX=this.sunX*u,hN=this.sunN*u
   const z=a.ground+hX*a.dx+hN*a.dn
   shade.place(a.x,a.y,a.ground,a.dx,a.dn,a.yaw,r,r*.58,.66*vis*Math.exp(-a.lift*11))
   shade.place(a.x+hX,a.y+hN,z,a.dx,a.dn,this.bearing,r*1.68,r*.82,.61*vis*Math.exp(-a.lift*4.9),1)
  }
  for(const item of this.pools)item.send()
 }
}

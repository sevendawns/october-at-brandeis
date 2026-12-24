// Platform-independent sampling for the walking camera. All times here are ms.
export const HOLD_MS=3000
export const NEUTRAL_MS=240
export const isShift=code=>code==='ShiftLeft'||code==='ShiftRight'
export class ShiftHold{
 constructor(lock){this.lock=lock;this.cancel()}
 cancel(){this.started=null}
 start(now){this.started??=now}
 tick(now,keys){
  if(this.started===null)return
  if(!(keys.ShiftLeft||keys.ShiftRight)){this.cancel();return}
  if(now-this.started>=HOLD_MS){this.cancel();this.lock()}
 }
}

// Physical positions follow the standard Gamepad mapping, including PlayStation.
export const Key=Object.freeze({
 accept:0,back:1,places:2,map:3,left:4,right:5,fast:7,hide:8,menu:9,hold:10,level:11,
 up:12,down:13,west:14,east:15
})
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
export const usable=p=>p&&p.connected!==false&&p.mapping==='standard'&&p.axes?.length>=4&&p.buttons?.length>=16
function empty(){return {x:0,y:0}}
function zero(o){o.x=o.y=0}
// Continue only an already engaged stick in nearly the same position.
// Never infer an action from an interval that we couldn't sample.
function matches(x,y,v){
 if(!x&&!y)return !v.x&&!v.y
 return x*v.x+y*v.y>0&&Math.hypot(x-v.x,y-v.y)<.15
}
// Hysteresis at the edge of a circular dead zone. Suppress small perpendicular
// motion on a long straight walk; a diagonal can never exceed the speed limit.
export function stick(x,y,dead,look,out){
 const length=Math.hypot(x,y)
 // Even on the return stroke the full configured radius must be silent.
 if(length<=((out.x||out.y)?dead:dead+.018)){zero(out);return}
 const a=clamp((length-dead)/(.985-dead),0,1)
 const mag=a*(look ? .18+.82*a : .68+.32*a)
 if(Math.abs(x)<.055*length)x=0
 if(Math.abs(y)<.055*length)y=0
 const scale=mag/Math.hypot(x,y)
 out.x=x*scale;out.y=y*scale
}
export class PadSample{
 constructor(){
  this.walk=empty();this.look=empty()
  this.zone=.19;this.reset()
 }
 reset(arming=NEUTRAL_MS){
  zero(this.walk);zero(this.look)
  this.arming=arming
  this.held=this.hit=0
  this.ready=false;this.since=null;this.last=null;this.skip=false
  this.direction=-1;this.repeatAt=0;this.navigate=-1
 }
 down(i){return !!(this.held&(1<<i))}
 pressed(i){return !!(this.hit&(1<<i))}
 get active(){return !!(this.held||this.walk.x||this.walk.y||this.look.x||this.look.y)}
 read(p,now,manual=false){
  const a=p.axes
  for(let i=0;i<4;i++)if(!Number.isFinite(a[i])||Math.abs(a[i])>1.01)return false
  const gap=this.last===null?0:now-this.last
  const x=this.walk.x,y=this.walk.y,u=this.look.x,v=this.look.y,held=this.held
  const resume=gap>450&&gap<=1500&&manual&&this.ready&&!this.skip&&
   (x||y||u||v)&&!(held&~(1<<Key.fast))
  // A sleeping tab / missed samples must never complete a hold action.
  this.skip=false
  if(gap>450||gap<0)this.reset()
  this.last=now
  stick(a[0],a[1],this.zone,false,this.walk)
  stick(a[2],a[3],this.zone+.025,true,this.look)
  let bits=0
  for(let i=0;i<16;i++){
   const b=p.buttons[i]
   if(!b||!Number.isFinite(b.value))return false
   if(b.pressed||b.value>(this.down(i) ? .32 : .56))bits|=1<<i
  }
  this.hit=bits&~this.held
  this.held=bits
  if(resume&&held===bits&&matches(x,y,this.walk)&&matches(u,v,this.look)){
   this.skip=true
   this.ready=true
   this.hit=0
   return true
  }
  if(!this.ready){
   if(this.active)this.since=null
   else{
    this.since??=now
    this.ready=now-this.since>=this.arming
    if(this.ready)this.arming=NEUTRAL_MS
   }
   this.hit=0
  }
  this.navigate=-1
  if(this.ready){
   // Only list navigation repeats. Toggles and confirmation are edge-triggered.
   const {x,y}=this.walk
   let dir=-1
   for(let i=12;i<=15;i++)if(this.down(i)){dir=i;break}
   if(dir<0&&Math.max(Math.abs(x),Math.abs(y))>(this.direction<0 ? .42 : .25))
    dir=Math.abs(y)>=Math.abs(x)?(y<0?12:13):(x<0?14:15)
   if(dir>=0&&(dir!==this.direction||now>=this.repeatAt)){
    this.navigate=dir
    this.repeatAt=now+(dir===this.direction?150:420)
   }
   this.direction=dir
  }
  return true
 }
}

// Ease into a turn, never coast after release. A long rendering frame doesn't
// become a jump in heading. No dynamic FOV, camera bank or pitch oscillation.
export class Turn{
 constructor(){this.rate=58;this.reset()}
 reset(){this.yaw=this.pitch=0;this.levelling=false;this.latched=false}
 step(s,look,elapsed,level){
  const dt=clamp(elapsed,0,.04),alpha=-Math.expm1(-12*dt)
  let {x,y}=look
  const old=s.pitch,az=s.az
  if(this.rate===0){
   if(Math.abs(x)<.21)this.latched=false
   if(!this.latched&&Math.abs(x)>.58){this.latched=true;s.az+=Math.sign(x)*30}
   x=0
  }
  if(level)this.levelling=true
  if(y)this.levelling=false
  this.yaw=x?this.yaw+(x*this.rate-this.yaw)*alpha:0
  this.pitch=y?this.pitch+(-y*(this.rate||50)*.62-this.pitch)*alpha:0
  s.az+=this.yaw*dt
  if(this.levelling){
   s.pitch*=Math.exp(-10*dt)
   if(Math.abs(s.pitch)<.06){s.pitch=0;this.levelling=false}
  }else if(this.pitch){
   // A prior mouse pose beyond these bounds may ease back, never snap.
   s.pitch=clamp(old+this.pitch*dt,Math.min(old,-68),Math.max(old,64))
  }
  return s.pitch!==old||s.az!==az
 }
}

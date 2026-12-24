// Room-scale displacement in local metres. Physics and cadence share a
// travelled distance. Head motion never feeds back into collision queries.
export const paces=Object.freeze({quiet:[1.4,3.57],walk:[2.08,4.85],cross:[2.65,5.95]})
export function preset(s,name){
 s.strideMode=Object.hasOwn(paces,name)?name:'walk'
 ;[s.pace,s.brisk]=paces[s.strideMode]
}
const pi=Math.PI,rad=pi/180
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function stopFeet(s){
 s.vel.set(0,0)
 s.settling=false
 s.rock=s.step=s.lastContact=s.energy=s.distanceStep=0
 s.eyeBase=null
 s.side=s.rise=0
}
function gait(s,metres,dt,step,scripted=false){
 const v=metres/dt
 s.distanceStep=metres
 if(metres>.00001&&v<9){
  const fraction=clamp((v-1.45)/3.4,0,1)
  const stride=.758+.791*fraction
  const prev=s.step
  s.step+=metres/stride*pi
  if(Math.floor((prev+.45*pi)/pi)<Math.floor((s.step+.45*pi)/pi)&&v>.14){
   const side=((Math.floor(s.step/pi+.45)&1)*2-1)
   step?.(s.x,s.y,s.sole,side,v,scripted)
   s.lastContact++
  }
 }
 const gain=clamp((v-.025)/1.58,0,1)*(1+.29*clamp((v-2.)/3,0,1))
 s.energy+=(gain-s.energy)*(1-Math.exp(-(gain>s.energy?11:19)*dt))
}
// Delegated tours use their recorded camera, including their stair easing.
export function passFeet(s,x,y,dt,step){
 const d=Math.hypot(s.x-x,s.y-y)
 gait(s,d,dt,step,true)
}
export function advance(s,world,cam,orient,dt,step){
 const k=s.keys,pad=s.pad
 const analog=pad&&!(k.KeyW||k.KeyA||k.KeyS||k.KeyD)
 // A delayed controller poll describes the current stick, not the full
 // interval since the last frame. Don't catch up in a single large stride.
 if(analog&&pad.comfortable)dt=Math.min(dt,.05)
 const fw=analog?pad.forward:(+!!k.KeyW)-(+!!k.KeyS)
 const right=analog?pad.right:(+!!k.KeyD)-(+!!k.KeyA)
 const base=s.briskHeld||k.ShiftLeft||k.ShiftRight||pad?.fast?s.brisk:s.pace
 const scale=!analog&&fw&&right?base*Math.SQRT1_2:base
 // Heading interpolation also needs the requested *partial* speed.
 const speed=analog?base*Math.hypot(fw,right):base
 const vx=right*scale,vy=fw*scale
 const yaw=s.az*rad,sn=Math.sin(yaw),cs=Math.cos(yaw)
 // Interpolating two velocity vectors cuts the corner through the inside
 // of the speed circle. Steer the heading separately at a constant gait.
 // Release, a standing start and an intentional reversal still brake/ramp.
 const vel=s.vel,v0=Math.hypot(vel.x,vel.y)
 const dot=vel.x*vx+vel.y*vy,cross=vel.y*vx-vel.x*vy
 const steer=(fw||right)&&v0>.001&&Math.abs(cross)>1e-6&&dot>=-.5*v0*speed
 const slope=(!fw&&!right)?20:!steer&&dot<0?17:12.6
 const blend=-Math.expm1(-slope*dt)
 let dx,dy,arc,turn,heading
 if(steer){
  heading=Math.atan2(vel.x,vel.y)
  turn=Math.atan2(cross,dot)
  const angle=heading+turn*blend,v1=v0+(speed-v0)*blend
  arc=Math.max(v0,speed)*dt
  vel.set(Math.sin(angle)*v1,Math.cos(angle)*v1)
 }else{
  const across=vx*dt+(vel.x-vx)*(blend/slope)
  const forward=vy*dt+(vel.y-vy)*(blend/slope)
  vel.x+=(vx-vel.x)*blend
  vel.y+=(vy-vel.y)*blend
  dx=cs*across+sn*forward;dy=-sn*across+cs*forward
  arc=Math.hypot(dx,dy)
 }
 const still=vel.lengthSq()<.00002&&!fw&&!right
 if(still&&!s.settling){vel.set(0,0);s.distanceStep=0;return}
 if(still)vel.set(0,0)
 let x=s.x,y=s.y,sole=s.sole
 const steps=Math.ceil(arc/.055)
 let d=0,travel=0
 if(!still)for(let i=0;i<steps;i++){
  let ux,uy
  if(steer){
   // Sample along a curved step, including long frames. Integrate the
   // scalar speed exactly. Keep every collision query below 5.5 cm.
   const t=(i+1)*dt/steps
   const at=speed*t-(v0-speed)*Math.expm1(-slope*t)/slope
   const angle=yaw+heading-turn*Math.expm1(-slope*(t-.5*dt/steps))
   ux=Math.sin(angle)*(at-travel);uy=Math.cos(angle)*(at-travel)
   travel=at
  }else{ux=dx/steps;uy=dy/steps}
  const [u,v]=world.stride(x,y,ux,uy,sole)
  d+=Math.hypot(u-x,v-y);x=u;y=v
  sole=world.get(x,y,sole)
 }
 s.x=x;s.y=y;s.sole=sole
 gait(s,d,dt,step)
 const target=sole+s.eye
 if(s.eyeBase==null)s.eyeBase=cam.position.y
 s.eyeBase+=(target-s.eyeBase)*-Math.expm1(-17.4*dt)
 const a=s.bob&&!pad?.comfortable?s.energy:0
 // Two vertical heel strikes per lateral weight transfer. No tilt when
 // blocked. The eye stays safely inside the 31 cm collision radius.
 const sway=-Math.cos(s.step)*a
 const spring=-Math.expm1(-28*dt)
 s.side+=(.013*sway-s.side)*spring
 s.rise+=(.021*Math.cos(2*s.step)*a-s.rise)*spring
 s.rock+=(.00123*sway-s.rock)*spring
 s.settling=!(still&&Math.abs(target-s.eyeBase)<.0001&&s.energy<.002)
 if(!s.settling){s.eyeBase=null;s.rise=s.side=s.rock=0}
 cam.position.set(x+cs*s.side,(s.eyeBase??target)+s.rise,-y+sn*s.side)
 orient()
}

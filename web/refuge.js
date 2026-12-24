// Local survey metres. Keep the pond, the three sanctuaries, their
// approaches and the bordering field free for the memorial.
export const chapelGrounds=Object.freeze([-96,-100,82,94])
export function quiet(x,y,margin=0){
 const [w,s,e,n]=chapelGrounds
 return x>=w-margin&&x<=e+margin&&y>=s-margin&&y<=n+margin
}

// An encounter belongs to the home clearing, irrespective of gaze, clock
// or rendering. Entering a different clearing doesn't revive this one.
export const leaveDistance=76,returnDistance=39
const tau=2*Math.PI
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function inhabit(q,lanes){
 if(!lanes||lanes.length<2)throw Error('缺少林下通道 '+q.seed)
 q.lanes=lanes
 q.startle=3.92+(q.seed%17)*.053
 q.away=q.hidden=false
 q.retreat=null;q.presence=1
 q.rest+=4.6
 q.visits=0
 return q
}
export function revisit(q,r2){
 // A camera cut can move the eye out of the active set mid-flight.
 // Finish that departure even when the home is still inside the exit radius.
 if(q.retreat&&r2>42*42){
  q.retreat=null;q.moving=false;q.hidden=true;q.presence=0;q.activity='hidden'
 }
 if(r2>leaveDistance**2){
  q.hidden=q.away=true
  q.retreat=null
  return
 }
 if(q.away&&r2<=returnDistance**2){
  q.visits++
  q.away=q.hidden=q.moving=false
  q.t=1-Math.round(q.t)
  q.x=q.a+(q.c-q.a)*q.t;q.y=q.b+(q.d-q.b)*q.t
  q.yaw=q.face=q.direction+q.t*Math.PI
  q.rest=5.7+(q.seed%29)*.135
  q.alert=q.prox=q.lift=q.run=0;q.presence=1
 }
}
function start(q,x,y){
 const lanes=q.lanes[Math.round(q.t*(q.lanes.length-1))]
 let dx=q.x-x,dy=q.y-y
 const gap=Math.hypot(dx,dy)
 if(gap<.001){dx=Math.cos(q.yaw);dy=Math.sin(q.yaw)}
 else{dx/=gap;dy/=gap}
 let best=-Infinity,goal
 for(const [a,b,cover] of lanes){
  const u=a-q.x,v=b-q.y
  const length=Math.hypot(u,v),dot=(u*dx+v*dy)/length
  const score=dot+.145*cover+.022*length
  if(score>best&&dot>0){best=score;goal={u,v,length}}
 }
 // The authoring check encloses every lateral offset and approach.
 if(!goal)throw Error('没有背离来人的安全方向')
 const {u,v,length}=goal
 const angle=Math.atan2(v,u)-q.yaw
 const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
 q.retreat={x:q.x,y:q.y,u,v,length,turn,yaw:q.yaw,elapsed:0,
  pivot:.055+.096*Math.abs(turn)/Math.PI,seconds:.119+length/5.65,
  hops:Math.max(4,Math.round(length/.84)),lift:q.lift||0}
 q.moving=true;q.flying=false;q.alert=1
}
export function escape(q,x,y,dt,r2){
 if(!q.retreat){
  if(r2>=q.startle*q.startle)return false
  start(q,x,y)
 }
 const p=q.retreat
 p.elapsed+=dt
 const a=Math.max(0,(p.elapsed-p.pivot)/p.seconds)
 if(a>=1){
  q.retreat=null;q.moving=false;q.hidden=true;q.presence=0
  q.activity='hidden'
  return true
 }
 q.activity='flee'
 const stride=a*a/(.148+.852*a)
 const strength=smooth(p.elapsed/.15)
 q.run=strength
 q.yaw=p.yaw+p.turn*smooth(p.elapsed/(p.pivot+.026))
 q.x=p.x+p.u*stride;q.y=p.y+p.v*stride
 q.beat=stride*p.hops*tau
 q.lift=p.lift*(1-strength)+.107*strength*Math.abs(Math.sin(q.beat*.5))**1.58
 q.sway=.24*strength*Math.sin(q.beat+.23)
 // A short, coat-anchored coverage transition at the distant end of
 // the run. Never scale the animal or bury it in the terrain.
 q.presence=smooth(p.length*(1-stride)/2.31)
 return true
}

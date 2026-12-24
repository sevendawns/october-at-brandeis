import {english,text as ui} from './locale.js'
import {PadSample,Turn,Key,usable} from './walk-input.js'
const get=id=>document.getElementById(id)
const visible=el=>!el.disabled&&el.getClientRects().length>0
const aim=node=>{
 if(!node)return
 node.focus({preventScroll:true})
 node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
}
const status={
 none:'轻按手柄任意键连接',
 unavailable:'此浏览器暂时无法读取手柄',
 unmapped:'未识别布局，请切换到标准手柄模式',
 idle:'请松开按键，让摇杆回中',
 ready:'手柄已就绪',
 lost:'手柄已断开，可继续使用键鼠'
}
const announce={
 idle:'松开按键，让摇杆回中',
 lost:'手柄已断开 · 可继续使用键鼠',
 ready:'手柄就绪 · 菜单键查看操作'
}
const legend={
 standard:['RT','L3','LB','Y','X','☰','A','B','RB'],
 sony:['R2','L3','L1','△','□','Options','×','○','R1']
}
const navigation=new Set(['walk','places','prefs','atlas'])
const panels=[[Key.map,'atlasOpen'],[Key.places,'locate'],[Key.menu,'settings']]
const previous=(index,n,d)=>index<0?(d<0?n-1:0):(index+d+n)%n

// Use the existing controls, atlas, speed settings and collision solver.
// A gamepad never dispatches keyboard events or a global synthetic click.
export class CampusPad{
 constructor(host){
  Object.assign(this,host)
  this.axes=this.state.pad={right:0,forward:0,fast:false,comfortable:false}
  this.sample=new PadSample()
  this.turn=new Turn()
  this.active=false;this.slot=null;this.checkAt=0;this.inFocus=document.hasFocus()
  this.mode='walk';this.condition=''
  this.meter=get('padMeter')
  this.meterAt=0
  const tour=get('go')
  new MutationObserver(()=>{get('padTour').textContent=tour.textContent})
   .observe(tour,{subtree:true,childList:true,characterData:true})
  this.padLock=false
  const update=()=>{
   this.sample.zone=Number(get('padZone').value)
   this.turn.rate=Number(get('padRate').value)
   this.turn.reset()
   try{localStorage.setItem('walk.gamepad.v1',JSON.stringify([this.sample.zone,this.turn.rate]))}catch{}
  }
  const rate=get('padRate'),zone=get('padZone')
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)rate.value='36'
  try{
   const v=JSON.parse(localStorage.getItem('walk.gamepad.v1'))
   for(const [k,n] of [[zone,v?.[0]],[rate,v?.[1]]])
    if([...k.options].some(o=>o.value===String(n)))k.value=n
  }catch{}
  zone.onchange=rate.onchange=update
  this.sample.zone=Number(zone.value);this.turn.rate=Number(rate.value)
  this.report('none')
  window.addEventListener('gamepadconnected',()=>{this.checkAt=0})
  window.addEventListener('gamepaddisconnected',e=>{
   if(e.gamepad.index===this.slot)this.disconnect()
   this.checkAt=0
  })
  window.addEventListener('focus',()=>{this.inFocus=true;this.checkAt=0})
  window.addEventListener('blur',()=>{this.inFocus=false;this.sleep()})
  window.addEventListener('pagehide',()=>this.sleep())
  window.addEventListener('pageshow',()=>{this.inFocus=document.hasFocus();this.checkAt=0})
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden)this.sleep()
   else{this.inFocus=document.hasFocus();this.checkAt=0}
  })
  // A key or mouse click can coincide with a stick release between polls.
  // Clear the last analog sample and require neutral before taking over again.
  const direct=()=>{if(this.active){this.release();this.device(false)}}
  window.addEventListener('keydown',direct,true)
  window.addEventListener('pointerdown',direct,true)
  window.addEventListener('pointermove',e=>{if(e.buttons||document.pointerLockElement)direct()},true)
 }
 report(kind){
  if(this.condition===kind)return
  this.condition=kind
  get('padStatus').textContent=ui(status[kind])
  this.meter.hidden=this.slot===null
  if(kind==='unmapped')this.note(status[kind],4400)
 }
 monitor(p,now){
  if(!get('padConfig').open||get('prefs').hidden||now<this.meterAt)return
  this.meterAt=now+55
  const a=p.axes
  for(const [i,el] of Array.from(this.meter.children).entries()){
   const x=a[2*i],y=a[2*i+1]
   const zone=this.sample.zone+(i ? .025 : 0)
   el.style.setProperty('--ring',Math.round(zone*100)+'%')
   el.firstElementChild.style.transform='translate('+Math.round(x*19)+'px,'+Math.round(y*19)+'px)'
   const v=Math.round(Math.min(1,Math.hypot(x,y))*100)+'%'
   if(el.lastElementChild.textContent!==v)el.lastElementChild.textContent=v
  }
 }
 note(text,duration=2450){
  const el=get('padNotice')
  clearTimeout(this.timer)
  el.hidden=!text
  el.textContent=ui(text)
  if(text)this.timer=setTimeout(()=>{el.hidden=true},duration)
 }
 mapHelp(){
  const [, ,l,,places,,a,b,r]=this.names||legend.standard
  get('atlasHelp').textContent=!this.active?ui('拖动平移　滚轮缩放　点击地标前往'):english
   ?'D-pad to select　'+a+' travel　Right stick to pan　'+l+' / '+r+' zoom　'+b+' back'
   :'上下选地标　'+a+' 确认　右摇杆平移　'+l+' / '+r+' 缩放　'+b+' 返回'
  get('pinMini').querySelector('kbd').textContent=this.active?places:'N'
 }
 device(on){
  if(on===this.active)return
  this.active=on
  this.axes.comfortable=on
  document.body.classList.toggle('usingPad',on)
  this.mapHelp()
  if(on){
   if(document.pointerLockElement)document.exitPointerLock()
   if(!this.sample.pressed(Key.right)&&!this.sound.off&&this.sound.ctx?.state!=='running'){
    if(navigator.userActivation?.hasBeenActive)this.sound.enable()
    else this.note('轻点一次画面或按空格，即可开启声音',5400)
   }
  }else{
   this.turn.reset()
   this.adapter?.reset?.()
   this.note('')
  }
 }
 zero(){
  this.axes.forward=this.axes.right=0
  this.axes.fast=false
 }
 // Drop all analog velocities, pending confirmations and directional repeats.
 // Do not let a reconnected device inherit the last held trigger or button.
 release(stopWalk=false,arming){
  this.zero()
  this.sample.reset(arming)
  this.turn.reset()
  this.adapter?.reset?.()
  if(this.active){
   this.state.vel.set(0,0)
   this.state.distanceStep=0
  }
  if(stopWalk){
   if(this.active||this.autoByPad)this.interrupt()
   if(this.padLock)this.setLock(false)
   this.padLock=false
  }
 }
 interrupt(){
  this.stop()
  this.adapter?.manual?.()
  this.autoByPad=false
 }
 sleep(){
  this.release(true)
  this.state.keys={};this.state.vel.set(0,0)
  this.hold.cancel()
  this.note('')
 }
 disconnect(){
  const used=this.active
  this.release(true)
  this.slot=null;this.identity=null
  this.device(false)
  this.report('lost')
  if(used)this.note(announce.lost,3800)
 }
 context(){
  const custom=this.adapter?.context?.()
  if(custom)return custom
  if(this.state.cinema||this.state.flying)return 'locked'
  if(this.atlas.open)return 'atlas'
  if(!get('prefs').hidden)return 'prefs'
  if(!get('places').hidden)return 'places'
  return 'walk'
 }
 poll(now,dt){
  if(!this.state.ready||document.hidden||!this.inFocus||now<this.checkAt)return
  let pads
  try{pads=navigator.getGamepads?.()}catch{}
  const p=this.slot===null?Array.prototype.find.call(pads||[],usable):pads?.[this.slot]
  if(!usable(p)||(this.slot!==null&&p.id!==this.identity)){
   if(this.slot!==null)this.disconnect()
   else if(!pads)this.report('unavailable')
   else if(Array.prototype.some.call(pads,p=>p?.connected))this.report('unmapped')
   else if(this.condition!=='lost')this.report('none')
   this.checkAt=now+450
   return
  }
  if(this.slot===null){
   this.slot=p.index;this.identity=p.id
   this.names=/054c|dualshock|dualsense|playstation|sony/i.test(p.id)?legend.sony:legend.standard
   get('padTips').querySelectorAll('b').forEach((el,i)=>el.textContent=this.names[i])
   this.release()
   this.report('idle')
   this.note(announce.idle)
  }
  const mode=this.context(),input=this.sample
  if(mode!==this.mode){
   // Within an uninterrupted menu visit only a brief release is needed.
   // Reconnects, jumps and transitions into or out of a cutscene use the full gate.
   const brief=input.ready&&navigation.has(mode)&&navigation.has(this.mode)
   this.release(false,brief?55:undefined)
   this.mode=mode
   document.body.dataset.padMode=mode
   if(mode!=='walk'){
    this.hold.cancel()
    if(this.active)this.interrupt()
   }
  }
  if(mode==='locked')return
  const wasReady=input.ready
  const manual=this.active&&mode==='walk'&&!this.state.playing&&!this.adapter?.following?.()
  if(!input.read(p,now,manual)){this.disconnect();return}
  if(input.skip){
   // Hold this frame still, then follow the next fresh sample. Preserve a
   // snapped turn's latch so one continuous push cannot turn twice.
   this.zero()
   this.state.vel.set(0,0)
   this.turn.yaw=this.turn.pitch=0
   this.turn.levelling=false
   return
  }
  if(mode==='prefs')this.monitor(p,now)
  if(!input.ready){
   if(wasReady){
    // The same controller is present after a slow streaming frame. Cancel
    // raw motion and holds, but don't turn a missed poll into a disconnect.
    const moving=input.active
    this.release()
    if(moving)this.note(announce.idle)
   }
   this.report('idle')
   if(input.active&&mode==='walk'&&get('padNotice').hidden)this.note(announce.idle)
   return
  }
  if(!wasReady){
   if(mode==='walk'&&this.condition==='idle'&&get('padNotice').textContent===ui(announce.idle))this.note(announce.ready)
   this.report('ready')
  }
  if(input.active)this.device(true)
  if(!this.active)return
  if(mode==='walk')this.walk(input,dt)
  else if(mode==='atlas')this.map(input,dt)
  else if(mode==='places'||mode==='prefs')this.menu(input,mode)
  else this.adapter?.frame?.(mode,input,now)
 }
 walk(p,dt){
  const s=this.state
  this.zero()
  if(p.pressed(Key.hide)){this.clean(!s.clean);return}
  if(p.pressed(Key.back)){
   this.interrupt()
   if(s.clean)this.clean(false)
   else if(document.pointerLockElement)document.exitPointerLock()
   return
  }
  for(const [key,id] of panels){
   if(p.pressed(key)){
    this.interrupt()
    this.state.keys={};this.hold.cancel();s.vel.set(0,0)
    this.turn.reset()
    if(s.clean)this.clean(false)
    get(id).click()
    if(id!=='atlasOpen')this.focusFirst(get(id).getAttribute('aria-controls'))
    return
   }
  }
  if(p.pressed(Key.left)){
   get('go').click()
   this.autoByPad=s.playing||!!this.adapter?.following?.()
   this.turn.reset()
   return
  }
  if(p.pressed(Key.right)){
   if(!navigator.userActivation?.hasBeenActive&&this.sound.ctx?.state!=='running')
    this.note('轻点一次画面或按空格，即可开启声音',5400)
   else get('audioKey').click()
  }
  if(p.pressed(Key.hold)){
   this.setLock(!s.briskHeld)
   this.padLock=s.briskHeld
  }
  const moving=p.walk.x||p.walk.y
  const looking=p.look.x||p.look.y||p.pressed(Key.level)
  if((moving||looking)&&(s.playing||this.adapter?.following?.()))this.interrupt()
  this.axes.forward=-p.walk.y;this.axes.right=p.walk.x
  this.axes.fast=p.down(Key.fast)
  if(!s.playing&&!this.adapter?.following?.()&&this.turn.step(s,p.look,dt,p.pressed(Key.level)))this.orient()
 }
 focusFirst(panel){
  const box=get(panel)
  const first=panel==='places'?box.querySelector('[data-destination="'+this.state.index+'"]:enabled'):null
  aim(first||this.items(panel)[0])
 }
 items(panel){
  if(panel==='atlas')return this.atlas.matches.map(q=>q.row).filter(visible)
  return [...get(panel).querySelectorAll('button,select,input,summary')].filter(visible)
 }
 navigate(p,panel){
  if(p.navigate<0&&!p.pressed(Key.accept))return
  const rows=this.items(panel)
  if(!rows.length)return
  const dir=p.navigate
  const i=rows.indexOf(document.activeElement)
  if(dir===Key.up||dir===Key.down||i===-1){
   aim(rows[previous(i,rows.length,dir===Key.up?-1:1)])
   return
  }
  const row=rows[i],delta=dir===Key.west?-1:dir===Key.east?1:0
  if(row.tagName==='SELECT'){
   if(!delta&&!p.pressed(Key.accept))return
   row.selectedIndex=previous(row.selectedIndex,row.length,delta||1)
   row.dispatchEvent(new Event('change',{bubbles:true}))
  }else if(row.type==='range'){
   if(!delta)return
   row.value=Number(row.value)+5*delta
   row.dispatchEvent(new Event('input',{bubbles:true}))
  }else if(p.pressed(Key.accept)||delta&&row.type==='checkbox'){
   if(row.id==='fullscreen'&&!navigator.userActivation?.isActive){
    this.note('浏览器全屏请按 F 或点击全屏')
    return
   }
   if(delta&&row.checked===(delta>0))return
   row.click()
   if(row.id==='brisk')this.padLock=this.state.briskHeld
  }
 }
 menu(p,mode){
  if(p.pressed(Key.back)||p.pressed(mode==='prefs'?Key.menu:Key.places)){
   get(mode).hidden=true
   get(mode==='prefs'?'settings':'locate').focus({preventScroll:true})
   return
  }
  this.navigate(p,mode)
 }
 map(p,dt){
  const a=this.atlas
  if(p.pressed(Key.back)||p.pressed(Key.map)){a.close();return}
  if(p.pressed(Key.left))a.zoom(1/1.55)
  if(p.pressed(Key.right))a.zoom(1.55)
  if(p.pressed(Key.places))a.pin()
  if(p.pressed(Key.west)){a.center();return}
  if(p.pressed(Key.east)){a.overview();return}
  const {x,y}=p.look
  if(x||y){
   const d=Math.min(.04,dt)*Math.min(750,a.w*.75)/a.s
   a.follow=false;a.x+=x*d;a.y-=y*d;a.layout()
  }
  this.navigate(p,'atlas')
 }
}

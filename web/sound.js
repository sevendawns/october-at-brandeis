import {english,text as ui} from './locale.js'
import {VisitMusic} from './visit_music.js'
import {quiet} from './refuge.js'
// All times belong to the listener's visit. No microphone, geolocation,
// external streams or authoring assets are used by the browser.
const elem=id=>document.getElementById(id)
const sat=x=>Math.max(0,Math.min(1,x))
const RAD=Math.PI/180
const root='assets/sound/'
const sounds=['shoe','wind','rustling','pond','bell','murmur']
const surfaces=['grass','paving','grit','duff','field','step']
function bed(p,smoothing,when,v){
 if(p && Number.isFinite(v))p.setTargetAtTime(v,when,smoothing)
}
function vec(p,prefix,t,x,y,z,s=.036){
 bed(p[prefix+'X'],s,t,x);bed(p[prefix+'Y'],s,t,y);bed(p[prefix+'Z'],s,t,z)
}
function nearest(route,x,y){
 let best=Infinity,east=0,north=0
 for(let i=1;i<route.length;i++){
  const [a,b]=route[i-1],[c,d]=route[i]
  const dx=c-a,dy=d-b
  const f=sat(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1))
  const u=a+f*dx,v=b+f*dy,range=(u-x)*(u-x)+(v-y)*(v-y)
  if(range<best){best=range;east=u;north=v}
 }
 return [east,north,Math.sqrt(best)]
}
export function hourAt(seconds,night=false){
 const p=Math.floor(seconds/3600),origin=night?18:16
 return {hour:(origin+p)%24,count:(origin+p-1)%12+1,visitHour:p}
}
export class OctoberSound{
 constructor(world,state,locations){
  this.world=world;this.state=state;this.off=false;this.ready=false
  this.buffers={};this.loops={};this.lastFoot=-1;this.hour=-1;this.activity=0;this.clockStarted=0
  this.night=false;this.inFlight={};this.tails=new Set()
  this.loadToken=0;this.phases=[0,0];this.chimed=[-1,-1]
  this.stats={snow:[0,0],fail:[],stepCount:0,bellCount:0,calls:0,materials:[0,0,0,0,0,0],resumes:0}
  this.sources=locations.filter(([n])=>[
    'Usdan Student Center','Usdan · Courtyard','Shapiro Campus Center','Goldfarb Library',
    'Sherman Dining Hall','Chum’s','The Village','Mandel Quad','Slosberg Music Center',
    'Ridgewood Commons','North Quad','Red Square','Squire Bridge','Carl J. Shapiro Science Center',
    'Ziv Quad','Faculty Club · Garden','Gosman Sports and Convocation Center','Massell Quad',
    'East Quad · Lower Court','Rose Art Museum'
   ].includes(n)).map(([title,x,y,az])=>[x+4*Math.sin(az*RAD),y+4*Math.cos(az*RAD),title])
  this.waters=world.cfg.collision.filter(s=>s.id==='pond'||s.id==='massell').map(s=>s.polys[0][0])
  this.setup()
 }
 prepare(){
  // The browser can spend tens of ms opening the output device. Prepare
  // a silent context while shaders compile. No media, graph or transport
  // is started until a real visit. Gesture-only browsers use build().
  if(!document.hidden&&!this.ctx&&!this.prepared&&!this.off){
   try{
    const pending=this.prepared=new AudioContext({latencyHint:'interactive'})
    if(pending.state==='running')pending.suspend().catch(()=>{})
   }catch{}
  }
 }
 setup(){
  this.note=elem('audioNote').textContent
  const button=this.button=elem('audioKey')
  const engage=e=>{
   if(!e.isTrusted||!this.state.ready||this.off||e.target.closest?.('#audioKey'))return
   if(e.type==='keydown'&&(e.repeat||!['KeyW','KeyA','KeyS','KeyD','KeyT','KeyR','KeyL','Enter','Space'].includes(e.code)))return
   if(!this.ctx||this.ctx.state!=='running')this.enable()
  }
  window.addEventListener('keydown',engage,{capture:true})
  window.addEventListener('pointerdown',engage,{capture:true})
  document.addEventListener('visibilitychange',()=>{
   if(!this.ctx)return
   if(document.hidden)this.pause()
   else if(!this.off)this.enable()
  })
  window.addEventListener('pagehide',()=>this.pause())
  window.addEventListener('pageshow',()=>{if(this.ctx&&!this.off)this.enable()})
  button.onclick=()=>{
   if(this.failed){
    this.off=false;this.failed=false
    if(this.ctx&&this.ready)this.loadBank()
    if(this.music?.error)this.music.load()
    elem('audioNote').textContent=this.note
    this.enable()
   }else if(!this.ctx||this.off||this.ctx.state!=='running'){this.off=false;this.enable()}
   else{this.off=true;this.pause()}
  }
  for(const id of ['bgm','ambience','feet']){
   const slider=elem(id)
   slider.oninput=()=>{
    slider.nextElementSibling.textContent=slider.value
    this.levels()
   }
   slider.oninput()
  }
  elem('bells').onchange=()=>this.levels()
  this.indicate()
 }
 indicate(){
  const listening=!this.off&&this.ctx?.state==='running'
  const caption=ui(this.failed?'重试声音':listening?'静音':'打开声音')
  this.button.setAttribute('aria-label',caption)
  this.button.setAttribute('aria-pressed',String(listening))
  this.button.title=caption+(english?' · Adjust music and ambience in Settings':' · 在设置中调节配乐和环境声')
 }
 gain(parent,level=0){
  const g=this.ctx.createGain()
  g.gain.value=level;g.connect(parent)
  return g
 }
 levels(){
  if(!this.ctx)return
  const now=this.ctx.currentTime
  const value=id=>(Number(elem(id).value)*.01)**1.36
  bed(this.score.gain,.13,now,.81*value('bgm'))
  bed(this.atmos.gain,.1,now,1.22*value('ambience'))
  bed(this.steps.gain,.055,now,1.12*value('feet'))
  bed(this.chimes.gain,.13,now,elem('bells').checked?1:0)
 }
 pause(){
  if(!this.ctx)return
  this.player.pause()
  this.ctx.suspend().catch(()=>{})
  this.indicate()
 }
 enable(){
  if(this.off||document.hidden||this.starting)return
  try{
   if(!this.ctx)this.build()
   this.starting=true
   const resume=this.ctx.resume()
   if(this.ready&&!this.buffers[this.night?'crust':'calls'])this.loadBank()
   const play=this.player.resume()
   Promise.allSettled([resume,play]).then(r=>{
    this.starting=false
    if(this.off||document.hidden){this.pause();return}
    for(const v of r)if(v.status==='rejected'&&v.reason?.name!=='AbortError')this.error(v.reason,'activate')
    this.indicate()
    this.stats.resumes++
   })
  }catch(e){
   this.error(e,'audio')
   this.off=true;this.indicate()
  }
 }
 error(e,where){
  this.failed=true;this.indicate()
  this.stats.fail.push([where,String(e)])
  console.warn('Local sound',where,e)
  const label=elem('audioNote')
  label.textContent=ui('部分声音未能载入，可点击声音按钮重试')
 }
 build(){
  const ready=this.prepared
  this.prepared=null
  const c=this.ctx=ready&&ready.state!=='closed'?ready:new AudioContext({latencyHint:'interactive'})
  const limiter=c.createDynamicsCompressor()
  limiter.threshold.value=-7;limiter.knee.value=8;limiter.ratio.value=6
  limiter.attack.value=.004;limiter.release.value=.17
  this.output=this.gain(c.destination,.93)
  limiter.connect(this.output)
  this.score=this.gain(limiter);this.atmos=this.gain(limiter);this.steps=this.gain(limiter)
  this.chimes=this.gain(this.atmos)
  this.levels()
  this.player=new VisitMusic(this)
  c.onstatechange=()=>this.indicate()
  this.loadBank()
 }
 get music(){return this.player?.active.audio}
 get deck(){return this.player?.active.source}
 async loadVoice(id){
  if(this.buffers[id])return
  if(this.inFlight[id])return this.inFlight[id]
  return this.inFlight[id]=(async()=>{
   try{
    const f=await fetch(root+id+'.ogg')
    if(!f.ok)throw Error(id+' '+f.status)
    const b=await this.ctx.decodeAudioData(await f.arrayBuffer())
    this.buffers[id]=b
    if(id==='wind')this.loop('wind','wind',0,1,false)
    if(id==='rustling'){
     this.loop('near','rustling',1,.964,true)
     this.loop('far','rustling',8.2,1.029,true)
    }
    if(id==='murmur')this.loop('voices','murmur',5,.988,true)
    if(id==='pond')this.loop('water','pond',3.7,1,true)
   }catch(e){this.error(e,id)}
   finally{delete this.inFlight[id]}
  })()
 }
 async loadBank(){
  const token=++this.loadToken
  this.ready=false
  const task=this.loading=Promise.all([...sounds,this.night?'crust':'calls'].map(id=>this.loadVoice(id)))
  try{
   if(!this.surface){
    const file=await fetch('assets/atlas/step.gz')
    if(!file.ok)throw Error('step map '+file.status)
    const stream=file.body.pipeThrough(new DecompressionStream('gzip'))
    const data=new Uint8Array(await new Response(stream).arrayBuffer())
    if(data.length!==2400*2176)throw Error('step grid dimensions')
    if(token===this.loadToken)this.surface=data
   }
  }catch(e){this.error(e,'step grid')}
  await task
  if(token===this.loadToken)this.ready=true
 }
 anticipate(night){
  if(!this.ctx||this.off||document.hidden)return
  this.player.track(night)
  this.loadVoice(night?'crust':'calls')
 }
 season(on){
  if(on===this.night)return
  const t=this.ctx?.currentTime||0
  const old=Number(this.night)
  this.phases[old]+=t-this.clockStarted
  this.clockStarted=t
  this.night=on
  this.hour=this.chimed[+on]
  this.next=0
  if(!this.failed)elem('audioNote').textContent=this.note
  const title=on?'雪落在窗外':'沿西岸回去'
  elem('musicTitle').textContent=ui('《'+title+'》')
  document.querySelector('.song i').textContent=title
  document.querySelector('.song span').textContent=on?'SNOW BEYOND THE GLASS':'THE WEST STEPS'
  if(!this.ctx)return
  for(const voice of this.tails){
   const {src,g}=voice
   bed(g.gain,.012,t,0)
   try{src.stop(t+.062)}catch{}
  }
  this.player.change(on)
  // Leave an explicitly muted or backgrounded visit quiet. Defer
  // decoding the additional bank until it will actually be played.
  if(!this.off&&!document.hidden)this.loadBank()
 }
 spatial(parent,full=false){
  const p=this.ctx.createPanner()
  p.panningModel=full?'HRTF':'equalpower'
  p.distanceModel='inverse';p.refDistance=1;p.rolloffFactor=0
  p.connect(parent)
  return p
 }
 loop(id,asset,offset,rate,field){
  const c=this.ctx,src=c.createBufferSource(),g=this.gain(this.atmos)
  const lp=c.createBiquadFilter()
  lp.type='lowpass';lp.frequency.value=10800;lp.Q.value=-2
  src.buffer=this.buffers[asset];src.loop=true;src.playbackRate.value=rate
  src.connect(lp)
  const p=field?this.spatial(g):null
  lp.connect(p||g);src.start(0,offset)
  this.loops[id]={src,p,lp,g}
 }
 point(id,t,x,y,z,amp,cutoff){
  const voice=this.loops[id]
  if(!voice)return
  if(voice.p&&amp>.0001)vec(voice.p,'position',t,x,z,-y,.11)
  bed(voice.lp.frequency,.23,t,cutoff)
  bed(voice.g.gain,.22,t,amp)
  voice.level=amp
 }
 // Finite voices dispose their graph immediately after the release.
 once(id,at,volume,position,offset=0,duration=0,rate=1,bus=this.atmos){
  const c=this.ctx,buffer=this.buffers[id]
  if(!buffer||volume<.0001||this.off||c.state!=='running')return false
  const src=c.createBufferSource(),g=this.gain(bus,volume)
  src.buffer=buffer;src.playbackRate.value=rate
  let p
  if(typeof position==='number'){
   p=c.createStereoPanner();p.pan.value=position;p.connect(g)
  }else{
   p=this.spatial(g,true)
   p.positionX.value=position[0];p.positionY.value=position[2];p.positionZ.value=-position[1]
  }
  src.connect(p)
  const voice={src,g,id,at}
  this.tails.add(voice)
  src.onended=()=>{this.tails.delete(voice);src.disconnect();p.disconnect();g.disconnect()}
  if(duration)src.start(at,offset,duration)
  else src.start(at,offset)
  return true
 }
 material(x,y){
  if(this.world.apron(x,y,0))return 5
  const i=Math.floor(2*(480+x)),j=Math.floor(2*(320-y))
  const v=this.surface?.[j*2400+i]
  return v===4?1:v===5?4:v===6?5:v??0
 }
 step(x,y,z,side,speed){
  if(!this.ctx||!this.buffers.shoe||this.off||document.hidden)return
  const c=this.ctx,now=c.currentTime
  if(now-this.lastFoot<.131)return
  const k=this.material(x,y)
  const foot=side>0?1:0
  const last=this.variants??=new Int8Array(12).fill(-1)
  const slot=2*k+foot
  let choice=Math.floor(Math.random()*4)
  if(last[slot]===choice)choice=(choice+1+Math.floor(Math.random()*3))%4
  last[slot]=choice
  const take=2*choice+foot
  const pitch=.957+.036*sat(speed/3.4)+.052*Math.random()
  const gain=[.74,.80,.69,.66,.7,.8][k]*(.72+.18*sat(speed/3.4)+.113*Math.random())
  const winter=this.world.env.seasons
  const snow=this.night&&winter?.covered&&this.buffers.crust
  const depth=snow?winter.weather(x,y,z,k).depth:0
  // Clear stone keeps the regular walking voice. Across the swept
  // margin, split a single footfall in equal power between surfaces.
  const mix=Math.PI*.5*sat((depth-.086)/.786)
  let sounded=false
  if(mix<1.565){
   sounded=this.once('shoe',now,gain*Math.cos(mix),side*.108,(k*8+take)*.61,.595,pitch,this.steps)
  }
  if(mix>.005){
   const bedType=+(k===0||k===3||k===4)
   const start=(bedType*8+take)*.61
   if(this.once('crust',now,gain*Math.sin(mix),side*.108,start,.595,pitch,this.steps)){
    this.stats.snow[bedType]++
    sounded=true
   }
  }
  if(sounded){
   this.lastFoot=now;this.stats.stepCount++;this.stats.materials[k]++
  }
 }
 call(kind,x,y,z,range=1){
  if(this.night||!this.ctx||!this.buffers.calls||this.off||quiet(x,y)||quiet(this.state.x,this.state.y))return false
  const d=Math.hypot(this.state.x-x,this.state.y-y)
  const volume=(kind==='goose'?.31:.167)*Math.exp(-d/(kind==='goose'?32:21))*range
  const ix=(kind==='goose'?4:0)+Math.floor(Math.random()*4)
  if(this.once('calls',this.ctx.currentTime,volume,[x,y,z],ix*2.72,2.706,.95+.102*Math.random())){
   this.stats.calls++
   return true
  }
  return false
 }
 hourTick(now){
  if(!this.buffers.bell)return
  const hour=hourAt(now-this.clockStarted+this.phases[+this.night],this.night)
  if(hour.visitHour===this.hour)return
  this.chimed[+this.night]=this.hour=hour.visitHour
  if(!elem('bells').checked)return
  // Independent visit clocks at 16:00 and 18:00. No extra chime on
  // returning within the same hour. Muting also pauses these clocks.
  for(let i=0;i<hour.count;i++){
   const angleRate=i%2?.998:1.001
   if(this.once('bell',now+.54+3.32*i,(this.night ? .139:.172)-.008*(i%3),[550,585,70],0,0,angleRate,this.chimes))this.stats.bellCount++
  }
 }
 woods(now,x,y,z){
  const grid=this.world.treeIndex
  const i=Math.floor(x/12),j=Math.floor(y/12)
  const choices=[null,null],best=[529,529]
  for(let a=i-2;a<=i+2;a++)for(let b=j-2;b<=j+2;b++){
   const bucket=grid.get(a*8192+b)
   if(!bucket)continue
   for(const p of bucket){
    const dx=p[0]-x,dy=p[1]-y
    const side=dx+.64*dy<0?0:1
    const cost=(dx*dx+dy*dy)/(Math.min(1.2,.8+p[2]))
    if(cost<best[side]){best[side]=cost;choices[side]=p}
   }
  }
  const gust=.66+.168*Math.sin(now*.75)+.136*Math.cos(now*1.42)+.056*Math.sin(now*.31)
  const {night}=this
  const head=night?this.world.env.seasons?.weather(x,y,z):null
  const under=head&&head.roof>z+2?head.covered:0
  const scale=night?1-.48*under:1
  this.point('wind',now,0,0,0,(night ? .049+.056*gust:.069+.049*gust)*scale,
   night?(1782+1230*gust)*scale:2341+840*gust)
  for(let k=0;k<2;k++){
   const p=choices[k],d=Math.sqrt(best[k])
   const g=.173*gust*Math.exp(-d/11)*sat((23-d)/6)
   this.point(k?'far':'near',now,p?.[0]??x,p?.[1]??y,z+4.1,p?(night?g*.171*scale:g):0,night?1370+980*gust:4300+3500*gust)
  }
  if(!night&&now>(this.nextBird??6)){
   const perch=choices[0]||choices[1]
   if(perch)this.call('wren',perch[0],perch[1],z+5,.73)
   this.nextBird=now+14+Math.random()*29
  }
 }
 nearby(now,x,y,z){
  let lake=[0,0,Infinity]
  for(const ring of this.waters){
   const here=nearest(ring,x,y)
   if(here[2]<lake[2])lake=here
  }
  const [east,north,shore]=lake
  const level=shore<52?.206*Math.exp(-shore/14)*sat((52-shore)/13):0
  this.point('water',now,east,north,z-.32,this.night ? .675*level:level,
   this.night?1070+1820*Math.exp(-shore/15):1680+2900*Math.exp(-shore/15))
  this.shoreDistance=shore
  let speaker=null,dist=48
  for(const group of this.sources){
   const gap=Math.hypot(x-group[0],y-group[1])
   if(gap<dist){speaker=group;dist=gap}
  }
  const presence=.58+.16*Math.cos(.22*now)+.24*Math.sin(.64*now)
  const gain=.123*presence*Math.exp(-dist/19.5)*sat((48-dist)/14)
  const hush=this.night?(quiet(x,y)?0:.287):1
  this.point('voices',now,speaker?.[0]??x,speaker?.[1]??y,z+1.46,speaker?gain*hush:0,
   this.night?971-8*dist:1387-12*dist)
  this.voiceDistance=dist
 }
 tick(ms){
  const c=this.ctx
  if(!c||c.state!=='running'||this.off||document.hidden||ms-(this.last??-100)<41)return
  this.last=ms
  const t=c.currentTime
  const {x,y,sole:z,az,pitch}=this.state
  const ear=c.listener
  if(ear.positionX){
   vec(ear,'position',t,x,z+this.state.eye,-y)
   const a=az*RAD,b=pitch*RAD
   vec(ear,'forward',t,Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b))
   vec(ear,'up',t,-Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b))
  }else{
   ear.setPosition(x,z+this.state.eye,-y)
   ear.setOrientation(Math.sin(az*RAD),0,-Math.cos(az*RAD),0,1,0)
  }
  if(t<(this.next??0))return
  this.next=t+.145
  this.woods(t,x,y,z);this.nearby(t,x,y,z);this.hourTick(t)
 }
}

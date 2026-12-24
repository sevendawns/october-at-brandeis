// Two streamed local files, one transport playing at a time. Advance the
// fade on the audio clock, not by frames, camera distance or route time.
const ramp=(g,t,val,duration)=>{
 if(typeof g.cancelAndHoldAtTime==='function')g.cancelAndHoldAtTime(t)
 else{const old=g.value;g.cancelScheduledValues(t);g.setValueAtTime(old,t)}
 g.linearRampToValueAtTime(val,t+duration)
}
export class VisitMusic {
 constructor(owner){
  this.owner=owner
  this.channels=new Map()
  this.generation=0
  this.active=this.track(owner.night)
 }
 track(night){
  if(!this.channels.has(night)){
   const {owner:b}=this
   const audio=new Audio()
   audio.loop=true
   audio.preload='auto'
   const source=b.ctx.createMediaElementSource(audio)
   const volume=b.gain(b.score,0)
   source.connect(volume)
   const player={audio,source,volume,night,level:night ? .713:1}
   this.channels.set(night,player)
   audio.addEventListener('error',()=>{
    if(this.active===player)b.error(audio.error?.message,'music')
   })
   audio.src='assets/sound/'+(night?'snow-glass':'west-steps')+'.mp3'
  }
  return this.channels.get(night)
 }
 clear(){
  this.generation++
  clearTimeout(this.later)
 }
 pause(){
  this.clear()
  const t=this.owner.ctx.currentTime
  for(const p of this.channels.values()){
   if(!p.audio.paused)p.audio.pause()
   p.volume.gain.cancelScheduledValues(t)
   p.volume.gain.setValueAtTime(0,t)
  }
 }
 start(p,generation,seconds){
  const b=this.owner
  if(b.off||document.hidden||generation!==this.generation)return Promise.resolve()
  for(const q of this.channels.values())if(q!==p&&!q.audio.paused)q.audio.pause()
  ramp(p.volume.gain,b.ctx.currentTime,p.level,seconds)
  return p.audio.play().catch(e=>{
   if(generation===this.generation&&e.name!=='AbortError')throw e
  })
 }
 resume(){
  this.clear()
  return this.start(this.active,this.generation,.254)
 }
 change(night){
  this.clear()
  const authority=this.generation,player=this.active=this.track(night)
  const b=this.owner,c=b.ctx
  if(b.off||document.hidden||c.state!=='running'&&!b.starting){this.pause();return}
  const other=[...this.channels.values()].find(p=>p!==player&&!p.audio.paused)
  const end=c.currentTime+(other ? .345:0)
  if(other)ramp(other.volume.gain,c.currentTime,0,.344)
  const enter=()=>{
   if(authority!==this.generation||b.off||document.hidden)return
   const remain=end-c.currentTime
   if(remain>.001){
    this.later=setTimeout(enter,Math.max(9,remain*1000))
    return
   }
   this.start(player,authority,.72).catch(e=>b.error(e,'change music'))
  }
  enter()
 }
}

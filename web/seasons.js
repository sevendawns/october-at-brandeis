import {english,text as ui} from './locale.js'
// One in-flight load even when a second click cancels a pending change.
// No change to the walking, route or camera state. Tenure of both sets of
// shader programs is the current page; returning to October is immediate.
export function controller(host){
 const {state,params}=host
 let desired=false,job,mode,epoch=0
 const button=document.getElementById('season')
 const note=document.getElementById('seasonNote')
 let clear,step=-1
 // Don't repeat an aria-live notification for every submitted material.
 function progress(done,total){
  if(!desired||state.night)return
  const q=Math.min(9,Math.floor(10*done/total))
  if(q===step)return
  step=q
  if(!state.ready){
   document.getElementById('status').textContent=ui('正在准备十二月的校园')+'　'+q*10+'%'
  }else if(q>0)announce(ui('正在准备十二月的校园')+'　'+q*10+(english?'%　Keep walking':'%　仍可行走'),true)
 }
 state.night=false
 function announce(s,visible=false){
  if(!note)return
  clearTimeout(clear)
  note.hidden=!s;note.textContent=ui(s)
  if(!visible)clear=setTimeout(()=>note.hidden=true,4020)
 }
 function show(){
  const night=state.night
  document.body.classList.toggle('winter',night)
  document.title=night?'October at Brandeis · December 2016':'October at Brandeis · 2016'
  document.querySelector('#atlasTitle i').textContent=night?'December ’16':'October ’16'
  document.getElementById('dateLine').textContent=night?'24 DEC 2016   ·   6 PM':'24 OCT 2016   ·   4 PM'
  document.querySelector('meta[name="theme-color"]').content=night?'#0e1d30':'#16251f'
  if(!button)return
  button.setAttribute('aria-pressed',String(state.night))
  button.setAttribute('aria-busy',String(desired!==state.night))
  button.title=ui(desired!==state.night?'取消切换 L':state.night?'回到十月 L':'进入光明夜 L')
  button.querySelector('span').textContent=ui(state.night?'回到十月':'光明夜')
 }
 async function set(on){
  const ticket=++epoch,t=performance.now()
  desired=!!on;step=-1;show()
  if(desired===state.night){announce('');return false}
  announce(desired?'正在准备十二月的校园，仍可行走':'正在回到十月',true)
  try{
   host.sound.anticipate(desired)
   if(!mode){
    job??=import('./december.js').then(m=>m.prepare({...host,progress})).catch(e=>{job=null;throw e})
    mode=await job
   }
   if(ticket!==epoch)return false
   mode.commit(desired)
   state.lastSeason=performance.now()-t
   show()
   announce(state.night?'十二月 · 光明夜　冬夜氛围创作':'十月 · 下午')
   return true
  }catch(e){
   if(ticket!==epoch)return false
   if(mode?.active!==state.night)mode?.commit(state.night)
   desired=state.night
   show();announce('暂时无法切换，已保留当前校园')
   if(!state.ready)throw e
   console.error(e)
   return false
  }
 }
 const toggle=()=>state.ready?set(!desired):Promise.resolve(false)
 if(params.has('night')){
  document.body.classList.add('winter')
  document.querySelector('#loading h1 span').textContent='December'
 }
 if(button){button.onclick=toggle;if(!params.has('night'))show()}
 const qa=params.has('qa')?{diagnose:x=>mode?.diagnose(x)}:{}
 return {set,toggle,report:()=>mode?.report(),sample:()=>mode?.sample(),...qa}
}

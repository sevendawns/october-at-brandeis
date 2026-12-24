import {english,text as ui,localize} from './locale.js'
import {OctoberSound} from './sound.js'
import {CampusAtlas} from './atlas.js'
import {advance,preset,passFeet,stopFeet} from './stride.js'
import {ShiftHold,isShift} from './walk-input.js'
import {CampusPad} from './gamepad.js'
import {controller} from './seasons.js'
let atlas,sound,season,pad,hold
import {primeCanopies} from './preload.js'
import {approach} from './entrance.js'
import {sampleCamera} from './itinerary.js'
import * as T from 'three'
import {Glazing} from './windows.js'
import {CameraPipeline} from './camera.js'
import {Environment} from './light.js'
import {World,V,json} from './world.js'
localize()
const get=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(Number(params.get('fov')||58.5),innerWidth/innerHeight,.075,5600)
const state={high:params.get('quality')!=='smooth',clean:params.has('clean'),playing:false,ready:false,x:0,y:0,az:0,pitch:0,t:0,clock:0,step:0,eye:1.65,pace:1.4,up:0,vel:new T.Vector2(),bob:false,keys:{},index:0}
preset(state,params.get('pace'))
state.bob=params.has('bob')?params.get('bob')!=='0':!matchMedia('(prefers-reduced-motion: reduce)').matches
stopFeet(state)
// Stable survey IDs underpin the old routes and sound sources. The
// public atlas, list and number keys share one much smaller set.
const locations=[
 ['Chapel Pond',-22.8,5.8,119,1],
 ['Berlin Chapel',-32.5,-48.8,27,15],
 ['Harlan Chapel',-31.1,36.45,113,11],
 ['Bethlehem Chapel',-9.6,-21.3,85,10],
 ['Chapels Field',-15.1,-76.1,342,5],
 ['Chapels · West stairs',-58.16,-20.642,115,-3],
 ['Chapels · Pond bench',-23.865,-9.506,142,-12],
 ['Berlin · West lawn',-48.694,-36.439,23,-2],
 ['Berlin · Field path',-31.812,-49.573,74,10],
 ['Harlan · Side court',-26.935,37.344,52,12],
 ['Bethlehem · Steps',12.157,-16.88,84,16],
 ['Usen Castle',350.54,-190.57,44,14],
 ['Shapiro Campus Center',10.113,-344.94,7,9],
 ['Fellows Garden',42.36,-220,96,0],
 ['Goldfarb Library',174.08,-81.527,6,7],
 ['Usdan Student Center',308.397,-2.813,196,1],
 ['Usdan · Courtyard',302.62,-50.503,286,-8],
 ['Usdan · South',288.388,-75.21,15,7],
 ['Brown · Social Sciences',313.8,-121.07,232,9],
 ['Schwartz Hall',278.77,-116.848,272,13],
 ['Lemberg Hall',315.176,-129.31,117,9],
 ['Mandel Quad',243.108,150.013,319,5],
 ['Rabb Steps',268.288,33.034,357,16],
 ['Rabb · The landing',268.58,74.086,203,-12],
 ['Olin-Sang',244.447,149.108,240,2],
 ['Shiffman',259.554,122.296,65,6],
 ['Lown',248.03,159.095,35,4],
 ['Mandel · Humanities',201.85,98.793,8,19],
 ['Heller-Brown',146.872,94.944,189,7],
 ['Irving Schneider',110.8,102.078,177,9],
 ['Abraham Shapiro',116.861,129.135,285,6],
 ['Light of Reason',-117.62,-337.381,288.7,5],
 ['Rose Art Museum',-161.519,-320.777,283.7,13],
 ['Pollack Fine Arts',-165.681,-356.957,300.7,10],
 ['Goldman-Schwartz',-196.137,-393.001,266.7,10],
 ['Spingold Theater',-107.966,-401.64,201.7,10],
 ['Spingold · South',-154.729,-501.044,21.7,14],
 ['Lemberg Academic Center',-315.339,-468.26,339.1,4],
 ['Sachar International Center',-376.356,-413.82,1.8,11],
 ['Massell Quad',-71,-144,121,3],
 ['Kane Reflecting Pool',-87.029,-135.708,82,-11.3],
 ['Albert Yakus Meditation Area',-64.467,-172.616,11,-2],
 ['DeRoy Hall',-103.581,-144.768,2.2,11.5],
 ['Massell · Colonnade',-79.574,-102.989,78,8.6],
 ['Hassenfeld Conference Center',-0.189,-222.476,245.8,8.7],
 ['Sherman Dining Hall',-36.437,-187.669,115.8,0.6],
 ['Rosenthal Quad',15.932,-157.624,3.6,8],
 ['Cable Hall',413.338,37.494,3,11],
 ['Kutz Hall',400.969,43.261,310,21],
 ['North Quad',401.283,61.546,341,1],
 ['Scheffres Hall',351.223,86.736,230,9],
 ['Polaris Lounge',373.785,94.506,332,9],
 ['Gordon Hall',383.372,117.647,316,7],
 ['Reitman Hall',406.366,125.166,113,0],
 ['Pomerantz Hall',446.435,-136.573,30.2,9],
 ['East Quad · Lower Court',451.735,-124.409,13.2,5],
 ['Shapiro Brothers Hall',455.128,-70.692,61.2,14],
 ['Swig · Intercultural Center',444.607,-76.958,174.2,5],
 ['Hassenfeld–Krivoff Hall',426.527,-69.24,72.2,13],
 ['Golding–Stoneman',379.938,-257.865,75.5,5],
 ['Mailman House',352.261,-300.747,64.9,4],
 ["Chum’s",394.38,-189.12,3,11],
 ['Schwartz Castle',382.51,-92.82,60,11],
 ['Shapiro · Atrium',46,-311,284,10],
 ['Farber Library',173.86,-76.35,301,9],
 ['Library · East',217,-50,287,6],
 ['Volen · from the field',12.719,-107.481,117,6],
 ['Volen Center',106.895,-140.607,173,8],
 ['Volen · Colonnade',130.336,-156.14,162,6],
 ['Goldsmith · Passage',169.98,-173.684,303,11],
 ['Goldsmith Building',144.987,-140.881,93,11],
 ['Goldsmith · Steps',154.964,-125.903,34,6],
 ['Pearlman Hall',181.189,-118.997,73.5,8],
 ['Pearlman · Upper',213.208,-114.289,286.5,6],
 ['Feldberg',99.927,-164.535,116,2],
 ['Bassine',250.883,-196.719,266,11],
 ['Red Square',210.447,-198.684,232,-11],
 ['Rooftop Community Farm',184.633,-192.286,124,-12],
 ['Edison-Lecks',199.427,-239.309,221,7],
 ['Abelson-Bass-Yalem',99.539,-259.586,78,12],
 ['Gruenbaum Observatory · terrace',118.986,-277.491,24,31],
 ['Carl J. Shapiro Science Center',123.308,-294.071,37,12],
 ['Science Center · West',136.218,-284.776,91,12],
 ['Rosenstiel',244.405,-265.914,167,31],
 ['Kosow-Wolfson-Rosensweig',272.395,-263.591,132,6],
 ['Science Center · South',202.679,-313.819,48,16],
 ['Foster Biomedical',289.572,-296.85,57,5],
 ['Ridgewood',-29.405,-461.399,200.2,5],
 ['Ridgewood Commons',-37.898,-496.952,97.2,7],
 ['Ziv Quad',-73.753,-552.235,217.2,10],
 ['Mazer',-81.834,-599.967,133.2,9],
 ['The Village',10.889,-595.788,296.2,7],
 ['Village steps',-25.133,-577.116,82.2,12],
 ['Village courtyard',-5.822,-559.658,129.2,21],
 ['Village north',-0.691,-508.643,129.2,7],
 ['Lemberg Children’s Center',134.064,-584.234,316.5,10],
 ['Rabb School',103.791,-624.577,341.4,13],
 ['Epstein Building',-33.339,-692.212,277.9,15],
 ['Inspiration',-61.304,-662.398,333.9,9],
 ['Women’s Studies Research Center',-68.759,-667.04,290.9,8],
 ['Admissions Lot',-45.862,-495.543,327.2,17],
 ['Shapiro Admissions',-25.85,-451.389,297.2,4],
 ['Admissions entrance',-33.66,-448.254,303.2,-8],
 ['Admissions lawn',-20.093,-429.058,283.2,12],
 ['Admissions west',-79.263,-475.595,98.2,18],
 ['Slosberg Music Center',-1.313,-474.486,102.9,8],
 ['Slosberg · Foyer',28.431,-484.163,84.9,7],
 ['Slosberg · Practice',66.056,-484.762,299.9,13],
 ['Slosberg · North',62.6,-453.133,269.9,9],
 ['Starr Plaza',52.342,-334.106,171.1,3],
 ['Bernstein-Marcus',58.677,-346.437,151.1,10],
 ['Starr Plaza · West Stair',49.063,-348.247,139.1,-9],
 ['Gryzmish',57.884,-336.889,62.1,2],
 ['Irving',108.244,-343.967,232.1,5],
 ['South Street',149.954,-446.423,41.8,9],
 ['Brandeis University',176.39,-429.874,56.8,-12],
 ['Information Booth',138.55,-391.728,322.5,13],
 ['Entrance Drive',162.38,-392.623,9.5,-6],
 ['Faculty Steps',-12.232,-290.062,262.2,14],
 ['Wien Faculty Center',-43.111,-294.504,207.2,8],
 ['Faculty Club · Garden',-42.313,-302.113,171.2,15],
 ['South Gallery',-74.587,-325.223,59.2,7],
 ['Faculty Lodge',-52.639,-279.071,28.2,9],
 ['Ford Athletic Complex',380,-412.79,27.1,6],
 ['Flag Court',394.075,-395.446,25.7,5],
 ['Abraham Shapiro Athletic Center',402.35,-384.982,6.7,18],
 ['Gosman Sports and Convocation Center',412.502,-445.422,66.7,13],
 ['Linsey · Glass Link',477.682,-318.017,326.7,21],
 ['Linsey · Steps',471.978,-297.891,50.7,10],
 ['Joseph M. Linsey Sports Center',482.265,-284.853,144.7,9],
 ['Squire Bridge · South Street',342.099,-376.162,39.2,3.2],
 ['Gosman · Covered walk',380.531,-370.568,325.7,10],
 ['Squire Bridge · South tower',370.172,-357.306,325.7,6],
 ['Squire Bridge',363.601,-349.488,322.7,3],
 ['Squire Bridge · Campus side',351.282,-332.787,355.7,9],
 ['South Street · Hilltop',345.116,-311.144,229.7,2],
 ['South Street · Lower walk',360.518,-357.93,34.7,15],
 ['Foster Mods · Approach',498.119,-277.956,105.7,4],
 ['Foster Mods · Upper',531.242,-279.689,354.7,3],
 ['Foster Mods · East end',536.156,-257.158,38.7,8],
 ['Foster Mods · West end',519.548,-264.47,292.7,-2],
 ['Foster Mods · Drive',526.759,-295.92,154.7,5],
 ['Foster Mods · Lower',549.130,-315.621,58.7,3],
 ['Foster Mods · South court',575.478,-334.596,78.7,6],
 ['Stein · Hill',380,-412.79,210.7,-4],
 ['Morry Stein Diamond',284.957,-440.944,158.7,-8],
 ['Stein · Dugout',366.61,-427.469,122.7,0],
 ['Stein · Mound',312.037,-480.016,141.7,-6],
 ['Gordon · Track',266.334,-542.024,183.9,2],
 ['Gordon · Stands',270.229,-565.476,93.9,3],
 ['Gordon · Goal',228.417,-521.926,115.9,8],
 ['Gordon Field',225.87,-573.216,186.9,4],
 ['Marcus · Softball',279.144,-581.485,249.7,8],
 ['Rieger · West',413.594,-535.567,219.1,-10],
 ['Rieger · East',514.186,-463.931,178,-9],
 ['Rieger · Aisle',549.189,-434.093,142.7,-3],
 ['Lower field',69.981,-694.796,84.9,0],
 ['Student and Knowledge',181.03,-85.828,129,-15],
 ['Castle · North Gate',352.761,-124.109,96,18],
 ['Castle · South Gate',361.447,-169.35,80,11],
 ['Castle · Inner Court',375.813,-143.365,334,8],
 ['Castle · B–C Stair',393.689,-171.258,89,-16],
 ['Castle · East Overlook',419.003,-181.752,115,-6],
 ['Schwartz · Old Laundry',390.374,-106.434,81,15]
]
let route=[]
const D=Math.PI/180
let lastProgress=0
function status(s,v){
 if(v<lastProgress&& !s.includes('加载失败'))return
 get('status').textContent=english&&s.startsWith('加载失败')?ui('加载失败')+' · '+s.slice(4).trim():ui(s);get('progress').firstElementChild.style.width=(v*100)+'%'
 lastProgress=v
}
let renderer,world,env,pipe,prev=0,stream=0,frame=0
function resize(){
 const ratio=Math.min(devicePixelRatio,state.high?1.75:1)
 renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight)
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();pipe?.resize(state.high)
}
function orient(){
 cam.rotation.order='YXZ'
 cam.rotation.set(state.pitch*D,-state.az*D,state.rock,'YXZ')
}
function clean(v){
 if(v)atlas?.close()
 state.clean=v;get('ui').classList.toggle('clean',v)
 get('places').hidden=get('prefs').hidden=true
}
function stop(){if(!state.playing)return;state.playing=false;get('go').textContent=ui('自动漫游')}
function play(index=0){
 hold?.cancel()
 state.track=index;stopFeet(state);state.playing=true;state.t=0
 get('go').textContent=ui('结束漫游')
 get('prefs').hidden=get('places').hidden=true
 pipe.valid=false;world.dirty=true
 sample(0)
 atlas.locate(true)
 world.stream(state.x,state.y,true)
}
function sample(t){
 const r=state.custom||route
 const [x,y,az,pitch]=sampleCamera(cam,world,r,t,state.eye)
 Object.assign(state,{x,y,az,pitch,sole:world.get(x,y,cam.position.y-state.eye)});orient()
 if(t>=r[r.length-1][0])stop()
}
function pose(x,y,az,pitch=0,h=1.65){
 hold?.cancel();pad?.release();state.keys={}
 stop();stopFeet(state);pipe.valid=false
 const sole=world.get(x,y,world.get(x,y)+h-state.eye)
 Object.assign(state,{x,y,az,pitch,sole});cam.position.set(x,world.get(x,y)+h,-y);orient()
 atlas?.locate(true)
 world.dirty=true;return world.stream(x,y,true)
}
function jump(i){
 const site=atlas?.byId.get(i)
 if(!site)return Promise.resolve(false)
 const [,x,y,az,p]=locations[i]
 state.index=i;get('places').hidden=true
 return pose(x,y,az,p)
}
const stepSound=(x,y,z,side,speed)=>sound?.step(x,y,z,side,speed)
function move(dt){
 advance(state,world,cam,orient,dt,stepSound)
}
function paint(ms){
 renderer.info.reset()
 const raw=(ms-prev)*.001||.016;prev=ms
 let dt=Math.max(.0001,Math.min(.074,raw))
 if(state.ready){
  const now=performance.now()
  if(state.playing||state.cinema||state.flying||atlas.open||!get('prefs').hidden||!get('places').hidden)hold.cancel()
  else hold.tick(now,state.keys)
  pad.poll(now,dt)
 }
 if(state.playing){
  const {x,y}=state
  state.t+=dt;sample(state.t)
  passFeet(state,x,y,dt,stepSound)
 }
 else if(!state.flying)move(Math.min(.125,Math.max(raw,.0001)))
 if((stream+=dt)>.44){world.stream(state.x,state.y);stream=0}
 state.clock+=dt
 env.U.clockTime.value=state.clock
 env.locate(cam.position)
 world.forest.update(cam,world.dirty,state.flying)
 world.neighbours.update(state.x,state.y,dt,state.clock,sound)
 if(!state.flying)env.updateShadows(cam.position,world.dirty||world.landChange)
 world.dirty=false;world.landChange=false
 world.glazing.update(cam,dt)
 pipe.render(scene,dt)
 atlas?.tick(ms)
 sound?.tick(ms)
 frame++
 if(state.record)state.record.push([ms,state.x,state.y,cam.position.y,state.az,state.pitch])
}
function refresh(ms){paint(ms);requestAnimationFrame(refresh)}
function controls(){
 const c=renderer.domElement
 let drag=null
 const tip=world.approach
 atlas=new CampusAtlas(state,locations,jump,tip,stop,world)
 sound=new OctoberSound(world,state,locations)
 season=controller({world,env,scene,renderer,cam,pipe,sound,state,params})
 if(tip){
  const panel=get('places')
  new MutationObserver(()=>{if(panel.hidden)tip.stop('hidden')}).observe(panel,{attributes:true,attributeFilter:['hidden']})
  window.addEventListener('blur',()=>tip.stop('blur'))
  document.addEventListener('visibilitychange',()=>{if(document.hidden)tip.stop('background')})
 }
 c.onpointerdown=e=>{
  if(e.button!==0)return
  c.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]
  get('places').hidden=get('prefs').hidden=true
 }
 c.onpointerup=c.onlostpointercapture=()=>drag=null
 c.ondblclick=()=>c.requestPointerLock()
 document.onmousemove=e=>{
  if(!drag&&document.pointerLockElement!==c)return
  stop()
  let dx=e.movementX,dy=e.movementY
  if(drag&&!document.pointerLockElement){dx=e.clientX-drag[0];dy=e.clientY-drag[1];drag=[e.clientX,e.clientY]}
  state.az+=dx*.126;state.pitch=T.MathUtils.clamp(state.pitch-dy*.126,-87,86);orient()
 }
 for(const id of ['locate','settings']){
  const button=get(id),panel=get(button.getAttribute('aria-controls'))
  new MutationObserver(()=>button.setAttribute('aria-expanded',String(!panel.hidden)))
   .observe(panel,{attributes:true,attributeFilter:['hidden']})
 }
 const lock=get('brisk')
 function setLock(on){
  hold?.cancel()
  if(pad)pad.padLock=false
  state.briskHeld=on
  get('lockKey').classList.toggle('on',on)
  get('padLock').classList.toggle('on',on)
  lock.setAttribute('aria-pressed',String(on))
  lock.title=ui(on?'恢复步行 Q':'保持快走 Q 或长按 Shift 3 秒 · 仍需控制方向')
 }
 hold=new ShiftHold(()=>setLock(true))
 setLock(false)
 pad=new CampusPad({state,atlas,sound,clean,stop,orient,setLock,hold})
 document.addEventListener('campuslanguage',()=>{
  for(const {pin,name} of atlas.places)pin.setAttribute('aria-label',(english?'Go to ':'前往 ')+name)
  sound.indicate()
  pad.mapHelp()
 })
 lock.onclick=()=>setLock(!state.briskHeld)
 window.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(atlas?.keys(e))return
  if(isShift(e.code)){
   if(e.repeat)return
   if(!state.briskHeld&&state.ready&&!atlas.open&&get('prefs').hidden&&get('places').hidden)
    hold.start(performance.now())
  }
  if(/^Key[WASD]$/.test(e.code))stop()
  state.keys[e.code]=true
  if(e.repeat)return
  if(e.code==='KeyQ'){e.preventDefault();setLock(!state.briskHeld)}
  if(e.code==='KeyL'&&state.ready){e.preventDefault();season.toggle()}
  if(e.code==='KeyT')state.playing?stop():play()
  if(e.code==='KeyR')jump(0)
  if(e.code==='KeyH')clean(!state.clean)
  if(e.code==='KeyF')get('fullscreen').click()
  if(e.code==='Escape'){
   const panel=['locate','settings'].find(id=>!get(get(id).getAttribute('aria-controls')).hidden)
   if(panel){get(get(panel).getAttribute('aria-controls')).hidden=true;get(panel).focus({preventScroll:true})}
   else stop()
  }
  if(/^Digit[1-9]$/.test(e.code))jump(atlas.places[+e.code.slice(-1)-1].i)
 }
 window.onkeyup=e=>{
  const k=state.keys
  if(isShift(e.code)&&k[e.code]&&!document.hidden&&!state.cinema&&!atlas.open&&get('prefs').hidden&&get('places').hidden)
   hold.tick(performance.now(),k)
  k[e.code]=false
  if(!k.ShiftLeft&&!k.ShiftRight)hold.cancel()
 }
 window.onblur=()=>{drag=null}
 window.onresize=resize
 get('go').onclick=()=>state.playing?stop():play()
 get('locate').onclick=()=>{get('prefs').hidden=true;get('places').hidden=!get('places').hidden}
 get('settings').onclick=()=>{get('places').hidden=true;get('prefs').hidden=!get('prefs').hidden}
 get('reset').onclick=()=>{jump(0);get('prefs').hidden=true}
 get('hide').onclick=()=>clean(true)
 get('pace').value=state.strideMode
 get('pace').onchange=e=>preset(state,e.target.value)
 get('bob').checked=state.bob
 get('bob').onchange=e=>state.bob=e.target.checked
 get('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 get('quality').textContent=ui(state.high?'高画质':'流畅')
 get('quality').onclick=e=>{
  state.high=!state.high;world.high=state.high;env.shadows(state.high);world.dirty=true;resize()
  world.cover.update(state.x,state.y,true)
  for(const lake of world.mirrors)lake.getRenderTarget().setSize(state.high?1152:640,state.high?648:360)
  e.target.textContent=ui(state.high?'高画质':'流畅')
 }
 atlas.places.forEach(({name,i,x,y,rank})=>{
  const b=document.createElement('button')
  b.dataset.destination=i
  b.innerHTML='<span class="num">'+String(rank+1).padStart(2,'0')+'</span>'+name
  if(rank<9)b.setAttribute('aria-keyshortcuts',String(rank+1))
  if(tip){
   b.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')tip.select(i,x,y,'pointer')})
   b.addEventListener('focus',()=>tip.select(i,x,y,'focus'))
   b.addEventListener('pointerleave',()=>tip.leave(i,'pointer'))
   b.addEventListener('blur',()=>tip.leave(i,'focus'))
  }
  const destination=atlas.byId.get(i)
  destination.button=b
  if(name==='Brandeis University'){
   const hint=document.createElement('span')
   hint.className='hint';hint.textContent=ui('学园石');b.append(hint)
  }
  b.onclick=()=>jump(i)
  get('list').append(b)
 })
}
// The scene is drawn into a linear HDR target. Compiling against the
// monitor's sRGB target would prepare a different set of programs.
// Near packets do not need to be loaded or drawn here. Only their
// shared program signatures and maps are warmed.
// Spread large immutable uploads across tasks, keeping progress and browser
// input responsive during the initial shader and scene preparation.
// Starting at the stone leaves the chapel's folded leaf plots outside the
// initial scene. Their lit, sun-cast and contact passes use plain Mesh
// objects with instanced buffer geometry; warm those exact shaders too.
function bedMaterials(cover){
 return [...cover.materials,...(cover.folds?.materials||[])]
}
// Linking alone leaves the driver's first instanced draw on the walk.
// Submit one triangle per pass using a temporary plot, with the same MSAA
// and colour format as the walking camera. Never mutate a live plot.
function primeFolds(cover,r,main,timing){
 const f=cover.folds
 if(!f)return
 const index=f.beds.head.findIndex((n,i,a)=>a[i+1]>n)
 if(index<0)return
 const started=performance.now(),prev=r.getRenderTarget()
 const plot=f.cluster(index%16,index>>4,cam.position.x,-cam.position.z)
 const scratch=new T.Scene(),geos=new Set()
 const target=new T.WebGLRenderTarget(4,4,{
  format:main.texture.format,type:main.texture.type,samples:main.samples})
 try{
  for(const part of [plot,...plot.children]){
   if(!f.materials.includes(part.material))continue
   const g=part.geometry
   g.instanceCount=1;g.setDrawRange(0,3);geos.add(g)
   const piece=new T.Mesh(g,part.material)
   piece.frustumCulled=false;piece.renderOrder=part.renderOrder
   scratch.add(piece)
  }
  r.setRenderTarget(target)
  r.render(scratch,cam)
 }finally{
  r.setRenderTarget(prev);target.dispose()
  for(const g of geos)g.dispose()
 }
 timing.foldDraw=performance.now()-started
}
function residentMaps(world,includeScene){
 const env=world.env,materials=new Set(env.cache.values()),textures=new Set()
 if(includeScene)world.scene.traverse(o=>{if(o.material?.uniforms)materials.add(o.material)})
 if(includeScene)for(const m of bedMaterials(world.cover))materials.add(m)
 for(const material of materials)for(const u of Object.values(material.uniforms)){
  if(u?.value?.isTexture&&u.value.sourceReady)textures.add(u.value)
 }
 if(env.pages)for(const item of env.pages.items.values())for(const q of item.maps)textures.add(q.base)
 return textures
}
function loadMaps(world,timing){
 const ready=new Set(),waiting=new Set()
 let selected=0,completed=0,ms=0,worst=0
 async function upload(textures){
  const pending=[]
  let start=performance.now()
  for(const t of textures){
   if(ready.has(t))continue
   if(!waiting.has(t)){
    selected++
    waiting.add(t)
    pending.push([t,t.sourceReady])
   }
  }
  for(const [t,ok] of pending){
   const result=await ok
   if(result!==true)throw Error('材质贴图读取失败 '+result)
   const now=performance.now()
   renderer.initTexture(t)
   const elapsed=performance.now()-now
   ms+=elapsed;worst=Math.max(worst,elapsed)
   ready.add(t);completed++
   if(performance.now()-start>54){
    if(timing.located)status('正在准备十月的下午',.66+.22*completed/selected)
    else status('正在铺设步道',.23+.31*completed/selected)
    await new Promise(resolve=>setTimeout(resolve,0))
    start=performance.now()
   }
  }
  timing.mapCount=completed;timing.mapUploadCPU=ms;timing.mapWorstCPU=worst
 }
 return upload
}
// Start compiling common shader signatures while the scene and the
// high-detail canopy are still in transit. No drawing and no dummy pixels.
function prime(world,timing){
 const early=performance.now(),prev=renderer.getRenderTarget()
 const geo=new T.BufferGeometry(),extra=new T.Group()
 // The full-detail rock face streams in only on approach to Castle.
 // Put the same material into the startup queue before the first walk.
 for(const k of ['t44','t24'])if(world.env.fieldsNear.has(k))world.env.material('ledge',k)
 for(const m of new Set(env.cache.values()))extra.add(new T.Mesh(geo,m))
 // Campus Constellation has a second program signature. The static
 // atrium uses plain Mesh, but its lamps share an instanced tint buffer.
 // Resolve both signatures at startup so a distant window reflection
 // does not synchronously link a program during the first approach.
 if(world.nearMaterials.includes('forum84@ffffff')){
  const lamps=env.material('forum84@ffffff','probe',null,true)
  const panel=new T.InstancedMesh(geo,lamps,1)
  panel.setColorAt(0,new T.Color(1,1,1))
  extra.add(panel)
 }
 for(const obj of [pipe.aa,pipe.expose,pipe.glow,pipe.path])extra.add(new T.Mesh(geo,obj.material))
 const jobs=[]
 try{
  renderer.setRenderTarget(pipe.main)
  jobs.push(renderer.compileAsync(extra,cam,scene))
  renderer.setRenderTarget(null)
  jobs.push(renderer.compileAsync(new T.Mesh(geo,pipe.final.material),pipe.view,scene))
 }finally{renderer.setRenderTarget(prev)}
 if(!params.has('lateupload')){
  world.upload=loadMaps(world,timing)
  world.early=world.upload(residentMaps(world,false))
  jobs.push(world.early)
 }
 timing.prime=early
 return Promise.all(jobs).finally(()=>{
  timing.primeDone=performance.now()
  extra.clear();geo.dispose()
 })
}
async function prepare(scene,cam,renderer,world,pipe,timing){
 const env=world.env
 const t0=performance.now(),prev=renderer.getRenderTarget()
 const tasks=world.warming?[world.warming]:[],extra=new T.Group()
 const geo=new T.BufferGeometry()
 // Use the same material identities for every later district packet.
 for(const name of world.nearMaterials)env.material(name,'probe',null,true)
 for(const material of new Set(env.cache.values()))extra.add(new T.Mesh(geo,material))
 for(const m of [pipe.aa,pipe.expose,pipe.glow,pipe.path])extra.add(new T.Mesh(geo,m.material))
 if(world.forest.firstStem)extra.add(new T.Mesh(geo,world.forest.firstStem))
 if(world.forest.firstNeedle)extra.add(new T.Mesh(geo,world.forest.firstNeedle))
 // Either leaf set can be absent from the first view.
 for(const m of bedMaterials(world.cover))extra.add(new T.Mesh(geo,m))
 // Instanced meadow patches bind these programs even if no blades
 // from that district lie inside the initial viewing radius.
 for(const {field} of world.cover.meadows.values())extra.add(new T.Mesh(geo,field))
 const shade=env.shadowDepth
 if(shade){
  // Cached programs distinguish ordinary, plain instanced and
  // per-instance tinted depth draws even with colour writes off.
  const batch=new T.InstancedMesh(geo,shade,1)
  const tinted=new T.InstancedMesh(geo,shade,1)
  tinted.setColorAt(0,new T.Color(1,1,1))
  extra.add(new T.Mesh(geo,shade),batch,tinted)
 }
 const textures=residentMaps(world,true)
 try{
  renderer.setRenderTarget(pipe.main)
  tasks.push(renderer.compileAsync(scene,cam))
  tasks.push(renderer.compileAsync(extra,cam,scene))
  renderer.setRenderTarget(null)
  tasks.push(renderer.compileAsync(new T.Mesh(geo,pipe.final.material),pipe.view,scene))
 }finally{renderer.setRenderTarget(prev)}
 timing.compiled=performance.now()-t0
 const check=Promise.all(tasks)
 sound.prepare()
 const loaded=await Promise.all(Array.from(textures,t=>t.sourceReady))
 if(loaded.some(v=>v!==true))throw new Error('材质贴图读取失败 '+loaded.filter(v=>v!==true).join(', '))
 timing.readyImages=performance.now()-t0
 if(world.upload){
  await world.early
  await world.upload(textures)
  world.early=null;world.upload=null
 }else for(const tex of textures)renderer.initTexture(tex)
 timing.uploaded=performance.now()-t0
 await check
 // compileAsync waits for linkage. Three r180 still checks link logs
 // and enumerates uniforms on first use. Resolve those lazily cached
 // bindings here, before a new tree, pane or district is first visible.
 // Never switch off validation or rely on GL locations across contexts.
 const linkStart=performance.now()
 for(const p of renderer.info.programs||[])p.getUniforms?.()
 timing.bindings=performance.now()-linkStart
 primeFolds(world.cover,renderer,pipe.main,timing)
 if(world.high)await primeCanopies(world,renderer,timing)
 timing.warmed=performance.now()-t0
 timing.programs=renderer.info.programs.length
 timing.maps=textures.size
 extra.clear();geo.dispose()
}
async function init(){
 const timings=state.timings={start:performance.now()}
 status('正在读取校园测绘',.12)
 renderer=new T.WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
 get('scene').append(renderer.domElement);resize()
 const [cfg,tiles,materials]=await Promise.all([json('scene'),json('tiles'),json('pbr/materials')])
 env=new Environment(scene,renderer,cfg.date,materials,state.high)
 pipe=new CameraPipeline(env,renderer,cam,params)
 pipe.resize(state.high);await pipe.grade(params.get('curve')||'base')
 world=new World(scene,env,cfg,tiles,state.high)
 route=approach(await json('routes/october'))
 const entry=locations.findIndex(q=>q[0]==='Brandeis University')
 const notch=params.has('night')&&params.has('notch')
 const opening=notch?[-14.66,21.58,132.2,15.3]:locations[entry].slice(1)
 ;[state.x,state.y,state.az,state.pitch]=opening
 timings.startData=performance.now()
 await world.init(status,params.has('noprime')?null:w=>prime(w,timings),opening)
 if(world.commonLoad)timings.commonLoad=world.commonLoad
 timings.scene=performance.now()
 controls();clean(state.clean)
 if(notch)await pose(...opening)
 else await jump(entry)
 status('正在准备十月的下午',.66)
 env.locate(cam.position)
 world.forest.update(cam,true)
 world.neighbours.update(state.x,state.y,0,0,sound)
 timings.located=performance.now()
 await prepare(scene,cam,renderer,world,pipe,timings)
 timings.light=performance.now()
 status('正在投下树影',.9)
 env.updateShadows(cam.position,true)
 timings.shadow=performance.now()
 status('正在准备环境倒影',.96)
 world.captureGlass()
 world.glazing=new Glazing(world)
 timings.glass=performance.now()
 if(params.has('night')){
  status('正在准备十二月的校园',.98)
  await season.set(true)
  timings.night=performance.now()
 }
 paint(performance.now())
 timings.shown=performance.now()
 status('校园已就绪',1);get('loading').classList.add('done')
 state.ready=true;state.first=performance.now()
 window.campus={state,pipe,season,atlas,sound,pad,locations,route,world,env,cam,scene,renderer,jump,pose,play,stop,sample,clean,paint,
  fly:(x,y,z,tx,ty,tz)=>{stop();state.flying=true;cam.position.set(x,z,-y);cam.lookAt(tx,tz,-ty);state.x=x;state.y=y;env.updateShadows(new V(tx,tz,-ty),true)},
  floor:()=>{state.flying=false},
  mode:x=>env.U.viewMode.value=x,frames:()=>frame}
 requestAnimationFrame(refresh)
}
init().catch(e=>{console.error(String(e?.stack||e));status('加载失败　'+e.message,.1)})

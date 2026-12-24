import {english,text as ui} from './locale.js'
// The survey grid is in metres east / north, with north at the top.
// No tiles, geolocation or account needed. All destinations are the actual
// camera landing points also used by the keyboard and place list.
import {important,Wayfinding} from './wayfinding.js'
const el=id=>document.getElementById(id)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const paths={
 pin:'M19 10c0 4-7 11-7 11s-7-7-7-11a7 7 0 1 1 14 0Z M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 lake:'M2 9q2-3 5 0t5 0 5 0 5 0 M2 15q2-3 5 0t5 0 5 0 5 0',
 chapel:'M4 21V10L12 4l8 6v11h-6v-6h-4v6Z M12 1v3',
 castle:'M3 20V5h3v3h3V5h6v3h3V5h3v15h-7v-4a2 2 0 0 0-4 0v4Z',
 study:'M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1ZM12 6v14',
 hall:'M2 9l10-6 10 6ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18',
 arts:'M4 3h16v18H4z M8 7h8v10H8z',
 green:'M12 21v-9m-4 4c-6 0-6-8-1-9 1-6 9-6 10 0 5 1 5 9-1 9Z',
 home:'M2 11l10-8 10 8M5 10v11h5v-6h4v6h5V10',
 sport:'M10 4h4a8 8 0 1 1 0 16h-4a8 8 0 1 1 0-16ZM10 8h4a4 4 0 0 1 0 8h-4a4 4 0 0 1 0-8Z'
}
function icon(type){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.innerHTML='<path fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9" d="'+paths[type]+'"/>'
 svg.setAttribute('aria-hidden','true')
 return svg
}
// Only the original full-size pins (79) are public destinations. The
// survey indices also identify camera paths, room tone and prefetches.
const classes=[
 [/^Brandeis University$/,'pin','学园石 校名石 校碑 正门 校门 入口 学校大门 Main Entrance South Street'],
 [/Pond|Pool/,'lake','池塘 湖水 水池 教堂池 凯恩 池畔'],
 [/Chapel|Berlin|Bethlehem|Harlan/,'chapel','三教堂 礼拜堂 教堂'],
 [/Castle|Chum|Laundry/,'castle','古堡 老城堡 城堡 塔楼 咖啡馆'],
 [/Library|Goldfarb|Farber/,'study','图书馆'],
 [/Art|Museum|Inspiration|Light of Reason|Theater|Slosberg/,'arts','艺术 博物馆 剧院 音乐'],
 [/Science|Volen|Foster Biomedical|Rosenstiel/,'hall','科学中心 科技实验室'],
 [/Admissions|Entrance|Booth/,'pin','招生办 入口 校门'],
 [/Usdan|Shapiro Campus|Shapiro · Atrium/,'hall','学生活动中心 学生中心'],
 [/Ford|Field|Gosman|Rieger|Track|Athletic|Diamond|Goal|Softball|Sport|Stein ·/,'sport','运动场 体育场 体育馆'],
 [/Ridgewood|Village|Massell|Ziv|Rosenthal|East Quad|North Quad|Reitman|Foster Mods/,'home','宿舍 住宿 公寓'],
 [/Garden|Farm|lawn|Meditation/,'green','草坪 花园 农场'],
 [/Hall|Center|School|Mandel/,'hall','教学楼']
]
const normal=text=>text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'')
const distance=n=>n<1?ui('此处'):n>999?(n/1000).toFixed(1)+' km':Math.round(n)+' m'
const compass=['N','NE','E','SE','S','SW','W','NW']
const dirs=['北','东北','东','东南','南','西南','西','西北']
function node(type,text){
 const v=document.createElement(type)
 if(text!==undefined)v.textContent=text
 return v
}
export class CampusAtlas{
 constructor(state,locations,jump,tip,stop,world){
  this.state=state;this.tip=tip;this.jump=jump;this.stop=stop
  this.dialog=el('atlas');this.paper=el('paper');this.pocket=el('pocket')
  this.list=el('atlasResults');this.query=el('find')
  this.focus=-1;this.last=0;this.pinned=false;this.s=2
  this.places=important.map((title,rank)=>{
   const i=locations.findIndex(q=>q[0]===title)
   if(i<0)throw Error('没有对应的校园坐标 '+title)
   const [original,x,y]=locations[i]
   const name=original.replace(/ · (Lower Court|Approach)$/,'')
   const [,type,aliases]=classes.find(([re])=>re.test(name))||[0,'pin','']
   const pin=node('button'),dot=node('i'),caption=node('span',name)
   const row=node('button'),metres=node('small')
   const place={name,x,y,i,rank,pin,row,metres,
    words:normal(name+' '+aliases+(name==='Usen Castle'?'尤森城堡 厄森城堡 旧城堡':'')+(name==='Chum’s'?'chums 咖啡厅 酒吧':'')+(name==='Chapel Pond'?'三教堂池塘 Three Chapels':'')+(name==='Usdan Student Center'?'乌斯丹':'')+(name==='Shapiro Campus Center'?'夏皮罗 SCC':'')+(name==='Kane Reflecting Pool'?'倒影池':'')+(name.includes('Bridge')?'天桥':'')+(name.includes('Steps')?'台阶':'')+(name.includes('Lot')?'停车场':''))}
   pin.className='poi '+type
   pin.setAttribute('aria-label',(english?'Go to ':'前往 ')+name)
   pin.dataset.destination=row.dataset.destination=i
   dot.appendChild(icon(type));pin.append(dot,caption)
   row.append(icon(type),node('span',name),metres)
   for(const b of [row,pin]){
    const hint=kind=>{
     this.tip?.select(i,x,y,kind)
     this.highlight(place,b===row)
    }
    const leave=kind=>{
     this.tip?.leave(i,kind)
     row.classList.remove('peek');pin.classList.remove('peek')
    }
    b.onfocus=()=>hint('focus')
    b.onblur=()=>leave('focus')
    b.onpointerenter=e=>{if(e.pointerType!=='touch'&&!this.drag)hint('pointer')}
    b.onpointerleave=()=>leave('pointer')
    b.onclick=e=>{e.stopPropagation();if(!this.didDrag)this.go(i)}
   }
   el('markers').append(pin)
   return place
  })
  this.empty=node('p',ui('没有找到地标，请换个名称试试。'))
  this.byId=new Map(this.places.map(p=>[p.i,p]))
  this.names=new Wayfinding(this.places,locations,world)
  this.pond=this.places.find(q=>q.name==='Chapel Pond')
  this.hook()
 }
 get open(){return this.dialog.open}
 hook(){
  const p=this.paper,s=this.state
  el('pinMini').onclick=()=>this.pin()
  this.pocket.onclick=el('atlasOpen').onclick=()=>this.show()
  el('closeAtlas').onclick=()=>this.close()
  el('follow').onclick=()=>this.center()
  el('overview').onclick=()=>this.overview()
  el('larger').onclick=()=>this.zoom(1.55)
  el('smaller').onclick=()=>this.zoom(1/1.55)
  this.dialog.oncancel=e=>{e.preventDefault();this.close()}
  this.dialog.addEventListener('click',e=>{
   if(e.target!==this.dialog)return
   const r=this.dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.close()
  })
  this.query.oninput=()=>this.filter(true)
  this.query.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Enter'&&this.matches.length){e.preventDefault();this.go(this.matches[0].i)}
   if(e.key==='ArrowDown'&&this.matches.length){e.preventDefault();this.matches[0].row.focus()}
  }
  this.list.onkeydown=e=>{
   const i=this.matches.findIndex(q=>q.row===e.target)
   if(i<0||!['ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault()
   const next=clamp(i+(e.key==='ArrowDown'?1:-1),-1,this.matches.length-1)
   if(next===-1)this.query.focus();else this.matches[next].row.focus()
  }
  p.onwheel=e=>{
   e.preventDefault()
   const r=p.getBoundingClientRect()
   this.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-182,182)*.00252),e.clientX-r.left,e.clientY-r.top)
  }
  p.ondblclick=e=>{
   if(e.target.closest('button'))return
   const r=p.getBoundingClientRect()
   this.zoom(1.65,e.clientX-r.left,e.clientY-r.top)
  }
  p.onpointerdown=e=>{
   this.didDrag=false
   if(e.button!==0||e.target.closest('button'))return
   p.setPointerCapture(e.pointerId)
   this.drag=[e.clientX,e.clientY,this.x,this.y,e.pointerId]
  }
  p.onpointermove=e=>{
   if(!this.drag||this.drag[4]!==e.pointerId)return
   const [a,b,x,y]=this.drag,dx=e.clientX-a,dy=e.clientY-b
   if(Math.abs(dx)+Math.abs(dy)>3)this.didDrag=true
   this.x=x-dx/this.s;this.y=y+dy/this.s
   this.follow=false;this.layout()
  }
  p.onpointerup=p.onlostpointercapture=p.onpointercancel=()=>{
   this.drag=null;this.didDrag=false
  }
  p.onkeydown=e=>{
   if(e.ctrlKey||e.metaKey)return
   const shift={ArrowUp:[0,1],ArrowLeft:[-1,0],ArrowDown:[0,-1],ArrowRight:[1,0]}[e.code]
   if(shift){
    e.preventDefault();this.follow=false
    this.x+=shift[0]*68/this.s;this.y+=shift[1]*68/this.s;this.layout()
   }else if(e.key==='+'||e.key==='=')this.zoom(1.55)
   else if(e.key==='-')this.zoom(1/1.55)
   else if(e.key==='Home')this.center()
  }
  new ResizeObserver(()=>{if(this.open){this.measure();this.layout()}}).observe(p)
 }
 pin(){
  this.pinned=!this.pinned
  el('pinMini').setAttribute('aria-pressed',String(this.pinned))
  if(this.pinned){
   const m=el('miniPlate')
   m.style.background='url(assets/atlas/pocket.webp) center / 100% 100%'
   m.style.width=1200*1.28+'px';m.style.height=1088*1.28+'px'
  }
  this.pocket.hidden=!this.pinned
  this.tick(performance.now(),true)
 }
 show(){
  if(this.open||!this.state.ready)return
  if(document.pointerLockElement)document.exitPointerLock()
  this.state.keys={};this.state.vel.set(0,0)
  el('prefs').hidden=el('places').hidden=true
  this.query.value=''
  this.dialog.showModal()
  if(!el('plate').hasAttribute('src'))el('plate').src='assets/atlas/campus.webp'
  this.measure();this.center(false);this.filter(false)
  this.paper.focus({preventScroll:true})
  this.tick(performance.now(),true)
 }
 close(jumping=false){
  if(!this.open)return
  this.dialog.close();this.state.keys={}
  if(!jumping)this.tip?.stop('map')
  this.drag=null;this.focus=-1;this.didDrag=false
 }
 go(i){
  if(!this.open||!this.byId.has(i))return
  this.stop()
  this.close(true)
  this.jump(i).catch(e=>console.error(e))
  this.tick(performance.now(),true)
 }
 keys(e){
  const typing=this.open&&e.target===this.query
  if(this.open&&e.code==='Escape'){
   if(!e.isComposing){e.preventDefault();this.close()}
   return true
  }
  if(typing||e.isComposing)return true
  if(e.code==='KeyM'||e.code==='KeyN'){
   if(e.repeat)return true
   e.preventDefault()
   if(e.code==='KeyN')this.pin()
   else this.open?this.close():this.show()
   return true
  }
  return this.open&&!/^Key[WASD]$|^Shift(Left|Right)$/.test(e.code)
 }
 measure(){
  this.w=this.paper.clientWidth;this.h=this.paper.clientHeight
  this.min=Math.min(this.w/1200,this.h/1088)
  this.max=9
 }
 center(draw=true){
  this.follow=true;this.x=this.state.x;this.y=this.state.y
  this.s=clamp(Math.min(this.h,this.w)/253,1.55,3.4)
  if(draw)this.layout()
 }
 overview(){
  this.s=this.min;this.follow=false;this.x=120;this.y=-224
  this.layout()
 }
 zoom(ratio,u=this.w*.5,v=this.h*.5){
  const next=clamp(this.s*ratio,this.min,this.max)
  this.x+=(u-this.w*.5)*(1/this.s-1/next)
  this.y-=(v-this.h*.5)*(1/this.s-1/next)
  this.follow=false;this.s=next
  if(this.s===this.min)this.overview();else this.layout()
 }
 filter(move){
  const word=normal(this.query.value)
  this.matches=this.places.filter(q=>q.words.includes(word))
  this.focus=-1
  for(const q of this.places){q.hit=q.words.includes(word);q.row.classList.remove('peek');q.pin.classList.remove('peek')}
  this.destinations()
  if(!word){
   this.matches.sort((a,b)=>a.dist-b.dist||Number(b.i===this.state.index)-Number(a.i===this.state.index))
  }else{
   this.matches.sort((a,b)=>(normal(a.name)===word?-3:normal(a.name).startsWith(word)?-1:0)-
                           (normal(b.name)===word?-3:normal(b.name).startsWith(word)?-1:0)||a.rank-b.rank)
  }
  el('matchCount').textContent=english?(word?'Matches · ':'Places · ')+this.matches.length:(word?'找到 ':'主要地标 · ')+this.matches.length+' 处'
  this.list.replaceChildren(...(this.matches.length?this.matches.map(q=>q.row):[this.empty]))
  this.list.scrollTop=0
  if(move&&word&&this.matches.length){
   const a=this.matches[0]
   this.x=a.x;this.y=a.y;this.focus=a.i;this.follow=false
   this.s=Math.max(3,this.s)
  }else if(move)this.center(false)
  this.layout()
 }
 destinations(){
  for(const q of this.places){
   q.dist=Math.hypot(this.state.x-q.x,this.state.y-q.y)
   const label=distance(q.dist)
   if(q.metres.textContent!==label)q.metres.textContent=label
  }
 }
 highlight(q,row){
  if(this.focus!==q.i){
   this.focus=q.i
   if(row){
    if(q.pin.hidden||Math.abs(this.x-q.x)*this.s>this.w*.45||Math.abs(this.y-q.y)*this.s>this.h*.42){
     this.x=q.x;this.y=q.y;this.follow=false
    }
    this.layout()
   }
  }
  q.pin.classList.add('peek');q.row.classList.add('peek')
 }
 layout(){
  if(!this.open||!this.matches)return
  const w=this.w,h=this.h,s=this.s=clamp(this.s,this.min,this.max)
  // At the campus edges leave a margin for the nearest landmark.
  this.x=clamp(this.x,-480,720);this.y=clamp(this.y,-768,320)
  const x=w/2-this.x*s,y=h/2+this.y*s
  const plate=el('plate')
  plate.style.width=1200*s+'px';plate.style.height=1088*s+'px'
  plate.style.transform='translate3d('+(x-480*s)+'px,'+(y-320*s)+'px,0)'
  const length=[5,10,20,25,50,100,200].filter(n=>n*s<108).at(-1)||5
  const ruler=el('ruler')
  ruler.style.width=length*s+'px';ruler.textContent=length+' m'
  el('smaller').disabled=s<=this.min+.001
  el('larger').disabled=s>=this.max-.001
  const used=[[w-77,0,w,77],[0,0,59,76],[w-80,h-283,w,h],[0,h-71,186,h],[w*.5-Math.min(w*.3,138),8,w*.5+Math.min(w*.3,138),58]]
  const overlap=(l,t,r,b)=>used.some(q=>q[0]<r&&l<q[2]&&q[1]<b&&t<q[3])
  const shown=[],selected=this.byId.get(this.focus)
  const landed=this.byId.get(this.state.index)
  const chosen=selected?.hit?selected:landed?.dist===0&&landed.hit?landed:null
  // Menu order can change without burying the pond under a nearby chapel.
  const priority=chosen||this.byId.get(this.near?.i)
  const ordered=[...new Set([priority,this.pond,...this.places].filter(Boolean))]
  for(const q of ordered){
   const u=x+q.x*s,v=y-q.y*s,hot=q===selected
   const pin=q.pin,extent=14
   if(!q.hit||u<10||u>w-10||v<10||v>h-10||
      (!hot&&overlap(u-extent,v-extent,u+extent,v+extent))){
    pin.hidden=true;continue
   }
   pin.hidden=false;pin.classList.remove('named')
   pin.style.transform='translate3d('+(u-15)+'px,'+(v-15)+'px,0)'
   pin.classList.toggle('west',u>w*.6)
   shown.push([q,u,v])
   used.push([u-extent,v-extent,u+extent,v+extent])
  }
  for(const [q,u,v] of shown){
   const rank=q.rank
   if(q!==selected&&q!==this.pond&&rank>13&&s<1.2)continue
   const size=16+q.name.length*7.1
   for(const side of (u+size+30<w?[1,-1]:[-1,1])){
    const l=side===1?u+17:u-17-size
    if(l<6||l+size>w-6||overlap(l,v-14,l+size,v+14))continue
    q.pin.classList.add('named');q.pin.classList.toggle('west',side===-1)
    used.push([l,v-14,l+size,v+14]);break
   }
  }
  this.marker()
 }
 marker(){
  const {x,y,az}=this.state
  const u=this.w*.5+(x-this.x)*this.s,v=this.h*.5-(y-this.y)*this.s
  el('you').style.transform='translate('+(u-10)+'px,'+(v-10)+'px) rotate('+az+'deg)'
 }
 locate(landed=false){
  const {x,y}=this.state
  if(!landed&&this.near&&(this.east-x)**2+(this.north-y)**2<.09)return false
  this.east=x;this.north=y
  const nearest=this.names.closest(x,y,landed?undefined:this.near)
  if(nearest!==this.near){
   this.near?.button?.removeAttribute('aria-current')
   this.near=nearest
   nearest.button?.setAttribute('aria-current','location')
   this.state.placeName=nearest.name
   el('place').textContent=nearest.name
   el('placeContext').textContent=nearest.name==='Brandeis University'?'SOUTH STREET  ·  MAIN ENTRANCE':'BRANDEIS UNIVERSITY'
  }
  return true
 }
 tick(ms,force=false){
  if(!force&&ms-this.last<50)return
  this.last=ms
  const moved=this.locate()
  if(!this.open&&(!this.pinned||this.state.clean))return
  const {x,y,az}=this.state
  if(this.open&&(moved||force))this.destinations()
  const dir=(english?compass:dirs)[(Math.round(az/45)%8+8)%8]
  if(this.open){
   const label=this.near.name+(english?' · Facing ':' 附近  ·  朝')+dir
   if(el('bearing').textContent!==label)el('bearing').textContent=label
   if(this.follow&&Math.hypot(x-this.x,y-this.y)*this.s>Math.min(this.w,this.h)*.29){
    this.x=x;this.y=y;this.layout()
   }else this.marker()
  }
  if(!this.pinned||this.state.clean)return
  const m=el('miniPlate')
  m.style.transform='translate3d('+(this.pocket.clientWidth/2-(x+480)*1.28)+'px,'+(this.pocket.clientHeight/2-(320-y)*1.28)+'px,0)'
  el('miniArrow').style.transform='translate(-50%,-50%) rotate('+az+'deg)'
  const mini=this.near.name+'  ·  '+dir
  if(el('miniName').textContent!==mini)el('miniName').textContent=mini
 }
}

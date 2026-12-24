// A bounded fresh-profile walk. This is not a stress test or a hardware-controller test.
// WALK_OFFLINE=1 routes even HTTP through a loopback allowlist (disables HTTP cache).
import {visit,pause,record} from './browser.mjs'
import assert from 'node:assert/strict'

const offline = process.env.WALK_OFFLINE==='1'
const denied=[]
async function before(page){
  if (offline) await page.context().route('**/*',intercept=>{
    const url = new URL(intercept.request().url())
    if (url.protocol==='http:'&&url.hostname==='127.0.0.1')return intercept.continue()
    denied.push(url.protocol)
    return intercept.abort()
  })
  await page.addInitScript(()=>{
    // Only the browser-facing Gamepad API is stubbed. Polling, dead zones,
    // arming, menu dispatch, collision response and reset run in app code.
    window.testPad={index:0,id:'Test Standard Controller',mapping:'standard',connected:false,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>testPad.connected?[testPad]:[]})
  })
}
const {page,meta,close,requests} = await visit({before})
const report={...meta,offline,denied,placeCount:meta.places,inputs:{},places:[],audio:[],motion:[],changes:[]}
const key=key=>page.keyboard.press(key)
const loc=()=>page.evaluate(()=>[campus.state.x,campus.state.y,campus.state.az,campus.state.pitch])
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const waitFor=fn=>page.waitForFunction(fn,null,{timeout:30000})
async function checkSite(label) {
  const site=await page.evaluate(()=>{
    const {renderer,state:s,atlas}=campus,gl=renderer.getContext()
    return {index:s.index,x:s.x,y:s.y,title:document.querySelector('#place').textContent,
      night:s.night,glError:gl.getError(),lost:gl.isContextLost(),map:!!atlas.open}
  })
  assert.equal(site.glError,0)
  assert.equal(site.lost,false)
  assert.equal(site.map,false)
  report.places.push({label,...site})
}
async function arrive(id, viaMap=false){
  const name=await page.evaluate(i=>campus.locations[i][0],id)
  if (viaMap) {
    await key('m')
    await page.waitForSelector('#atlas[open]')
    await page.click('#overview')
    await page.fill('#find',name.slice(0,4))
    await page.click('#atlasResults button[data-destination="'+id+'"]')
  }else{
    await page.click('#locate')
    await page.click('#list button[data-destination="'+id+'"]')
  }
  await page.waitForFunction(id=>campus.state.index===id,id)
  await pause(page,1350)
  const point=await page.evaluate(i=>campus.locations[i].slice(1),id)
  assert.ok(dist(point,await loc())<.2,'Arrival at '+name)
  await checkSite(name)
}
async function sample(name,ms){
  const trace=await page.evaluate(ms=>new Promise(resolve=>{
    const gaps=[]
    let first, previous
    function tick(now) {
      if(previous!==undefined) gaps.push(now-previous)
      first??=now
      previous=now
      if(now-first<ms) return requestAnimationFrame(tick)
      resolve(gaps)
    }
    requestAnimationFrame(tick)
  }),ms)
  const sorted=trace.slice().sort((a,b)=>a-b)
  const quantile=q=>+sorted[Math.ceil(q*sorted.length)-1].toFixed(2)
  const duration=trace.reduce((a,b)=>a+b,0)
  const row={name,ms:Math.round(duration),intervals:trace.length,
    hz:+(1000*trace.length/duration).toFixed(1),median:quantile(.5),p95:quantile(.95),p99:quantile(.99),
    max:quantile(1),over20:trace.filter(v=>v>20).length,over50:trace.filter(v=>v>50).length}
  report.motion.push(row)
  await record(name+'.json',trace.map(v=>+v.toFixed(3)))
  console.log('Motion',row)
}

async function measureMix(){
  await waitFor(()=>campus.sound.music?.currentTime>0 && !campus.sound.music.paused)
  const reading=await page.evaluate(async()=>{
    const s=campus.sound
    const analysers=['score','atmos','output'].map(k=>{
      const node=s.ctx.createAnalyser()
      node.fftSize=2048
      s[k].connect(node)
      return {bus:k,node,max:0}
    })
    const data=new Float32Array(2048)
    const before=s.music.currentTime
    for(let i=0;i<35;i++){
      await new Promise(r=>setTimeout(r,30))
      for (const m of analysers) {
        m.node.getFloatTimeDomainData(data)
        for (const v of data)m.max=Math.max(m.max,Math.abs(v))
      }
    }
    const peaks={}
    for(const {bus,node,max} of analysers){s[bus].disconnect(node);peaks[bus]=+max.toFixed(6)}
    return {night:campus.state.night,track:s.music.currentSrc.split('/').pop(),peaks,
      steps:s.stats.stepCount,snow:[...s.stats.snow],buffers:Object.keys(s.buffers),
      progress:+(s.music.currentTime-before).toFixed(2),context:s.ctx.state,failures:s.stats.fail}
  })
  report.audio.push(reading)
  assert.equal(reading.context,'running')
  assert.equal(reading.track,reading.night?'snow-glass.mp3':'west-steps.mp3')
  assert.ok(reading.progress>.25&&Object.values(reading.peaks).every(x=>x>0),'Silent or stalled bus')
  assert.deepEqual(reading.failures,[])
}

async function toggleNight(night){
  const position=await loc()
  const t=await page.evaluate(()=>performance.now())
  await key('l')
  await page.waitForFunction(flag=>campus.state.night===flag,night,{timeout:90000})
  const ms=Math.round(await page.evaluate(()=>performance.now())-t)
  const drift=dist(await loc(),position)
  assert.ok(drift<.08)
  report.changes.push({night,ms,drift})
  await pause(page,1800)
  await waitFor(()=>campus.sound.music?.currentSrc.includes(campus.state.night?'snow-glass':'west-steps'))
}
async function padCheck() {
  const start=await loc()
  await page.evaluate(()=>{testPad.connected=true;testPad.axes=[.06,-.07,.07,.04]})
  await waitFor(()=>campus.pad.sample.ready)
  await pause(page,440)
  assert.deepEqual(await loc(),start,'Drift while centred')
  await page.evaluate(()=>{
    testPad.axes=[0,-.87,.5,0]
    testPad.buttons[7]={value:1,pressed:true,touched:true}
  })
  await waitFor(()=>campus.pad.active&&campus.pad.axes.fast)
  await pause(page,770)
  await page.evaluate(()=>{testPad.connected=false})
  await waitFor(()=>campus.pad.condition==='lost')
  const end=await loc()
  const d=dist(start,end)
  assert.ok(d>.2&&Math.abs(end[2]-start[2])>.1,'Stick travel or turn '+[start,end])
  await pause(page,350)
  assert.deepEqual(await loc(),end,'Disconnect must stop motion')
  await page.evaluate(()=>{testPad.connected=true})
  await waitFor(()=>campus.pad.slot===0)
  await pause(page,380)
  assert.deepEqual(await loc(),end,'Held controls must not rearm')
  await page.evaluate(()=>{
    testPad.axes=[0,0,0,0]
    testPad.buttons[7]={value:0,pressed:false,touched:false}
  })
  await waitFor(()=>campus.pad.sample.ready)
  await page.evaluate(()=>{testPad.buttons[3]={value:1,pressed:true,touched:true}})
  await waitFor(()=>campus.atlas.open)
  await page.evaluate(()=>{testPad.connected=false})
  await waitFor(()=>campus.pad.slot===null)
  await key('Escape')
  await waitFor(()=>!campus.atlas.open)
  report.inputs.simulatedPad={metres:+d.toFixed(3),yaw:+(end[2]-start[2]).toFixed(3),
    centred:true,stopped:true,rearm:true,map:true}
}

try{
  assert.equal(meta.place,115)
  assert.equal(meta.places,32)
  assert.equal(meta.high,true)
  await pause(page)
  await checkSite('Entrance')
  await page.click('#settings')
  await waitFor(()=>campus.sound.ctx?.state==='running'&&campus.sound.buffers.shoe)
  const pos=await loc()
  await page.click('#language')
  assert.equal(await page.locator('#go').innerText(),'自动漫游')
  await page.click('#language')
  assert.deepEqual(await loc(),pos)
  const testLevels=async value=>{
    await page.evaluate(v=>{
      for(const id of ['bgm','ambience','feet']){
        const f=document.getElementById(id)
        f.value=v??f.defaultValue
        f.dispatchEvent(new Event('input',{bubbles:true}))
      }
    },value)
    await pause(page,700)
    return page.evaluate(()=>['score','atmos','steps'].map(k=>+campus.sound[k].gain.value.toFixed(4)))
  }
  const soft=await testLevels(11),normal=await testLevels(null)
  assert.ok(normal.every((v,i)=>v>soft[i]*2))
  report.inputs.mixer={soft,normal}
  await page.click('#settings')
  await page.mouse.move(1470,530)
  await page.mouse.down()
  await page.mouse.move(635,435,{steps:16})
  await page.mouse.up()
  const view=await loc()
  assert.ok(Math.abs(view[2]-pos[2])>1)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await sample('october-walk',4050)
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  assert.equal(await page.evaluate(()=>campus.state.briskHeld),true)
  await key('q')
  await pause(page,610)
  const travel=dist(view,await loc())
  assert.ok(travel>4)
  assert.ok(await page.evaluate(()=>!campus.state.briskHeld && campus.sound.stats.stepCount>0))
  report.inputs.keyboard={metres:+travel.toFixed(3),shiftLatch:true,dragDegrees:+(view[2]-pos[2]).toFixed(3)}
  await measureMix()
  await padCheck()
  console.log('Input checks passed')
  await key('t')
  await waitFor(()=>campus.state.playing&&campus.state.t>.35)
  const first=await loc()
  await sample('october-guided',6200)
  assert.ok(dist(first,await loc())>.35)
  await key('t')
  assert.equal(await page.evaluate(()=>campus.state.playing),false)
  for (const id of [11,61,14,21,81,32,1,3,2,0])await arrive(id,id===11||id===0)
  await page.evaluate(async()=>{await campus.pose(...campus.locations[31].slice(1))})
  await pause(page,1500)
  await checkSite('Light of Reason')
  await toggleNight(true)
  await checkSite('Light of Reason, December')
  await page.keyboard.down('w')
  await sample('winter-walk',4200)
  await page.keyboard.up('w')
  await pause(page,800)
  await measureMix()
  await arrive(0)
  await key('t')
  await waitFor(()=>campus.state.playing&&campus.state.t>.35)
  await sample('winter-guided',6200)
  await key('t')
  await toggleNight(false)
  await checkSite('October restored')
  await measureMix()
  assert.deepEqual(denied,[])
  assert.deepEqual(meta.blocked,[])
  assert.deepEqual(meta.errors,[])
  report.ok=true
  console.log('Walk complete.',requests.size,'distinct resources.',report.changes)
} catch(err) {
  report.failure=err.message.split('\n')[0].slice(0,150)
  console.error(report.failure,meta.errors.slice(0,2))
  throw err
} finally {
  await record('walk.json',{...report,requests:requests.size})
  await close()
}

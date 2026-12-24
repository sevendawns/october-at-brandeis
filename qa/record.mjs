// Record actual canvas frames. Do not advance simulation time by hand.
// Each shot gets its own video, so scene setup and the transitions are not timings.
import {visit, pose, season, pause, record, output} from './browser.mjs'
import {prepareCamera, recordCamera} from './camera60.mjs'
import {poseAt} from '../web/itinerary.js'
import {open, mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const clips = [
  ['SeatAndPond', 7, 6, false],
  ['stone', 0.4, 6, false],
  ['castlePath', 56, 7, false],
  ['libraryReturn', 2.5, 6, false],
  ['northbank', 14.3, 6, false],
  ['october', 32.4, 6, false],
  ['lamps', 0, 5.5, true],
  ['shore', 0, 9, true]
]
const shore = [
  [0, -22.28,27.32,137.4,1], [2.5,-20.07,24.98,135.1,5],
  [5.8,-16.72,22.47,131.3,11.5], [7.65,-14.66,21.58,132.2,15.3],
  [10.5,-14.66,21.58,132.2,15.3]
]
const camera60 = process.argv.includes('--camera60')
const selected = process.argv.slice(2).filter(x=>x!=='--camera60')
if(selected.some(name=>!clips.some(([key])=>key===name)))throw Error('Unknown shot')
const {page, meta, close} = await visit({
  search:'?clean&lang=en',
  before:camera60 ? page=>page.addInitScript(prepareCamera) : undefined
})
let out
const takes=[]
try {
  await mkdir(output,{recursive:true})
  await page.exposeFunction('writeVideoChunk',async chunk=>{
    await out.writeFile(Buffer.from(chunk,'base64'))
  })
  for(const [index, [name,start,seconds,night]] of clips.entries()) {
    if(selected.length && !selected.includes(name))continue
    await season(page,night)
    const route = name==='shore' ? shore : await page.evaluate(async n=>
      (await fetch('assets/routes/'+n+'.json')).json(),name)
    await pose(page,poseAt(route,start))
    await pause(page,900)
    const file = String(index+1).padStart(2,'0')+'-'+name+(camera60?'.h264':'.webm')
    out = await open(join(output,file),'w')
    try {
      if(camera60) {
        const trim = index === 0 ? 0.9 : 0.06
        const duration = index === 0 ? 5 : name === 'shore' ? 9.1 : seconds
        const count = Math.round(duration*60)
        const take = await page.evaluate(recordCamera,{route,start,trim,count})
        assert.equal(take.camFrames.length,count)
        for(const [i,shot] of take.camFrames.entries()) {
          const expected = poseAt(route,start+(trim+i/60))
          assert.ok(shot.every((value,j)=>Math.abs(value-expected[j])<1e-6),'Camera pose changed')
        }
        const maxLag = Math.max(...take.stamps.map((ms,i)=>ms-1000*(trim+i/60)))
        console.log(file,count+' frames, peak capture delay '+maxLag.toFixed(1)+' ms')
        takes.push({file,night,start,seconds:duration,...take})
        continue
      }
      const take=await page.evaluate(async ({route,start,seconds})=>{
        const {state, renderer, stop, frames}=campus
        const stream=renderer.domElement.captureStream(30)
        const mimeType='video/webm;codecs=vp9'
        const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:18_000_000})
        let write=Promise.resolve()
        rec.ondataavailable = e => {
          if(!e.data.size)return
          write=write.then(async()=>{
            const encoded=await new Promise((resolve,reject)=>{
              const rd=new FileReader()
              rd.onload=()=>resolve(rd.result)
              rd.onerror=()=>reject(rd.error)
              rd.readAsDataURL(e.data)
            })
            await window.writeVideoChunk(encoded.split(',')[1])
          })
        }
        const finished=new Promise((resolve,reject)=>{
          rec.onstop=()=>resolve(write)
          rec.onerror=e=>reject(e.error)
        })
        Object.assign(state,{custom:route,t:start,playing:true})
        const f=frames(), t=performance.now()
        rec.start(500)
        await new Promise(resolve=>setTimeout(resolve,1000*seconds+200))
        const result={frames:frames()-f,ms:Math.round(performance.now()-t),sim:state.t-start}
        rec.stop()
        stop()
        delete state.custom
        await finished
        for(const track of stream.getTracks())track.stop()
        return result
      },{route,start,seconds})
      console.log(file,take)
      takes.push({file,night,start,seconds,...take})
    }finally{await out.close()}
  }
  await record('takes.json',{...meta,takes})
  assert.deepEqual(meta.errors,[])
  assert.deepEqual(meta.blocked,[])
} finally {await close()}

// Camera positions in the campus survey frame: east, north, azimuth, pitch.
// Numeric entries are saved viewpoints, including a few off the public menu.
// Let the normal streaming, wind and temporal passes run between pictures.
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {visit, pose, season, pause, output,record} from './browser.mjs'
import assert from 'node:assert/strict'

export const views = {
  october: {
    entrance:115, pond:[-17.192,14.427,126.419,-2.072],
    castle:[350.54,-190.57,43,16.5], arch:[346.05,-116.867,113.924,9.139],
    coffee:61, library:[168.716,-96.573,14.693,1.08], mandel:21, science:81,
    chapel:[12.735,13.204,228.512,-.944], rose:32, walkway:[-25.264,-8.277,103.448,-1.15]
  },
  december: {
    lights:31, silver:[-14.66,21.58,132.2,15.3], roseAfterDark:32, court:14, winterCastle:11
  }
}
export async function gallery({base, publication=false}={}) {
  const width=publication?2304:1600,height=publication?1296:900
  const {page,close,meta,requests}=await visit({width,height,base,search:'?clean&lang=en'})
  const shots = {}
  try {
    await mkdir(output,{recursive:true})
    for(const [month,list] of Object.entries(views)){
      await season(page,month==='december')
      for(const [name,target] of Object.entries(list)){
        await pose(page,target)
        const ext=publication?'jpg':'png'
        const path=join(output,name+'.'+ext)
        const point=await page.evaluate(()=>{
          const {state:s,renderer:r}=campus
          const gl=r.getContext()
          return {x:s.x,y:s.y,az:s.az,pitch:s.pitch,night:s.night,gl:gl.getError(),lost:gl.isContextLost()}
        })
        assert.equal(point.gl,0)
        assert.equal(point.lost,false)
        shots[name]=point
        await page.screenshot({path,...(publication?{quality:94}:{})})
      }
    }
    if(publication){
      await season(page,false)
      await page.setViewportSize({width:2460,height:1130})
      await pose(page,views.october.pond)
      await pause(page)
      await page.screenshot({path:join(output,'cover.jpg'),quality:96})
      await page.setViewportSize({width:1728,height:972})
      await page.evaluate(()=>campus.clean(false))
      await page.keyboard.press('m')
      await page.waitForSelector('#atlas[open]')
      await page.click('#overview')
      await pause(page)
      await page.screenshot({path:join(output,'atlas.jpg'),quality:93})
    }
    await record('gallery.json',{...meta,requests:requests.size,shots})
    assert.deepEqual(meta.errors,[])
    assert.deepEqual(meta.blocked,[])
    console.log(Object.keys(shots).length,'views,',requests.size,'local resources')
  } finally {await close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await gallery({publication:process.argv.includes('--publish-size')})

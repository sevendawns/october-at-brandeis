// Use a fresh profile, an actual desktop GPU and only the local origin.
// OS audio is muted. AudioContext, HTMLMediaElement and the mixer still run.
import {chromium} from 'playwright-core'
import {serve} from '../lib/host.mjs'
import {freemem} from 'node:os'
import {mkdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
export const output = resolve(process.env.WALK_RESULTS || 'results')
export async function record(file, data) {
  await mkdir(output, {recursive:true})
  await writeFile(resolve(output,file),JSON.stringify(data,null,2)+'\n')
}
export async function visit({width=1920,height=1080,base,search='?lang=en',before}={}) {
  const host = base ? null : await serve()
  const url = base || host.url
  if (new URL(url).hostname !== '127.0.0.1') throw Error('Run these checks locally.')
  const errors = [], warnings = [], requests = new Set(), blocked = [], aborted = []
  const channel = process.env.WALK_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chrome')
  const flags = ['--enable-gpu','--mute-audio','--disable-background-networking','--disable-extensions']
  if (process.platform === 'win32') flags.push('--use-angle=d3d11')
  let browser, page, guard
  async function close(){
    clearInterval(guard)
    try {await browser?.close()} finally {await host?.close()}
  }
  try {
    browser = await chromium.launch({channel,headless:true,args:flags})
    page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'en-US',serviceWorkers:'block'})
    guard = setInterval(()=>{if(freemem() < 1024**3) {
      clearInterval(guard)
      errors.push('System memory reserve below 1 GiB')
      page.close().catch(()=>{})
    }},1500)
    page.setDefaultTimeout(15000)
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(8192))
    const clean = s => s.replaceAll(url,'./').slice(0,220)
    page.on('pageerror',e=>errors.push(clean(e.message)))
    page.on('console',m=>{
      if (m.type()==='error'||/INVALID_(?:VALUE|ENUM|OPERATION)|failed to compile|OUT_OF_MEMORY/.test(m.text()))
        errors.push(clean(m.text()))
      else if (m.type()==='warning' && warnings.length<8) warnings.push(clean(m.text()))
    })
    page.on('request',req=>{
      if (req.url().startsWith(url)) requests.add(clean(req.url()).split('?')[0])
    })
    page.on('response',res=>{if(res.status()>=400) errors.push(res.status()+' '+clean(res.url()))})
    page.on('requestfailed',req=>{
      const text = clean(req.url()) + ' ' + req.failure()?.errorText
      if (text.includes('ERR_ABORTED')) aborted.push(text)
      else errors.push(text)
    })
    // A wildcard route disables the HTTP cache. Keep that out of timings.
    const session = await page.context().newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.setBlockedURLs',{urls:['https://*','ws://*','wss://*']})
    page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'+url)&&!r.url().startsWith('data:'))blocked.push(new URL(r.url()).protocol)})
    if(before) await before(page)
    await page.goto(url+search,{waitUntil:'domcontentloaded',timeout:45000})
    await page.waitForFunction(()=>window.campus?.state.ready||/failed|could not|失败/i.test(document.querySelector('#status')?.textContent),null,{timeout:150000})
    const meta = await page.evaluate(()=>{
      if(!window.campus) throw Error(document.querySelector('#status').textContent)
      const {state,renderer,atlas}=campus, gl=renderer.getContext()
      const info=gl.getExtension('WEBGL_debug_renderer_info')
      return {size:[gl.drawingBufferWidth,gl.drawingBufferHeight],high:state.high,
        webgl:gl.getParameter(gl.VERSION),gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'not reported',
        readyMs:Math.round(state.first),place:state.index,places:atlas.places.length}
    })
    Object.assign(meta,{browser:browser.version(),channel,blocked,errors,warnings,aborted})
    return {page,meta,close,requests,session}
  }catch(e){await close();throw Error([e.message,...errors.slice(0,4)].join('\n'))}
}

export async function pause(page, ms=1200, frames=24) {
  await page.evaluate(([ms,frames])=>new Promise(resolve=>{
    const start=performance.now()
    function tick(now){if(--frames<=0&&now-start>=ms)resolve();else requestAnimationFrame(tick)}
    requestAnimationFrame(tick)
  }),[ms,frames])
}

export async function pose(page, target) {
  await page.evaluate(async target=>{
    const {locations,pose,clean}=campus
    clean(true)
    const p=typeof target==='number'?locations[target].slice(1):target
    await pose(...p)
  },target)
  await pause(page)
}

export async function season(page,night) {
  const done = await page.evaluate(async night=>{
    if(campus.state.night!==night) await campus.season.set(night)
    return campus.state.night===night
  },night)
  if(!done) throw Error('Season did not change')
  await pause(page)
}

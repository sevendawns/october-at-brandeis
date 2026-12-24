// Developer check for the extracted Windows player. Also run the native
// launcher's --check independently to exercise its path and file handling.
import {_electron as electron} from 'playwright-core'
import {resolve,join,dirname,basename} from 'node:path'
import {mkdtemp,rm,realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {record,pause} from './browser.mjs'
import assert from 'node:assert/strict'

if (process.platform!=='win32'||!process.argv[2])throw Error('Expected the extracted Windows application directory')
const root=resolve(process.argv[2])
const temporary=await realpath(tmpdir())
const profile=await mkdtemp(join(temporary,'OctoberQA-'))
let desktop
const log={errors:[],requests:0,external:[]}
try {
  desktop=await electron.launch({
    executablePath:join(root,'Runtime','electron.exe'),cwd:profile,timeout:45000,
    env:{...process.env,LOCALAPPDATA:profile},
    args:['--qa-window','--mute-audio','--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
      '--disable-features=CalculateNativeWinOcclusion']
  })
  const page=await desktop.firstWindow()
  page.on('pageerror',e=>log.errors.push(e.message.slice(0,130)))
  page.on('console',m=>{if(m.type()==='error')log.errors.push(m.text().slice(0,130))})
  page.on('request',r=>{
    if(r.url().startsWith('http://127.0.0.1:'))log.requests++
    else if(!/^(?:data|blob):/.test(r.url()))log.external.push(new URL(r.url()).protocol)
  })
  page.on('response',r=>{if(r.status()>=400)log.errors.push(r.status())})
  log.runtime=await desktop.evaluate(({app})=>({version:app.getVersion(),electron:process.versions.electron,chromium:process.versions.chrome}))
  await page.waitForFunction(()=>window.campus?.state.ready,null,{timeout:160000})
  const read=()=>page.evaluate(()=>{
    const {renderer,atlas,state}=campus,gl=renderer.getContext()
    return {lang:document.documentElement.lang,high:state.high,night:state.night,readyMs:Math.round(state.first),
      size:[gl.drawingBufferWidth,gl.drawingBufferHeight],places:atlas.places.length,
      title:document.querySelector('#place').textContent,gl:gl.getError(),lost:gl.isContextLost(),
      node:typeof window.require,isolated:typeof window.process}
  })
  await pause(page)
  log.first=await read()
  console.log(log.runtime,log.first)
  assert.equal(log.first.title,'Brandeis University')
  assert.equal(log.first.places,32)
  assert.equal(log.first.node,'undefined')
  assert.equal(log.first.isolated,'undefined')
  await page.keyboard.press('m')
  await page.waitForSelector('#atlas[open]',{timeout:12000})
  await page.fill('#find','chum')
  await page.click('#atlasResults button[data-destination="61"]')
  await pause(page,1700)
  log.coffee=await read()
  assert.equal(log.coffee.title,'Chum’s')
  await page.keyboard.press('l')
  await page.waitForFunction(()=>campus.state.night===true,null,{timeout:100000})
  await pause(page,1900)
  log.winter=await read()
  console.log(log.winter)
  await page.keyboard.press('l')
  await page.waitForFunction(()=>campus.state.night===false,null,{timeout:30000})
  await pause(page,740)
  log.restored=await read()
  for (const step of [log.first,log.coffee,log.winter,log.restored]){
    assert.ok(step.high&&!step.lost&&step.gl===0)
  }
  assert.deepEqual(log.errors,[])
  assert.deepEqual(log.external,[])
  log.ok=true
}finally{
  await record('windows.json',log)
  if(desktop)await desktop.close()
  // This freshly created test profile is separate from the player profile.
  const exact=await realpath(profile)
  if(exact===profile && dirname(exact)===temporary && /^OctoberQA-[A-Za-z0-9]+$/.test(basename(exact)))
    await rm(exact,{recursive:true,force:true,maxRetries:4})
}

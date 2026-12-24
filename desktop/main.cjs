// The desktop and browser packages share a single loopback host and the same bytes.
const { app, BrowserWindow, Menu, dialog, session, screen } = require('electron')
const path = require('node:path')
const check = process.argv.includes('--check')
const background = process.argv.includes('--qa-window')
const name = 'October at Brandeis'
const profile = path.join(process.env.LOCALAPPDATA || app.getPath('appData'),'OctoberAtBrandeis')
const zh = () => app.getLocale().toLowerCase().startsWith('zh')
app.setName(name)
app.setAppUserModelId('OctoberAtBrandeis.Walk')
require('node:fs').mkdirSync(profile,{recursive:true})
app.setPath('userData',profile)
app.setPath('sessionData',profile)
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('no-proxy-server')
app.enableSandbox()
let window, local, closing = false
function fail(reason) {
  if (closing) return
  closing = true
  if (!check && !background) dialog.showErrorBox(name,reason)
  app.exit(2)
}
function focus() {
  if (!window || window.isDestroyed() || background) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}
async function run() {
  const { loadIndex, localPack, verify } = await import('../lib/pack.mjs')
  if(check) {
    const index = await loadIndex()
    await verify(localPack(index), index)
    app.exit(0)
    return
  }
  const {serve} = await import('../lib/host.mjs')
  local = await serve()
  const origin = new URL(local.url).origin
  const isolated = session.fromPartition('walk')
  isolated.webRequest.onBeforeRequest((details, done)=>{
    const u = details.url
    done({cancel:!(u.startsWith(local.url) || u.startsWith('blob:'+origin+'/') || u.startsWith('data:'))})
  })
  const allow = (view,permission)=>view===window?.webContents && ['pointerLock','fullscreen'].includes(permission)
  isolated.setPermissionRequestHandler((view,permission,respond)=>respond(allow(view,permission)))
  isolated.setPermissionCheckHandler(allow)
  isolated.on('will-download',e=>e.preventDefault())
  Menu.setApplicationMenu(null)
  const dpi = screen.getPrimaryDisplay().scaleFactor
  const options = background
    ? {width:Math.ceil(1920/dpi),height:Math.ceil(1080/dpi),frame:false,hasShadow:false,skipTaskbar:true,opacity:0,focusable:false}
    : {width:1280,height:780}
  window = new BrowserWindow({...options,useContentSize:true,show:false,title:name,
    icon:path.join(__dirname,'leaf.ico'),backgroundColor:'#182823',autoHideMenuBar:true,
    webPreferences:{session:isolated,sandbox:true,nodeIntegration:false,contextIsolation:true,
      webSecurity:true,spellcheck:false,webviewTag:false,backgroundThrottling:!background}})
  const page = window.webContents
  page.setWindowOpenHandler(()=>({action:'deny'}))
  page.on('will-navigate',(e,destination)=>{
    if (!destination.startsWith(local.url)) e.preventDefault()
  })
  page.on('will-attach-webview',e=>e.preventDefault())
  page.on('render-process-gone',(_,details)=>{
    if (!closing && details.reason!=='clean-exit') fail(zh()?'画面中断。请关闭其他占用显存的程序，再试一次。':'The renderer stopped. Close other graphics-intensive applications and try again.')
  })
  window.on('closed',()=>{window=null;app.quit()})
  if (background) {
    window.setIgnoreMouseEvents(true)
    window.showInactive()
  } else {
    window.maximize()
    focus()
  }
  await page.loadURL(local.url+'?lang='+(zh()?'zh':'en'))
}
app.on('before-quit',()=>{closing=true})
app.on('will-quit',()=>{local?.close()})
app.on('window-all-closed',()=>app.quit())
if(!check && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance',focus)
  app.whenReady().then(run).catch(()=>fail(zh()
    ?'无法读取校园。请将完整压缩包解压到本地目录，再打开主程序。'
    :'Could not load the campus. Extract the entire ZIP to a local folder, then open the launcher.'))
}

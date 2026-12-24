import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {serve} from '../lib/host.mjs'
import {parseArgs} from 'node:util'

const {values:args} = parseArgs({options:{
  open:{type:'boolean'}, port:{type:'string'}, sample:{type:'boolean'}, night:{type:'boolean'},
  loose:{type:'string'}, lang:{type:'string'}
}})
async function main(){
  const port = Number(args.port || 0)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port')
  const app = await serve({port, sample:args.sample, loose:args.loose && resolve(args.loose)})
  const url = new URL(app.url)
  if (args.night) url.searchParams.set('night','1')
  if (['en','zh'].includes(args.lang)) url.searchParams.set('lang',args.lang)
  console.log('October at Brandeis\n' + url.href + '\nKeep this window open. Press Ctrl+C to close the local server.')
  if (args.open) {
    const program = {win32:'explorer.exe',darwin:'open'}[process.platform] || 'xdg-open'
    const child = spawn(program,[url.href],{stdio:'ignore',detached:true,windowsHide:true})
    child.on('error',()=>console.error('Open the address above in a desktop browser.'))
    child.unref()
  }
  for(const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>app.close())
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

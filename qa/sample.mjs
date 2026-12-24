// The study works even when content/ is absent.
import {serve} from '../lib/host.mjs'
import {chromium} from 'playwright-core'
import {output} from './browser.mjs'
import {join} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const host=await serve({sample:true})
let browser
try {
  const channel = process.env.WALK_BROWSER || (process.platform==='win32'?'msedge':'chrome')
  browser=await chromium.launch({channel,args:['--enable-gpu','--disable-background-networking']})
  const page=await browser.newPage({viewport:{width:1360,height:820}})
  const errors=[]
  page.on('request',r=>{if(!r.url().startsWith(new URL(host.url).origin+'/')||r.url().includes('/assets/')) errors.push('unexpected network')})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,160))})
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status())})
  await mkdir(output,{recursive:true})
  await page.goto(host.url)
  await page.waitForFunction(()=>document.querySelector('#label').textContent.includes('/'))
  assert.deepEqual(errors,[])
  const shot=name=>page.screenshot({path:join(output,'lab-'+name+'.jpg'),quality:92})
  await shot('gate')
  await page.click('#season')
  await shot('winter')
  await page.keyboard.press('2')
  await shot('fit')
  await page.keyboard.press('3')
  await shot('scan')
  await page.keyboard.press('1')
  await page.click('#season')
  await page.setViewportSize({width:400,height:840})
  await shot('mobile')
  assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
  assert.equal(await page.locator('#delta').innerText(),'+0.734 m')
  assert.deepEqual(errors,[])
  console.log('Study: gate, winter, fit, returns, narrow layout, no campus data')
}finally{await browser?.close();await host.close()}

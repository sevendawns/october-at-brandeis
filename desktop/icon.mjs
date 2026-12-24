// Render the project SVG at native Windows icon sizes. Only needed when the mark changes.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
const file = name=>new URL(name,import.meta.url)
const svg = await readFile(file('../web/leaf.svg'),'utf8')
const browser=await chromium.launch({channel:process.env.WALK_BROWSER || 'msedge'})
try{
  const page=await browser.newPage({deviceScaleFactor:1})
  const sizes=[16,20,24,32,40,48,64,96,128,256]
  const table=Buffer.alloc(6+16*sizes.length)
  table.writeUInt16LE(1,2)
  table.writeUInt16LE(sizes.length,4)
  const blocks=[table]
  let position=table.length
  for (const [i,size] of sizes.entries()) {
    await page.setViewportSize({width:size,height:size})
    await page.setContent('<body style="margin:0">'+svg+'</body>')
    const png=await page.screenshot({omitBackground:true})
    const start=6+i*16
    table[start]=table[start+1]=size%256
    table.writeUInt16LE(1,start+4)
    table.writeUInt16LE(32,start+6)
    table.writeUInt32LE(png.length,start+8)
    table.writeUInt32LE(position,start+12)
    blocks.push(png)
    position+=png.length
  }
  await writeFile(file('leaf.ico'),Buffer.concat(blocks))
}finally{await browser.close()}

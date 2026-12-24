import test from 'node:test'
import assert from 'node:assert/strict'
import {ShiftHold,PadSample,Key,Turn,stick,usable} from '../web/walk-input.js'
import {poseAt} from '../web/itinerary.js'

test('holding a single Shift for three seconds latches once. Release cancels early',()=>{
  let hits=0
  const hold=new ShiftHold(()=>hits++)
  hold.start(0);hold.tick(1400,{});hold.tick(3200,{ShiftLeft:true})
  assert.equal(hits,0)
  hold.start(4000);hold.tick(6999,{ShiftRight:true});assert.equal(hits,0)
  hold.tick(7000,{ShiftRight:true});hold.tick(10000,{ShiftRight:true})
  assert.equal(hits,1)
})

test('drift, diagonal limit, neutral wake, disconnect and button edges',()=>{
  const sample=new PadSample()
  const fixture={axes:[0,0,0,0],mapping:'standard',connected:true,buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
  assert.ok(usable(fixture))
  const out={x:0,y:0}
  stick(.13,.11,.19,false,out)
  assert.deepEqual(out,{x:0,y:0})
  stick(1,1,.19,false,out)
  assert.ok(Math.hypot(out.x,out.y)<=1.000001)
  fixture.buttons[Key.map].pressed=true
  sample.read(fixture,0);sample.read(fixture,250)
  assert.equal(sample.ready,false)
  fixture.buttons[Key.map].pressed=false
  sample.read(fixture,310);sample.read(fixture,580)
  assert.ok(sample.ready)
  fixture.buttons[Key.map].pressed=true
  sample.read(fixture,621);assert.ok(sample.pressed(Key.map))
  sample.read(fixture,641);assert.equal(sample.pressed(Key.map),false)
  fixture.connected=false;assert.equal(usable(fixture),false)
  sample.reset();assert.equal(sample.active,false);assert.equal(sample.ready,false)
  fixture.axes[0]=NaN;assert.equal(sample.read(fixture,1000),false)
})

test('a stalled frame does not produce a full second of rotation',()=>{
  const turn=new Turn(),state={az:0,pitch:0}
  turn.step(state,{x:1,y:0},1,false)
  assert.ok(Math.abs(state.az)>0 && Math.abs(state.az)<=turn.rate*.04)
  const angle=state.az
  turn.step(state,{x:0,y:0},.016,false)
  assert.equal(state.az,angle)
})

test('tour interpolation respects a stop and stays inside each segment',()=>{
  const keys=[[0,0,0,0,0],[1,2,1,5,-1],[2,2,1,5,-1],[4,9,-3,8,-2]]
  assert.deepEqual(poseAt(keys,1.5),[2,1,5,-1])
  for(let i=0;i<=400;i++){
    const [x,,az]=poseAt(keys,i/100)
    assert.ok(x>=0&&x<=9&&az>=0&&az<=8)
  }
})

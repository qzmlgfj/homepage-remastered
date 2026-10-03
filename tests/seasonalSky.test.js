import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSeasonalSky, drawSeasonalSky } from '../src/seasonalSky.js'

const frame = (w, h) => new Uint8ClampedArray(w * h * 4).fill(20)
test('seasonal stars disappear by day and do not affect spring or autumn', () => {
  const scene = createSeasonalSky(100, 200)
  for (const [season, strength] of [['summer', 0], ['winter', 0], ['spring', 1], ['autumn', 1]]) {
    const d = frame(100, 200)
    drawSeasonalSky(d, 100, 200, scene, season, strength)
    assert.deepEqual(d, frame(100, 200))
  }
})
test('both night decorations appear, fade with twilight, and repeat deterministically', () => {
  for (const season of ['summer', 'winter']) {
    const render = (strength) => {
      const d = frame(100, 200)
      drawSeasonalSky(d, 100, 200, createSeasonalSky(100, 200), season, strength)
      return d
    }
    const night = render(1), twilight = render(.25)
    assert.deepEqual(night, render(1))
    assert(night.some(v => v > 20))
    assert(twilight.reduce((a,b)=>a+b,0) < night.reduce((a,b)=>a+b,0))
  }
})
test('decorations avoid content and suppress Orion when no space remains', () => {
  const W = 98, H = 211
  const boxes = [{ left: 6, right: 92, top: 4, bottom: 140 }, { left: 6, right: 92, top: 183, bottom: 207 }]
  const scene = createSeasonalSky(W,H,boxes,true)
  assert(scene.orion)
  const b = scene.orion
  for (const r of boxes) assert(!(b.x < r.right && b.x+b.width > r.left && b.y < r.bottom && b.y+b.height > r.top))
  const d = frame(W,H)
  drawSeasonalSky(d,W,H,scene,'summer',1)
  for(const r of boxes) for(let y=r.top;y<=r.bottom;y++) for(let x=r.left;x<=r.right;x++) assert.equal(d[(y*W+x)*4],20)
  assert.equal(createSeasonalSky(W,H,[{left:0,right:W,top:0,bottom:H}],true).orion,null)
})
test('returning to a viewport restores identical geometry', () => {
  const first = createSeasonalSky(360,225)
  createSeasonalSky(98,211,[],true)
  assert.deepEqual(first,createSeasonalSky(360,225))
})

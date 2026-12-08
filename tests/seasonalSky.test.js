import { createBranch, drawBranch } from '../src/seasonBranch.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSeasonalSky, drawSeasonalSky } from '../src/seasonalSky.js'

const frame = (w, h) => new Uint8ClampedArray(w * h * 4).fill(20)
test('seasonal stars disappear by day in every season', () => {
  const scene = createSeasonalSky(100, 200)
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const d = frame(100, 200)
    drawSeasonalSky(d, 100, 200, scene, season, 0)
    assert.deepEqual(d, frame(100, 200))
  }
})
test('every season has a Milky Way no brighter than summer, plus its own bright stars', () => {
  const scene = createSeasonalSky(360, 225)
  const glow = season => {
    const d = frame(360, 225)
    drawSeasonalSky(d, 360, 225, scene, season, 1)
    const again = frame(360, 225)
    drawSeasonalSky(again, 360, 225, scene, season, 1)
    assert.deepEqual(again, d)
    // 只统计光带的微弱增亮，排除亮星。
    let sum = 0
    for (let i = 0; i < d.length; i += 4) if (d[i] > 20 && d[i] < 40) sum += d[i] - 20
    return sum
  }
  const summer = glow('summer')
  // 夏季朝向银心最亮；秋、冬、春依次减弱，春季银河只贴着地平线。
  assert(summer > glow('autumn') && glow('autumn') > glow('winter') && glow('winter') > glow('spring') && glow('spring') > 0)
  for (const season of ['spring', 'autumn', 'winter']) assert(scene.extras[season].length > 0, `${season} bright stars`)
  // 春季光带位于画面底部。
  const spring = scene.bands.spring.dust
  let top = 0, bottom = 0
  for (let y = 0; y < 225; y++) for (let x = 0; x < 360; x++) (y < 150 ? (top += spring[y * 360 + x]) : (bottom += spring[y * 360 + x]))
  assert(top === 0 && bottom > 0)
})
test('both night decorations appear, fade with twilight, and repeat deterministically', () => {
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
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
test('constellation stays in the top-right corner, clear of the branch, whatever the size', () => {
  for (const [W, H, mobile] of [[80,142,true],[98,211,true],[192,98,false],[360,225,false],[640,360,false]]) {
    const b = createSeasonalSky(W, H, mobile).orion
    assert(b && b.x >= 0 && b.y >= 0 && b.x + b.width < W && b.y + b.height < H)
    for (const season of ['spring','summer','autumn','winter']) {
      const branch = createBranch(W, H, season)
      assert(branch.every(p => p.x < b.x || p.y > b.y + b.height), `${season} branch overlaps at ${W}x${H}`)
    }
  }
})
test('returning to a viewport restores identical geometry', () => {
  const first = createSeasonalSky(360,225)
  createSeasonalSky(98,211,true)
  assert.deepEqual(first,createSeasonalSky(360,225))
})

test('mobile branches remain complete', () => {
  for(const W of [80,90,98,107]) for(const season of ['spring','summer','autumn','winter']) {
    const branch=createBranch(W,211,season)
    assert(branch.length>0)
    assert(branch.some(p=>p.tone>=2))
    assert(branch.every(p=>p.x>=0&&p.x<W&&p.y>=0&&p.y<211))
  }
})

test('branches never disappear across responsive widths', () => {
  for(let cssWidth=280;cssWidth<=1600;cssWidth++) {
    const W=Math.ceil(cssWidth/4), H=160
    for(const season of ['spring','summer','autumn','winter']) {
      const branch=createBranch(W,H,season)
      assert(branch.length>0,`${season} missing at ${cssWidth}px`)
      assert(branch.some(p=>p.tone>=2),`tips missing at ${cssWidth}px`)
      assert(branch.every(p=>p.x>=0 && p.x<W && p.y>=0 && p.y<H))
    }
  }
})

test('small-screen Orion keeps seven distinct stars, fits the viewport and disappears by day', () => {
  for(const [W,H] of [[80,142],[90,160],[98,211],[192,98]]) {
    const scene=createSeasonalSky(W,H,true)
    const b=scene.orion
    assert(b && b.x>=0 && b.y>=0 && b.x+b.width<W && b.y+b.height<H)
    const night=frame(W,H), day=frame(W,H), bare=frame(W,H)
    drawSeasonalSky(night,W,H,scene,'winter',1)
    drawSeasonalSky(day,W,H,scene,'winter',0)
    drawSeasonalSky(bare,W,H,{...scene,orion:null},'winter',1)
    assert.deepEqual(day,frame(W,H))
    // 七颗主星和两颗主星各四个延伸像素，不应重合或被裁去。
    let lit=0
    for(let i=0;i<night.length;i+=4) if(night[i]!==bare[i]) lit++
    assert.equal(lit,15)
  }
})

test('branch rendering always uses 22% wood and 48% foliage opacity across widths and times', () => {
  const pixels = Array.from({length:5}, (_, tone) => ({x:tone+1,y:1,tone}))
  for (const W of [90,192,193,360]) {
    for (const season of ['spring','summer','autumn','winter']) {
      for (const alt of [-18,0,30]) {
        const sky={alt,top:[10,18,30],horizon:[235,225,210]}
        const low=new Uint8ClampedArray(W*3*4).fill(40)
        const high=new Uint8ClampedArray(W*3*4).fill(140)
        drawBranch(low,W,pixels,season,sky)
        drawBranch(high,W,pixels,season,sky)
        for (const p of pixels) {
          const offset=(p.y*W+p.x)*4
          const expected=p.tone<2?78:52
          for(let channel=0;channel<3;channel++) {
            assert(Math.abs(high[offset+channel]-low[offset+channel]-expected)<=1,
              `${season}, width ${W*4}, altitude ${alt}, tone ${p.tone}: incorrect opacity`)
          }
          assert.equal(low[offset+3],40)
          assert.equal(high[offset+3],140)
        }
        assert.deepEqual([...low.slice(0,4)],[40,40,40,40])
      }
    }
  }
})

test('fixed branch opacity still preserves night darkening', () => {
  const W=98,H=160
  for(const season of ['spring','summer','autumn','winter']) {
    const branch=createBranch(W, H, season)
    const day=frame(W,H),night=frame(W,H)
    const sky={top:[10,18,30],horizon:[235,225,210]}
    drawBranch(day,W,branch,season,{...sky,alt:30})
    drawBranch(night,W,branch,season,{...sky,alt:-18})
    assert(night.reduce((sum,v)=>sum+v,0)<day.reduce((sum,v)=>sum+v,0))
  }
})

test('the wood itself is identical in every season; decorations never cover it', () => {
  for (let cssWidth = 280; cssWidth <= 2600; cssWidth += 7) for (const H of [98, 160, 211, 270]) {
    const W = Math.ceil(cssWidth / 4)
    const wood = season => createBranch(W, H, season).filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort()
    const spring = wood('spring')
    assert(spring.length > 0)
    for (const season of ['summer', 'autumn', 'winter']) assert.deepEqual(wood(season), spring, `${season} wood differs at ${cssWidth}px`)
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      const keys = createBranch(W, H, season).map(p => `${p.x},${p.y}`)
      assert.equal(new Set(keys).size, keys.length, `${season} has overlapping pixels at ${cssWidth}px`)
    }
  }
})

import { createParticles, particlePixels, tickParticles } from '../src/seasonParticles.js'
const run = (season, ticks, { W = 360, H = 225, night = 0, seed = 3 } = {}) => {
  const sys = createParticles(seed)
  const emitters = createBranch(W, H, season).filter(p => p.tone >= 2)
  for (let i = 0; i < ticks; i++) tickParticles(sys, { W, H, season, emitters, night })
  return sys
}
test('each season produces its own capped, in-bounds particles deterministically', () => {
  for (const [season, kind] of [['spring', 'petal'], ['summer', 'leaf'], ['autumn', 'leaf'], ['winter', 'snow']]) {
    for (const W of [98, 360, 640]) {
      const sys = run(season, 1200, { W })
      assert(sys.list.length > 0, `${season} has no particles at ${W}`)
      assert(sys.list.every(p => p.kind === kind))
      assert(sys.list.length <= 80)
      for (const [x, y, , alpha] of particlePixels(sys)) {
        assert(x > -14 && x < W + 14 && y < 225 + 5)
        assert(alpha > 0 && alpha <= .9)
      }
      assert.deepEqual(particlePixels(run(season, 1200, { W })), particlePixels(sys))
    }
  }
})
test('fireflies only appear on summer nights', () => {
  assert(!run('summer', 600).list.some(p => p.kind === 'firefly'))
  assert(run('summer', 600, { night: 1 }).list.some(p => p.kind === 'firefly'))
  assert(!run('winter', 600, { night: 1 }).list.some(p => p.kind === 'firefly'))
})
test('switching season clears the previous particles', () => {
  const sys = run('winter', 400)
  tickParticles(sys, { W: 360, H: 225, season: 'spring', emitters: [] })
  assert(sys.list.every(p => p.kind !== 'snow'))
})

test('particles advance smoothly with any frame interval', () => {
  const state = { W: 360, H: 225, season: 'winter', emitters: [], night: 0 }
  const sys = createParticles(5)
  for (let i = 0; i < 400; i++) tickParticles(sys, state)
  const before = sys.list.map(p => p.y)
  tickParticles(sys, state, 1 / 120)
  // 一帧（1/120 秒）内的位移远小于一个像素格，且位置保留小数。
  sys.list.slice(0, before.length).forEach((p, i) => assert(Math.abs(p.y - before[i]) < .1))
  assert(particlePixels(sys).some(([x, y]) => !Number.isInteger(x) || !Number.isInteger(y)))
})

import { drawMoon, moonAt, moonlight, moonPlacement } from '../src/moon.js'
const BEIJING = { lat: 39.9, lng: 116.4 }
// 统计月盘内的受照像素，返回数量与受照部分的平均偏移（相对圆心）。
const litPixels = (moon, W = 200, H = 160) => {
  const d = frame(W, H)
  drawMoon(d, W, H, moon, 1)
  const { x, y } = moonPlacement(W, H, moon)
  let n = 0, sx = 0, sy = 0
  for (let i = 0; i < d.length; i += 4) if (d[i] > 150) { n++; sx += (i / 4) % W - x; sy += Math.floor(i / 4 / W) - y }
  return { n, dx: sx / n, dy: sy / n }
}
test('moon phase controls how much of the disk is lit, and the lit side follows the bright limb', () => {
  const base = { alt: 40, az: 180, phase: .25, bright: -Math.PI / 2 }
  assert.equal(litPixels({ ...base, fraction: 0 }).n, 0)
  const quarter = litPixels({ ...base, fraction: .5 }), full = litPixels({ ...base, fraction: 1 }), crescent = litPixels({ ...base, fraction: .15 })
  assert(crescent.n < quarter.n && quarter.n < full.n)
  // bright = -90° 即亮边朝西（屏幕右侧）。
  assert(quarter.dx > 1 && Math.abs(quarter.dy) < .5)
  assert(litPixels({ ...base, fraction: .5, bright: Math.PI / 2 }).dx < -1)
})
test('a real waxing crescent at dusk faces the set sun and is drawn only above the horizon', () => {
  // 2026-12-13 18:00 北京：太阳刚落在西南偏西，娥眉月在西南，亮边应朝右下。
  const moon = moonAt(new Date('2026-12-13T18:00:00+08:00'), BEIJING)
  assert(moon.alt > 10 && moon.fraction > .1 && moon.fraction < .25)
  const lit = litPixels(moon)
  assert(lit.n > 0 && lit.dx > 0 && lit.dy > 0)
  // 月亮在地平线以下时不绘制，也不产生月光。
  const below = { ...moon, alt: -20 }
  const d = frame(200, 160)
  drawMoon(d, 200, 160, below, 1)
  assert.deepEqual(d, frame(200, 160))
  assert.equal(moonlight(below), 0)
  assert(moonlight({ ...moon, alt: 50, fraction: 1 }) > .99)
})
test('moon stays inside the canvas horizontally at any azimuth', () => {
  for (let az = 0; az < 360; az += 15) {
    const { x, r } = moonPlacement(98, 211, { alt: 30, az })
    assert(x - r >= 0 && x + r < 98, `azimuth ${az}`)
  }
})

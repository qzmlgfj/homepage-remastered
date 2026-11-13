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
test('decorations prefer clear space and mobile Orion falls back to background', () => {
  const W = 98, H = 211
  const boxes = [{ left: 6, right: 92, top: 4, bottom: 140 }, { left: 6, right: 92, top: 183, bottom: 207 }]
  const scene = createSeasonalSky(W,H,boxes,true)
  assert(scene.orion)
  const b = scene.orion
  for (const r of boxes) assert(!(b.x < r.right && b.x+b.width > r.left && b.y < r.bottom && b.y+b.height > r.top))
  const d = frame(W,H)
  drawSeasonalSky(d,W,H,scene,'summer',1)
  // 手机云带在正文下连续且极淡，亮星不进入正文。
  for(const star of scene.stars) if(boxes.some(r=>star.x>=r.left&&star.x<=r.right&&star.y>=r.top&&star.y<=r.bottom)) assert.equal(star.b,0)
  const covered = createSeasonalSky(W,H,[{left:0,right:W,top:0,bottom:H}],true)
  const open = createSeasonalSky(W,H,[],true)
  assert(covered.dust.some(v=>v>0))
  for(let i=0;i<open.dust.length;i++) assert(Math.abs(covered.dust[i]-open.dust[i]*.32)<1e-6)
  assert.equal(covered.orion.background,true)
  assert.equal(createSeasonalSky(W,H,[{left:0,right:W,top:0,bottom:H}],false).orion,null)
})
test('returning to a viewport restores identical geometry', () => {
  const first = createSeasonalSky(360,225)
  createSeasonalSky(98,211,[],true)
  assert.deepEqual(first,createSeasonalSky(360,225))
})

test('mobile background branches remain complete even when content fills the viewport', () => {
  for(const W of [80,90,98,107]) for(const season of ['spring','summer','autumn','winter']) {
    const boxes=[{left:6,right:W-6,top:20,bottom:150}]
    const branch=createBranch(W,211,boxes,season)
    assert(branch.length>0)
    assert(branch.some(p=>p.tone>=2))
    assert(branch.every(p=>p.x>=0&&p.x<W&&p.y>=0&&p.y<211))
    assert.deepEqual(branch,createBranch(W,211,[],season))
    assert.deepEqual(branch,createBranch(W,211,boxes,season))
  }
})

test('branches never disappear across responsive widths or crowded desktop layouts', () => {
  for(let cssWidth=280;cssWidth<=1600;cssWidth++) {
    const W=Math.ceil(cssWidth/4), H=160
    const boxes=[{left:0,right:W,top:0,bottom:H}]
    for(const season of ['spring','summer','autumn','winter']) {
      const branch=createBranch(W,H,boxes,season)
      assert(branch.length>0,`${season} missing at ${cssWidth}px`)
      assert.deepEqual(branch,createBranch(W,H,[],season))
      assert(branch.some(p=>p.tone>=2),`tips missing at ${cssWidth}px`)
      assert(branch.every(p=>p.x>=0 && p.x<W && p.y>=0 && p.y<H))
    }
  }
})

test('crowded mobile Orion keeps seven distinct stars, fits the viewport and disappears by day', () => {
  for(const [W,H] of [[80,142],[90,160],[98,211],[192,98]]) {
    const scene=createSeasonalSky(W,H,[{left:0,right:W,top:0,bottom:H}],true)
    const b=scene.orion
    assert(b && b.background)
    assert(b.x>=0 && b.y>=0 && b.x+b.width<W && b.y+b.height<H)
    const night=frame(W,H), day=frame(W,H)
    drawSeasonalSky(night,W,H,scene,'winter',1)
    drawSeasonalSky(day,W,H,scene,'winter',0)
    assert.deepEqual(day,frame(W,H))
    // 七颗主星和两颗主星各四个延伸像素，不应重合或被裁去；阈值高于背后暗淡的冬季银河。
    let lit=0
    for(let i=0;i<night.length;i+=4) if(night[i]>32) lit++
    assert.equal(lit,15)
  }
})

// 用两个不同背景的输出差值测量混合强度，不复制季节调色实现。
// 背景相差 100 时，22% 不透明度保留 78，48% 保留 52。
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

test('content overlap does not change rendered branch colors', () => {
  for(const W of [98,192,193,360]) for(const season of ['spring','summer','autumn','winter']) {
    const H=160, sky={alt:30,top:[160,195,220],horizon:[245,235,220]}
    const clear=frame(W,H), covered=frame(W,H)
    drawBranch(clear,W,createBranch(W,H,[],season),season,sky)
    drawBranch(covered,W,createBranch(W,H,[{left:0,right:W,top:0,bottom:H}],season),season,sky)
    assert.deepEqual(covered,clear)
    assert.notDeepEqual(clear,frame(W,H))
  }
})

test('fixed branch opacity still preserves night darkening', () => {
  const W=98,H=160
  for(const season of ['spring','summer','autumn','winter']) {
    const branch=createBranch(W,H,[],season)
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
    const wood = season => createBranch(W, H, [], season).filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort()
    const spring = wood('spring')
    assert(spring.length > 0)
    for (const season of ['summer', 'autumn', 'winter']) assert.deepEqual(wood(season), spring, `${season} wood differs at ${cssWidth}px`)
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      const keys = createBranch(W, H, [], season).map(p => `${p.x},${p.y}`)
      assert.equal(new Set(keys).size, keys.length, `${season} has overlapping pixels at ${cssWidth}px`)
    }
  }
})

import { createParticles, particlePixels, tickParticles } from '../src/seasonParticles.js'
const run = (season, ticks, { W = 360, H = 225, night = 0, seed = 3 } = {}) => {
  const sys = createParticles(seed)
  const emitters = createBranch(W, H, [], season).filter(p => p.tone >= 2)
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

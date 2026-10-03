import { createBranch, drawBranch } from '../src/seasonBranch.js'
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
    // 七颗主星和两颗主星各四个延伸像素，不应重合或被裁去。
    let lit=0
    for(let i=0;i<night.length;i+=4) if(night[i]>20) lit++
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

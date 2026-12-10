import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOCATION, skyAt } from '../src/sky.js'
import { createFireworks, fireworkPixels, maxFireworkSparks, tickFireworks } from '../src/fireworks.js'
import { createBranch, drawBranch } from '../src/seasonBranch.js'
import { createSeasonalSky } from '../src/seasonalSky.js'

test('non-Spring Festival produces no fireworks and no lanterns', () => {
  const sys = createFireworks(31)
  for (let i = 0; i < 400; i++) tickFireworks(sys, { W: 360, H: 225, active: false, stars: 1 })
  assert.equal(sys.list.length, 0)
  assert.deepEqual(fireworkPixels(sys, 1), [])

  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const branch = createBranch(360, 225, season, { lanterns: false })
    assert.equal(branch.some(p => p.kind === 'lantern'), false)
  }
})

test('Spring Festival daytime spawns no fireworks and clears night sparks while keeping lanterns', () => {
  const noon = skyAt(new Date('2026-02-16T12:00:00+08:00'), LOCATION, 'winter')
  assert.equal(noon.stars, 0)
  assert.equal(noon.festival.lanterns, true)

  const sys = createFireworks(31)
  for (let i = 0; i < 400; i++) tickFireworks(sys, { W: 360, H: 225, active: true, stars: 0 })
  assert.equal(sys.list.length, 0)

  for (let i = 0; i < 120 && !sys.list.length; i++) tickFireworks(sys, { W: 360, H: 225, active: true, stars: 1 })
  assert(sys.list.length > 0)
  tickFireworks(sys, { W: 360, H: 225, active: true, stars: 0 })
  assert.equal(sys.list.length, 0)
})

test('fireworks are deterministic, upper-sky bounded, readable, and capped by canvas width', () => {
  const sim = (seed, W, H, ticks) => {
    const sys = createFireworks(seed)
    const frames = []
    let maxPixels = 0
    let maxAlpha = 0
    const burstSizes = []
    for (let i = 0; i < ticks; i++) {
      const before = new Set(sys.list)
      tickFireworks(sys, { W, H, active: true, stars: 1 })
      let spawned = 0
      for (const p of sys.list) {
        if (!before.has(p)) {
          spawned++
          assert(p.y < H * .55, `burst y=${p.y} exceeded upper sky (${H * .55})`)
        }
        assert(p.life >= 1.2 && p.life <= 1.8, `unexpected spark life ${p.life}`)
      }
      if (spawned) burstSizes.push(spawned)
      const px = fireworkPixels(sys, 1)
      maxPixels = Math.max(maxPixels, px.length)
      assert(px.length <= maxFireworkSparks(W), `pixel count ${px.length} > cap ${maxFireworkSparks(W)} at W=${W}`)
      for (const [x, y, c, a] of px) {
        assert(x >= 0 && x < W, `x=${x} out of [0, ${W})`)
        assert(y >= 0 && y < H, `y=${y} out of [0, ${H})`)
        assert(Number.isInteger(c) && c >= 0 && c < 5)
        assert(a > 0 && a <= .85, `alpha=${a} out of readable range`)
        maxAlpha = Math.max(maxAlpha, a)
      }
      if (px.length) frames.push(px)
    }
    return { list: sys.list, frames, maxPixels, maxAlpha, burstSizes }
  }

  const desktopCap = maxFireworkSparks(360)
  const minMobileCap = maxFireworkSparks(80)
  const mobileCap = maxFireworkSparks(98)
  assert.equal(desktopCap, 600)
  assert.equal(minMobileCap, 100)
  assert(mobileCap > minMobileCap && mobileCap < desktopCap)

  for (const [W, H] of [[80, 142], [98, 211], [360, 225], [640, 360]]) {
    const first = sim(31, W, H, 400)
    const second = sim(31, W, H, 400)
    assert.deepEqual(first, second)
    assert(first.frames.length > 0, `expected fireworks at ${W}x${H}`)
    assert(first.maxPixels > 0 && first.maxPixels <= maxFireworkSparks(W))
    assert(first.maxAlpha >= .70, `expected bright peak alpha at ${W}x${H}, got ${first.maxAlpha}`)
    assert(first.burstSizes.length > 0)
    for (const n of first.burstSizes) {
      if (W === 360) assert(n >= 40 && n <= 60, `unexpected desktop burst size ${n}`)
      else assert(n >= 28, `unexpected mobile burst size ${n} at W=${W}`)
    }
  }
})

test('fireworks reach dense multi-burst visibility within 3s warmup on desktop and mobile', () => {
  const warmup = (W, H) => {
    const sys = createFireworks(31)
    let sum = 0
    let last = []
    for (let i = 1; i <= 180; i++) {
      tickFireworks(sys, { W, H, active: true, stars: 1 }, 1 / 60)
      const px = fireworkPixels(sys, 1)
      assert(px.length <= maxFireworkSparks(W))
      if (i > 120) sum += px.length
      last = px
    }
    return { last, avg: sum / 60 }
  }

  const desktop = warmup(360, 225)
  assert(desktop.last.length >= 180 && desktop.avg >= 220, `desktop warmup last=${desktop.last.length} avg=${desktop.avg}`)

  const mobile = warmup(98, 211)
  assert(mobile.last.length >= 40 && mobile.avg >= 60, `mobile warmup last=${mobile.last.length} avg=${mobile.avg}`)
})

test('lanterns stay inside canvas, clear of wood and Orion, across all widths 280-1600 and all seasons', () => {
  for (let cssWidth = 280; cssWidth <= 1600; cssWidth += 40) {
    const W = Math.ceil(cssWidth / 4)
    const H = cssWidth <= 768 ? 211 : 225
    const mobile = cssWidth <= 768
    const orion = createSeasonalSky(W, H, mobile).orion
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      const plain = createBranch(W, H, season, { lanterns: false })
      const festive = createBranch(W, H, season, { lanterns: true })
      const lanterns = festive.filter(p => p.kind === 'lantern')
      assert(lanterns.length >= 12, `missing lanterns at ${cssWidth}px ${season}`)
      assert.equal(lanterns.filter(p => p.glow).length, 3, `expected 3 glowing lanterns at ${cssWidth}px ${season}`)
      for (const p of lanterns) {
        assert(p.x >= 0 && p.x < W && p.y >= 0 && p.y < H, `lantern out of bounds at ${cssWidth}px`)
        assert(p.x < orion.x || p.y > orion.y + orion.height, `lantern overlaps Orion at ${cssWidth}px`)
      }
      const keys = festive.map(p => `${p.x},${p.y}`)
      assert.equal(new Set(keys).size, keys.length, `duplicate pixel with lanterns at ${cssWidth}px`)
      assert.deepEqual(
        festive.filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort(),
        plain.filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort(),
      )
    }
  }
})

test('lantern night glow stays warm, local, and restrained', () => {
  const W = 360, H = 225
  const skyNight = { alt: -20, top: [10, 14, 34], horizon: [18, 25, 56] }
  const skyDay = { alt: 35, top: [190, 220, 245], horizon: [250, 244, 232] }
  const plain = createBranch(W, H, 'winter', { lanterns: false })
  const festive = createBranch(W, H, 'winter', { lanterns: true })

  const nightPlain = new Uint8ClampedArray(W * H * 4).fill(16)
  const nightFestive = new Uint8ClampedArray(W * H * 4).fill(16)
  drawBranch(nightPlain, W, plain, 'winter', skyNight)
  drawBranch(nightFestive, W, festive, 'winter', skyNight)

  // 远离灯笼的画面底部正文区域像素完全不受影响
  for (let i = (180 * W) * 4; i < nightFestive.length; i++) {
    assert.equal(nightFestive[i], nightPlain[i])
  }
  // 灯笼处呈现暖红光点
  const glow = festive.find(p => p.glow)
  const off = (glow.y * W + glow.x) * 4
  assert(nightFestive[off] > nightPlain[off] + 40 && nightFestive[off] > nightFestive[off + 2] + 30)

  // 白天也能正常绘制灯笼，且不叠加夜间暖晕
  const dayPlain = new Uint8ClampedArray(W * H * 4).fill(200)
  const dayFestive = new Uint8ClampedArray(W * H * 4).fill(200)
  drawBranch(dayPlain, W, plain, 'winter', skyDay)
  drawBranch(dayFestive, W, festive, 'winter', skyDay)
  assert(dayFestive[off] !== dayPlain[off])
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOCATION, skyAt } from '../src/sky.js'
import { FIREWORK_COLORS, createFireworks, fireworkPixels, maxFireworkSparks, tickFireworks } from '../src/fireworks.js'
import { createBranch, drawBranch } from '../src/seasonBranch.js'
import { createSeasonalSky } from '../src/seasonalSky.js'

test('non-Spring Festival produces no fireworks and no lanterns', () => {
  const sys = createFireworks(31)
  for (let i = 0; i < 400; i++) tickFireworks(sys, { W: 360, H: 225, active: false, stars: 1 })
  assert.equal(sys.list.length, 0)
  assert.deepEqual(fireworkPixels(sys, 1), [])

  const active = createFireworks(31)
  for (let i = 0; i < 60; i++) tickFireworks(active, { W: 360, H: 225, active: true, stars: 1 })
  assert(active.list.some(p => p.kind === 'shell') && active.list.some(p => p.kind === 'spark'))
  tickFireworks(active, { W: 360, H: 225, active: false, stars: 1 })
  assert.equal(active.list.length, 0)
  assert.deepEqual(fireworkPixels(active, 1), [])
  tickFireworks(active, { W: 360, H: 225, active: false, stars: 1 })
  assert.deepEqual(fireworkPixels(active, 1), [])

  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const branch = createBranch(360, 225, season, { lanterns: false })
    assert.equal(branch.some(p => p.kind === 'lantern'), false)
  }
})

test('Spring Festival daytime spawns no fireworks and clears shells and sparks while keeping lanterns', () => {
  const noon = skyAt(new Date('2026-02-16T12:00:00+08:00'), LOCATION, 'winter')
  assert.equal(noon.stars, 0)
  assert.equal(noon.festival.lanterns, true)

  const sys = createFireworks(31)
  for (let i = 0; i < 400; i++) tickFireworks(sys, { W: 360, H: 225, active: true, stars: 0 })
  assert.equal(sys.list.length, 0)

  for (let i = 0; i < 60; i++) tickFireworks(sys, { W: 360, H: 225, active: true, stars: 1 })
  assert(sys.list.some(p => p.kind === 'shell'))
  assert(sys.list.some(p => p.kind === 'spark'))
  tickFireworks(sys, { W: 360, H: 225, active: true, stars: 0 })
  assert.equal(sys.list.length, 0)
  assert.deepEqual(fireworkPixels(sys, 1), [])
  tickFireworks(sys, { W: 360, H: 225, active: true, stars: 0 })
  assert.deepEqual(fireworkPixels(sys, 1), [])
})

test('fireworks are deterministic, in-bounds, readable, and strictly capped across widths', () => {
  const sim = (seed, W, H, ticks) => {
    const sys = createFireworks(seed)
    const frames = []
    let maxPixels = 0
    let maxAlpha = 0
    const burstSizes = []
    for (let i = 0; i < ticks; i++) {
      const before = new Set(sys.list)
      tickFireworks(sys, { W, H, active: true, stars: 1 })
      let spawnedSparks = 0
      for (const p of sys.list) {
        if (!before.has(p) && p.kind === 'spark') {
          spawnedSparks++
          assert(p.cy < H * .55, `burst cy=${p.cy} exceeded upper sky (${H * .55})`)
        }
      }
      if (spawnedSparks) burstSizes.push(spawnedSparks)
      const px = fireworkPixels(sys, 1)
      maxPixels = Math.max(maxPixels, px.length)
      assert(px.length <= maxFireworkSparks(W), `pixel count ${px.length} > cap ${maxFireworkSparks(W)} at W=${W}`)
      for (const [x, y, c, a] of px) {
        assert(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(a), 'non-finite firework pixel')
        assert(x >= 0 && x < W, `x=${x} out of [0, ${W})`)
        assert(y >= 0 && y < H, `y=${y} out of [0, ${H})`)
        assert(Number.isInteger(c) && c >= 0 && c < FIREWORK_COLORS.length)
        assert(a > 0 && a <= 1, `alpha=${a} out of readable range`)
        maxAlpha = Math.max(maxAlpha, a)
      }
      if (px.length) frames.push(px)
    }
    return { list: sys.list, frames, maxPixels, maxAlpha, burstSizes }
  }

  const desktopCap = maxFireworkSparks(360)
  const minMobileCap = maxFireworkSparks(80)
  const mobileCap = maxFireworkSparks(98)
  assert(desktopCap >= 900)
  assert(mobileCap > minMobileCap && mobileCap < desktopCap)

  for (const [W, H] of [[80, 142], [90, 211], [98, 211], [360, 225], [640, 360]]) {
    const first = sim(31, W, H, 400)
    const second = sim(31, W, H, 400)
    assert.deepEqual(first, second)
    assert(first.frames.length > 0, `expected fireworks at ${W}x${H}`)
    assert(first.maxPixels > 0 && first.maxPixels <= maxFireworkSparks(W))
    assert(first.maxAlpha >= .80, `expected bright peak alpha at ${W}x${H}, got ${first.maxAlpha}`)
    assert(first.burstSizes.length > 0)
    for (const n of first.burstSizes) {
      if (W >= 360) assert(n >= 70 && n <= 110, `unexpected desktop burst size ${n}`)
      else if (W <= 98) assert(n >= 40 && n <= 62, `unexpected mobile burst size ${n} at W=${W}`)
    }
  }
})

test('shell ascends with trail before core flash and upper-sky burst, and shells survive spark cap', () => {
  const sys = createFireworks(31)
  const dt = 1 / 60
  let sawShellOnly = false
  let prevShellY = Infinity
  let shellMovedUp = false
  let sawFlash = false
  let flashCleared = false
  let burstTick = -1

  for (let i = 1; i <= 120; i++) {
    tickFireworks(sys, { W: 360, H: 225, active: true, stars: 1 }, dt)
    const shells = sys.list.filter(p => p.kind === 'shell')
    const flashes = sys.list.filter(p => p.kind === 'flash')
    const sparks = sys.list.filter(p => p.kind === 'spark')
    const px = fireworkPixels(sys, 1)

    if (burstTick < 0 && shells.length > 0 && sparks.length === 0) {
      sawShellOnly = true
      assert(px.length >= 1 && px.length <= shells.length * 5)
      if (shells[0].y < prevShellY) shellMovedUp = true
      prevShellY = shells[0].y
    }
    if (burstTick < 0 && sparks.length > 0) {
      burstTick = i
      assert(i * dt >= .50, `burst occurred too early at t=${(i * dt).toFixed(2)}s`)
      assert(flashes.length >= 1, 'expected core flash right on burst')
      assert(px.some(([, , c, a]) => c === 4 && a >= .85), 'expected bright warm-white core flash pixel')
      sawFlash = true
    } else if (burstTick > 0 && i - burstTick <= 6 && flashes.length > 0) {
      sawFlash = true
    } else if (burstTick > 0 && i - burstTick > 10 && flashes.length === 0) {
      flashCleared = true
    }
  }

  assert(sawShellOnly, 'expected pure shell ascent phase before first burst')
  assert(shellMovedUp, 'expected ascending shell y coordinate to decrease')
  assert(sawFlash, 'expected white-hot core flash after shell ascent')
  assert(flashCleared, 'expected core flash to fade out within ~0.14s')

  // 火花接近容量上限时，升空段不能被截掉
  const full = createFireworks(31)
  for (let i = 0; i < 60; i++) {
    full.list.push({
      kind: 'spark', x: 180, y: 80, cx: 180, cy: 80,
      vx: 1, vy: 1, age: .1, life: 2, color: 0, bright: .8, phase: 0,
    })
  }
  const hasShellAfterWarmup = []
  for (let i = 0; i < 200; i++) {
    tickFireworks(full, { W: 90, H: 211, active: true, stars: 1 }, .05)
    if (full.list.some(p => p.kind === 'shell')) hasShellAfterWarmup.push(i)
  }
  assert(hasShellAfterWarmup.length > 0, 'shells should not be truncated by spark budget')
})

test('mid-life burst exhibits continuous radial distribution without hollow ring and uses layered colors', () => {
  const dt = 1 / 60
  for (const seed of [1, 7, 19, 31, 42]) {
    const sys = createFireworks(seed)
    let firstBurst = null
    let burstAgeTicks = 0
    while (burstAgeTicks < 24) {
      const before = new Set(sys.list)
      tickFireworks(sys, { W: 360, H: 225, active: true, stars: 1 }, dt)
      if (!firstBurst) {
        const spawned = sys.list.filter(p => !before.has(p) && p.kind === 'spark')
        // 升空变慢后可能有多簇同帧爆开，只取第一簇量径向分布，否则质心落在两簇中间会造出假空档。
        if (spawned.length > 0) {
          const { cx, cy } = spawned[0]
          firstBurst = new Set(sys.list.filter(p => p.kind === 'spark' && p.cx === cx && p.cy === cy))
        }
      } else {
        burstAgeTicks++
      }
    }

    const alive = sys.list.filter(p => firstBurst.has(p))
    assert(alive.length >= 70, `expected >= 70 mid-life sparks for seed=${seed}, got ${alive.length}`)
    // 径向分布以爆心为原点量，而不是样本质心：爆炸的扩散是对着爆心的。
    const origin = alive[0]
    const mx = origin.cx
    const my = origin.cy
    const dists = alive.map(p => Math.hypot(p.x - mx, p.y - my)).sort((a, b) => a - b)

    const gaps = []
    for (let i = 1; i < dists.length; i++) gaps.push(dists[i] - dists[i - 1])
    const sortedGaps = [...gaps].sort((a, b) => a - b)
    const medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)]
    const maxGap = sortedGaps[sortedGaps.length - 1]
    const span = dists[dists.length - 1] - dists[0]

    assert(medianGap > 0)
    assert(maxGap <= span * .18, `seed=${seed} empty ring gap: maxGap=${maxGap.toFixed(3)}, span=${span.toFixed(3)}`)
    // 没有空心环的直接判据：把半径 10 等分，从核心到外圈每一圈都要有火花。
    // 不用“最大相邻间隔 / 中位间隔”，那个比值在 80 来个样本切 12 份时会被单点随机空箱误伤。
    const binCount = 10
    const bins = new Array(binCount).fill(0)
    for (const d of dists) bins[Math.min(binCount - 1, Math.floor(d / dists[dists.length - 1] * binCount))]++
    assert(bins.every(n => n > 0), `seed=${seed} empty annulus: bins=${bins.join(',')}`)
    assert(dists[0] < dists[dists.length - 1] * .22, `seed=${seed} hollow center: min=${dists[0].toFixed(2)}, max=${dists[dists.length - 1].toFixed(2)}`)
    const innerThird = dists.filter(d => d < dists[dists.length - 1] / 3).length
    assert(innerThird > 0, `seed=${seed} expected sparks inside inner third`)

    const colors = new Set(alive.map(p => p.color))
    assert(colors.size >= 3, `seed=${seed} expected >= 3 colors, got ${colors.size}`)
    const core = alive.filter(p => p.color === 4 || p.color === 7 || p.color === 2)
    const outer = alive.filter(p => p.color !== 4 && p.color !== 7 && p.color !== 2)
    if (core.length && outer.length) {
      const meanCore = core.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / core.length
      const meanOuter = outer.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / outer.length
      assert(meanCore < meanOuter, `seed=${seed} expected core colors closer to center (${meanCore.toFixed(2)} vs ${meanOuter.toFixed(2)})`)
    }
  }
})

test('mobile spawns fewer sparks per burst than desktop and warms up within cap', () => {
  const measureBursts = (W, H) => {
    const sys = createFireworks(31)
    const counts = []
    let sum = 0
    let last = []
    for (let i = 1; i <= 180; i++) {
      const before = new Set(sys.list)
      tickFireworks(sys, { W, H, active: true, stars: 1 }, 1 / 60)
      const spawned = sys.list.filter(p => !before.has(p) && p.kind === 'spark').length
      if (spawned) counts.push(spawned)
      const px = fireworkPixels(sys, 1)
      assert(px.length <= maxFireworkSparks(W))
      if (i > 120) sum += px.length
      last = px
    }
    return { counts, avg: sum / 60, last }
  }

  const desktop = measureBursts(360, 225)
  const mobile90 = measureBursts(90, 211)
  const mobile98 = measureBursts(98, 211)

  const avgOf = arr => arr.reduce((a, b) => a + b, 0) / arr.length
  assert(avgOf(mobile90.counts) < avgOf(desktop.counts), 'mobile W=90 should spawn fewer sparks than desktop')
  assert(avgOf(mobile98.counts) < avgOf(desktop.counts), 'mobile W=98 should spawn fewer sparks than desktop')
  assert(desktop.last.length >= 100 && desktop.avg >= 120, `desktop warmup last=${desktop.last.length} avg=${desktop.avg}`)
  assert(mobile98.last.length >= 30 && mobile98.avg >= 40, `mobile warmup last=${mobile98.last.length} avg=${mobile98.avg}`)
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

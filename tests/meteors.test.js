import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOCATION, skyAt } from '../src/sky.js'
import { createMeteors, meteorActivity, meteorPixels, meteorRate, tickMeteors } from '../src/meteors.js'

test('daytime never spawns meteors and clears active ones', () => {
  const noon = skyAt(new Date('2026-12-14T12:00:00+08:00'), LOCATION, 'winter')
  assert.equal(noon.stars, 0)
  assert.equal(noon.meteorRate, 0)

  const sys = createMeteors(7)
  for (let i = 0; i < 2000; i++) tickMeteors(sys, { W: 360, H: 225, rate: .2, stars: 0 })
  assert.equal(sys.list.length, 0)
  assert.deepEqual(meteorPixels(sys, 1), [])

  // 夜晚生成后进入白天应立即清空。
  for (let i = 0; i < 1000 && !sys.list.length; i++) tickMeteors(sys, { W: 360, H: 225, rate: .2, stars: 1 })
  assert(sys.list.length > 0)
  tickMeteors(sys, { W: 360, H: 225, rate: 0, stars: 0 })
  assert.equal(sys.list.length, 0)
})

test('meteor showers peak on Quadrantids, Perseids, and Geminids with smooth +/-3 day ramp', () => {
  const quiet = meteorRate(new Date('2026-11-01T22:00:00+08:00'))
  const geminids = meteorRate(new Date('2026-12-14T22:00:00+08:00'))
  assert(quiet >= 1 / 20 && quiet <= 1 / 6, `quiet rate out of range: ${quiet}`)
  assert(geminids > quiet * 8, `expected Geminids >> quiet (${geminids} vs ${quiet})`)

  for (const iso of [
    '2026-01-03T22:00:00+08:00',
    '2026-01-04T02:00:00+08:00',
    '2026-08-12T22:00:00+08:00',
    '2026-08-13T22:00:00+08:00',
    '2026-12-14T22:00:00+08:00',
  ]) {
    const r = meteorRate(new Date(iso))
    assert(r >= 1.5 && r <= 3, `${iso} peak rate out of 1.5-3/s range: ${r}/s`)
  }
  assert(meteorRate(new Date('2026-05-15T22:00:00+08:00')) <= 1 / 6)

  // 峰值前后平滑过渡，并跨年连续。
  const d10 = meteorRate(new Date('2026-12-10T22:00:00+08:00'))
  const d12 = meteorRate(new Date('2026-12-12T22:00:00+08:00'))
  const d13 = meteorRate(new Date('2026-12-13T22:00:00+08:00'))
  const d14 = meteorRate(new Date('2026-12-14T22:00:00+08:00'))
  const d15 = meteorRate(new Date('2026-12-15T22:00:00+08:00'))
  const d16 = meteorRate(new Date('2026-12-16T22:00:00+08:00'))
  const d18 = meteorRate(new Date('2026-12-18T22:00:00+08:00'))
  assert.equal(d10, quiet)
  assert(d14 > d13 && d13 > d12 && d12 > d10)
  assert(d14 > d15 && d15 > d16 && d16 > d18)
  assert.equal(d18, quiet)
  assert(meteorRate(new Date('2027-01-02T00:00:00Z')) > quiet)

  const skyQuiet = skyAt(new Date('2026-11-01T22:00:00+08:00'), LOCATION, 'autumn')
  const skyGeminids = skyAt(new Date('2026-12-14T22:00:00+08:00'), LOCATION, 'winter')
  assert(skyGeminids.meteorRate > skyQuiet.meteorRate * 5)
})

test('bright moonlight reduces meteor frequency and pixel alpha', () => {
  // 2026-11-24 为满月前后夜晚，与新月 2026-11-10 对比月光压暗效果。
  const newMoonNight = skyAt(new Date('2026-11-10T01:00:00+08:00'), LOCATION, 'autumn')
  const fullMoonNight = skyAt(new Date('2026-11-24T23:00:00+08:00'), LOCATION, 'autumn')
  assert(fullMoonNight.moonlight > newMoonNight.moonlight + .6)
  assert(fullMoonNight.meteorRate < newMoonNight.meteorRate)

  const sys = createMeteors(3)
  for (let i = 0; i < 400 && !sys.list.length; i++) tickMeteors(sys, { W: 360, H: 225, rate: .2, stars: 1 })
  tickMeteors(sys, { W: 360, H: 225, rate: .2, stars: 1 }, .1)
  const darkPx = meteorPixels(sys, 1)
  const moonPx = meteorPixels(sys, .5)
  assert(darkPx.length > 0 && moonPx.length <= darkPx.length)
  assert(moonPx[0][2] < darkPx[0][2])
})

test('meteors stay deterministic, short-lived, upper-sky bounded, and have head-to-tail fade', () => {
  const act = meteorActivity(new Date('2026-12-14T22:00:00+08:00'))
  const sim = (seed, W, H, ticks) => {
    const sys = createMeteors(seed)
    const frames = []
    for (let i = 0; i < ticks; i++) {
      tickMeteors(sys, { W, H, rate: act.rate, shower: act.shower, stars: 1 })
      for (const m of sys.list) assert(m.life > .3 && m.life <= 6, `unexpected life ${m.life}`)
      const px = meteorPixels(sys, 1)
      for (const [x, y, a] of px) {
        assert(x >= 0 && x < W, `x=${x} out of [0, ${W})`)
        assert(y >= 0 && y < H && y < H * .5, `y=${y} out of upper sky [0, ${H * .5})`)
        assert(a > 0 && a <= 1, `alpha=${a} invalid`)
      }
      if (px.length) frames.push(px)
    }
    return { list: sys.list, frames }
  }

  for (const [W, H] of [[80, 142], [98, 211], [360, 225], [640, 360]]) {
    const first = sim(42, W, H, 1200)
    const second = sim(42, W, H, 1200)
    assert.deepEqual(first, second)
    assert(first.frames.length > 0, `no meteors drawn at ${W}x${H}`)
    const multi = first.frames.find((px) => px.length >= 3)
    assert(multi, `expected head + tail blocks at ${W}x${H}`)
    assert.equal(multi[0][3], true)
    assert.equal(multi[1][3], false)
    assert(multi[0][2] > multi.at(-1)[2], 'expected head brighter than tail')
  }
})

test('all meteors of a night share one direction, shower and sporadic alike', () => {
  const gem = meteorActivity(new Date('2026-12-14T22:00:00+08:00'))
  const collect = (rate, shower) => {
    const sys = createMeteors(11)
    let left = 0, right = 0, prev = new Set()
    for (let i = 0; i < 6000; i++) {
      tickMeteors(sys, { W: 360, H: 225, rate, shower, stars: 1 })
      for (const m of sys.list) if (!prev.has(m)) {
        prev.add(m)
        if (m.vx < 0) left++
        else right++
      }
    }
    return { left, right }
  }
  const showerDirs = collect(gem.rate, gem.shower)
  assert(showerDirs.left > showerDirs.right * 4, `expected Geminids predominantly leftward: ${JSON.stringify(showerDirs)}`)
  // 同场流星雨里混入的零散流星必须跟着走，不能迎面飞。
  assert.equal(showerDirs.right, 0, `head-on meteors during Geminids: ${JSON.stringify(showerDirs)}`)
  const sporadicDirs = collect(.2, null)
  assert(sporadicDirs.left > 10 && sporadicDirs.right === 0, `expected sporadic one-way: ${JSON.stringify(sporadicDirs)}`)
  const quad = meteorActivity(new Date('2026-01-04T22:00:00+08:00'))
  const quadDirs = collect(quad.rate, quad.shower)
  assert(quadDirs.right > 10 && quadDirs.left === 0, `expected Quadrantids rightward and one-way: ${JSON.stringify(quadDirs)}`)
})

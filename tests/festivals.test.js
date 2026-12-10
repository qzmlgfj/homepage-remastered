import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOCATION, skyAt } from '../src/sky.js'
import { createBranch, drawBranch } from '../src/seasonBranch.js'
import { createSeasonalSky } from '../src/seasonalSky.js'
import { MOON_GLOW, MOON_GLOW_WARM, moonGlow } from '../src/moon.js'

test('non-Lichun period adds no extra spring blossom clusters to any season', () => {
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const base = createBranch(360, 225, season)
    const explicitOff = createBranch(360, 225, season, { lichun: false })
    assert.deepEqual(explicitOff, base)
    assert.equal(base.some(p => p.kind === 'spring'), false)
  }
})

test('Lichun adds early spring blossom clusters across all seasons and responsive widths', () => {
  for (let cssWidth = 280; cssWidth <= 1600; cssWidth += 40) {
    const W = Math.ceil(cssWidth / 4)
    const H = cssWidth <= 768 ? 211 : 225
    const mobile = cssWidth <= 768
    const orion = createSeasonalSky(W, H, mobile).orion
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      const plain = createBranch(W, H, season)
      const lichun = createBranch(W, H, season, { lichun: true })
      const blossoms = lichun.filter(p => p.kind === 'spring')
      assert(blossoms.length >= 6, `missing Lichun blossoms at ${cssWidth}px ${season}`)
      for (const p of blossoms) {
        assert(p.tone >= 2 && p.tone <= 5, `unexpected blossom tone ${p.tone}`)
        assert(p.x >= 0 && p.x < W && p.y >= 0 && p.y < H)
        assert(p.x < orion.x || p.y > orion.y + orion.height, `Lichun blossom overlaps Orion at ${cssWidth}px`)
      }
      assert.deepEqual(
        lichun.filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort(),
        plain.filter(p => p.tone < 2).map(p => `${p.x},${p.y},${p.tone}`).sort(),
      )
      const both = createBranch(W, H, season, { lanterns: true, lichun: true })
      assert(both.some(p => p.kind === 'lantern'))
      assert(both.some(p => p.kind === 'spring'))
      const keys = both.map(p => `${p.x},${p.y}`)
      assert.equal(new Set(keys).size, keys.length)
    }
  }
})

test('Lichun blossoms reuse spring pink palette even on a winter branch', () => {
  const W = 360, H = 225
  const skyDay = { alt: 30, top: [200, 220, 240], horizon: [248, 244, 236] }
  const plain = createBranch(W, H, 'winter', { lichun: false })
  const lichun = createBranch(W, H, 'winter', { lichun: true })
  const dPlain = new Uint8ClampedArray(W * H * 4).fill(210)
  const dLichun = new Uint8ClampedArray(W * H * 4).fill(210)
  drawBranch(dPlain, W, plain, 'winter', skyDay)
  drawBranch(dLichun, W, lichun, 'winter', skyDay)

  const blossoms = lichun.filter(p => p.kind === 'spring')
  assert(blossoms.some(p => {
    const off = (p.y * W + p.x) * 4
    // 春季粉花在白底上偏红暖（R 显著高于 B）
    return dLichun[off] > dLichun[off + 2] + 8 && dLichun[off] !== dPlain[off]
  }))
})

test('Lichun omits winter snow pixels so blossom clusters stay clear, while non-Lichun winter keeps snow', () => {
  const snowOf = branch => branch.filter(p => !p.kind && p.tone >= 2 && p.tone <= 5)
  const wintersweetOf = (branch, excludeKeys) => branch
    .filter(p => !p.kind && p.tone >= 6 && !excludeKeys?.has(`${p.x},${p.y}`))
    .map(p => `${p.x},${p.y},${p.tone}`)
    .sort()

  for (const [W, H] of [[360, 225], [98, 211]]) {
    const plain = createBranch(W, H, 'winter', { lichun: false })
    const lichun = createBranch(W, H, 'winter', { lichun: true })
    const blossomKeys = new Set(lichun.filter(p => p.kind === 'spring').map(p => `${p.x},${p.y}`))

    assert(snowOf(plain).length > 0, `expected winter snow on non-Lichun branch at ${W}x${H}`)
    assert.equal(plain.some(p => p.kind === 'spring'), false)

    assert.equal(snowOf(lichun).length, 0, `expected zero snow pixels on Lichun branch at ${W}x${H}`)
    assert(lichun.filter(p => p.kind === 'spring').length >= 6)
    assert(wintersweetOf(lichun).length > 0)
    assert.deepEqual(wintersweetOf(lichun, blossomKeys), wintersweetOf(plain, blossomKeys))
  }

  const W = 360, H = 225
  const skyDay = { alt: 30, top: [200, 220, 240], horizon: [248, 244, 236] }
  const plain = createBranch(W, H, 'winter', { lichun: false })
  const lichun = createBranch(W, H, 'winter', { lichun: true })
  const dPlain = new Uint8ClampedArray(W * H * 4).fill(210)
  const dLichun = new Uint8ClampedArray(W * H * 4).fill(210)
  drawBranch(dPlain, W, plain, 'winter', skyDay)
  drawBranch(dLichun, W, lichun, 'winter', skyDay)

  const blossomKeys = new Set(lichun.filter(p => p.kind === 'spring').map(p => `${p.x},${p.y}`))
  const exposedSnow = snowOf(plain).filter(p => !blossomKeys.has(`${p.x},${p.y}`))
  assert(exposedSnow.length > 0)
  for (const p of exposedSnow) {
    const off = (p.y * W + p.x) * 4
    assert.notEqual(dPlain[off], 210)
    assert.equal(dLichun[off], 210)
  }
})

test('Mid-Autumn moon glow turns warm gold with ~1.3x radius while ordinary nights remain pixel-identical', () => {
  const W = 360, H = 225
  const moon = { alt: 37, az: 137, fraction: .98 }
  const normalDefault = moonGlow(W, H, moon, 1)
  const normalExplicit = moonGlow(W, H, moon, 1, false)
  const midautumn = moonGlow(W, H, moon, 1, true)

  assert.deepEqual(normalDefault, normalExplicit)
  assert.deepEqual(normalDefault.color, MOON_GLOW)
  assert.deepEqual(midautumn.color, MOON_GLOW_WARM)
  assert(midautumn.color[0] > midautumn.color[2] && normalDefault.color[2] > normalDefault.color[0])
  assert(Math.abs(midautumn.R / normalDefault.R - 1.3) < 1e-6)
  assert(midautumn.strength > normalDefault.strength)

  // 地平线以下或白天均无月晕效果
  assert.equal(moonGlow(W, H, { ...moon, alt: -10 }, 1, true), null)
  assert.equal(moonGlow(W, H, moon, 0, true), null)

  // 普通夜月晕混色结果与重构前完全逐像素一致
  const renderGlow = (mg, color) => {
    const out = new Uint8ClampedArray(W * H * 3)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 10, g = 14, b = 34
      if (mg) {
        const dist = Math.hypot(x - mg.x, y - mg.y) / mg.R
        if (dist < 1) {
          const a = mg.strength * (1 - dist) ** 2
          r += (color[0] - r) * a; g += (color[1] - g) * a; b += (color[2] - b) * a
        }
      }
      const i = (y * W + x) * 3
      out[i] = Math.round(r); out[i + 1] = Math.round(g); out[i + 2] = Math.round(b)
    }
    return out
  }
  const legacyNormal = { x: normalDefault.x, y: normalDefault.y, R: 5 * 7, strength: .2 * moon.fraction }
  assert.deepEqual(renderGlow(normalDefault, normalDefault.color), renderGlow(legacyNormal, MOON_GLOW))
  assert.notDeepEqual(renderGlow(midautumn, midautumn.color), renderGlow(normalDefault, normalDefault.color))
})

test('Mid-Autumn skyAt activates warm glow only on 8/15 night without forcing full moon phase', () => {
  const midautumn = skyAt(new Date('2026-09-25T21:00:00+08:00'), LOCATION, 'autumn')
  assert.equal(midautumn.festival.midautumn, true)
  assert(midautumn.moon.alt > 0)
  assert(midautumn.moon.fraction > .95 && midautumn.moon.fraction < 1)

  const ordinaryFullMoon = skyAt(new Date('2026-11-24T23:00:00+08:00'), LOCATION, 'autumn')
  assert.equal(ordinaryFullMoon.festival.midautumn, false)

  const ordinaryNight = skyAt(new Date('2026-12-10T21:00:00+08:00'), LOCATION, 'winter')
  assert.equal(ordinaryNight.festival.midautumn, false)
})

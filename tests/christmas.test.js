import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHRISTMAS_GLOW, createChristmas, tickChristmas, christmasPixels } from '../src/christmas.js'
import { createBranch, drawBranch } from '../src/seasonBranch.js'
import { createSeasonalSky } from '../src/seasonalSky.js'

const seasons = ['spring', 'summer', 'autumn', 'winter']
const night = { W: 360, H: 225, active: true, stars: 1 }
const bulbs = branch => branch.filter(p => p.kind === 'christmas')
const stockings = branch => branch.filter(p => p.kind === 'stocking')
const key = p => `${p.x},${p.y}`

test('Christmas off preserves the ordinary and Lichun branches', () => {
  for (const season of seasons) for (const lichun of [false, true]) {
    const plain = createBranch(98, 211, season, { lichun })
    assert.deepEqual(createBranch(98, 211, season, { lichun, christmas: false }), plain)
    assert.equal(bulbs(plain).length, 0)
    assert.equal(stockings(plain).length, 0)
  }
})

function checkTiltedStocking(stocking, wood, scale) {
  const large = scale >= .75
  const cx = Math.round(41 * scale)
  const bottom = Math.max(...wood.filter(p => p.x === cx).map(p => p.y))
  // 挂绳紧贴枝底，奶白绒边下是纯红长袜，袜筒斜向右下，圆袜尖朝左下。
  const rows = large
    ? ['.....|...', '.....|...', '....www..', '..wwwwc..', '..cwwc...',
       '...lrm...', '...lrm...', '....lrm..', '....lrm..', '....lrm..',
       '.....lrm.', '....lrrm.', '...lrrrm.', '..lrrrm..', '...rrm...']
    : ['....|..', '....|..', '...www.', '.wwwwc.', '..lrm..', '..lrm..',
       '...lrm.', '...lrm.', '..lrrm.', '.lrrrm.', '..rrm..']
  const left = cx - rows[0].indexOf('|')
  const pixels = new Map(stocking.map(p => [key(p), p.color]))
  for (const [dy, row] of rows.entries()) {
    for (const [dx, color] of [...row].entries()) {
      if (color === '.') continue
      const point = `${left + dx},${bottom + 1 + dy}`
      assert.equal(pixels.get(point), color, `stocking at ${point}, scale ${scale}`)
      pixels.delete(point)
    }
  }
  assert.equal(pixels.size, 0)
}

test('lights and a long red stocking with a cream cuff and rounded down-left toe clear wood, emitters and constellations at 280–1600px', () => {
  // 连续四个 CSS 宽度共用一格；768px 的断点恰好在格子边界。
  for (let W = 70; W <= 400; W++) {
    const mobile = W <= 192
    const H = mobile ? 211 : 225
    const { orion, extras } = createSeasonalSky(W, H, mobile)
    for (const season of seasons) {
      const branch = createBranch(W, H, season, { christmas: true })
      const lights = bulbs(branch)
      const stocking = stockings(branch)
      const plain = createBranch(W, H, season)
      const wood = branch.filter(p => p.tone < 2)
      const emitters = new Set(branch.filter(p => !p.kind && p.tone >= 2).map(key))
      assert(lights.length >= 8 && lights.length <= 10, `${W * 4}px ${season}`)
      assert.equal(lights.filter(p => p.color === 3).length, 2)
      assert.equal(new Set(branch.map(key)).size, branch.length)
      assert.deepEqual(wood, plain.filter(p => p.tone < 2))
      const woodKeys = new Set(wood.map(key))
      const lightKeys = new Set(lights.map(key))
      assert(stocking.every(p => !woodKeys.has(key(p)) && !lightKeys.has(key(p))))
      checkTiltedStocking(stocking, wood, Math.min(1, (48 + (W * 4 - 390) / 20) / 84))
      for (const p of lights) {
        assert(Number.isInteger(p.color) && p.color >= 0 && p.color < 4)
        assert(wood.some(w => Math.abs(w.x - p.x) + Math.abs(w.y - p.y) === 1))
        assert(lights.every(q => p === q || Math.hypot(q.x - p.x, q.y - p.y) >= Math.sqrt(8)))
      }
      for (const p of [...lights, ...stocking]) {
        assert(Number.isInteger(p.x) && Number.isInteger(p.y))
        assert(p.x >= 0 && p.x < W && p.y >= 0 && p.y < H)
        assert(!emitters.has(key(p)))
        assert(p.x + 1 < orion.x || p.y - 1 > orion.y + orion.height)
        for (const star of extras[season] ?? []) {
          assert(Math.max(Math.abs(star.x - p.x), Math.abs(star.y - p.y)) > (star.major ? 2 : 1))
        }
      }
    }
  }
})

test('warm bulbs brighten at dusk with a softer diagonal halo and no edge wrapping', () => {
  const W = 5, H = 5
  const dayRGB = [[216, 180, 110], [233, 223, 202], [207, 150, 85], [184, 93, 100]]
  const nightRGB = [[255, 216, 134], [255, 242, 212], [245, 182, 101], [227, 119, 127]]
  function render(x, y, color, alt) {
    const data = new Uint8ClampedArray(W * H * 4)
    drawBranch(data, W, [{ x, y, kind: 'christmas', color }], 'winter', {
      alt, top: [7, 10, 23], horizon: [30, 50, 70],
    })
    return Array.from({ length: W * H }, (_, i) => data.slice(i * 4, i * 4 + 3))
  }
  const scale = (rgb, alpha) => new Uint8ClampedArray(rgb.map(c => c * alpha))
  for (const color of [0, 1, 2, 3]) for (const [x, y] of [[2, 2], [0, 0], [4, 4], [0, 4], [4, 0]]) {
    const day = render(x, y, color, 30)
    const dusk = render(x, y, color, 0)
    const dark = render(x, y, color, -18)
    for (let i = 0; i < W * H; i++) {
      const d2 = (i % W - x) ** 2 + (Math.floor(i / W) - y) ** 2
      assert.deepEqual(day[i], scale(dayRGB[color], d2 === 0 ? .48 : 0))
      assert.deepEqual(dark[i], scale(nightRGB[color], [.8, .20, .07][d2] ?? 0))
      if (d2 <= 2) assert(day[i][0] < dusk[i][0] && dusk[i][0] < dark[i][0])
      else assert.deepEqual(dusk[i], day[i])
    }
  }
})

test('tall narrow autumn skies leave room for Cassiopeia next to the twig tips', () => {
  for (const H of [270, 300, 350]) for (let W = 70; W <= 82; W++) {
    const branch = createBranch(W, H, 'autumn', { christmas: true })
    const stars = createSeasonalSky(W, H, true).extras.autumn
    assert(bulbs(branch).length >= 8)
    for (const p of [...bulbs(branch), ...stockings(branch)]) for (const star of stars) {
      assert(Math.max(Math.abs(p.x - star.x), Math.abs(p.y - star.y)) > 1)
    }
  }
})

test('stocking stays warm and readable day and night, with softer twine and no edge wrapping', () => {
  const wool = {
    '|': [184, 158, 124], w: [243, 234, 216], c: [214, 203, 182],
    l: [214, 88, 98], r: [186, 63, 74], m: [142, 44, 54],
  }
  for (const W of [80, 360]) for (const alt of [-18, 30]) {
    const H = 100
    const stocking = stockings(createBranch(W, H, 'winter', { christmas: true }))
    const sky = { alt, top: [8, 12, 28], horizon: [234, 223, 209] }
    const data = new Uint8ClampedArray(W * H * 4)
    drawBranch(data, W, stocking, 'winter', sky)
    for (const p of stocking) {
      const i = (p.y * W + p.x) * 4
      const alpha = p.color === '|' ? .50 : alt > 0 ? .82 : .76
      const rgb = wool[p.color].map((v, c) => {
        const day = Math.round(v + (sky.horizon[c] - v) * .08)
        return (alt > 0 ? day : v) * alpha
      })
      assert.deepEqual(data.slice(i, i + 4), new Uint8ClampedArray([...rgb, 0]))
    }
    assert.equal(data.filter(v => v !== 0).length, stocking.length * 3)
    const outside = [[-1, 1], [W, 1], [1, -1], [1, H]].map(([x, y]) => ({ ...stocking[0], x, y }))
    const blank = new Uint8ClampedArray(data.length)
    drawBranch(blank, W, outside, 'winter', sky)
    assert(blank.every(v => v === 0))
  }
})

test('only staggered champagne highlights breathe on the same bulbs over time', () => {
  assert.equal(CHRISTMAS_GLOW, 'rgb(255,242,206)')
  const lights = bulbs(createBranch(night.W, night.H, 'winter', { christmas: true }))
  const state = { ...night, lights }
  const sys = createChristmas(), repeat = createChristmas()
  let previous
  for (let i = 0; i < 1200; i++) {
    tickChristmas(sys, state)
    tickChristmas(repeat, state)
    const px = christmasPixels(sys)
    assert.deepEqual(px, christmasPixels(repeat))
    assert.deepEqual(px.map(([x, y]) => [x, y]), lights.map(p => [p.x, p.y]))
    const values = px.map(([, , alpha]) => alpha)
    assert(values.every(a => a >= .04 && a <= .20))
    assert(new Set(values).size > 1)
    if (previous) {
      assert.notDeepEqual(values, previous)
      assert(values.every((a, j) => Math.abs(a - previous[j]) < .008))
    }
    previous = values
  }
  assert.deepEqual(christmasPixels(sys, .5), christmasPixels(sys).map(([x, y, a]) => [x, y, a / 2]))
})

test('daylight, leaving Christmas or removing all bulbs immediately clears the twinkle', () => {
  const state = { ...night, lights: [{ x: 2, y: 3 }] }
  for (const off of [{ active: false }, { stars: 0 }, { stars: -.1 }, { lights: [] }]) {
    const sys = createChristmas()
    tickChristmas(sys, state)
    assert.equal(christmasPixels(sys).length, 1)
    assert.deepEqual(christmasPixels(sys, 0), [])
    tickChristmas(sys, { ...state, ...off })
    assert.deepEqual(christmasPixels(sys), [])
    tickChristmas(sys, night, 60)
    assert.deepEqual(christmasPixels(sys), [])
  }
})

test('twinkles are bounded by the canvas and the ten branch lights', () => {
  const sys = createChristmas()
  const lights = [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: night.W, y: 0 }, { x: 0, y: night.H }]
  for (let x = 0; x < 500; x++) lights.push({ x, y: 0 })
  tickChristmas(sys, { ...night, lights })
  assert.deepEqual(christmasPixels(sys).map(([x, y]) => [x, y]), Array.from({ length: 10 }, (_, x) => [x, 0]))
})

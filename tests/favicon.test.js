import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAVICON_SIZE, FAVICON_THROTTLE_MS, createFaviconUpdater, faviconKey, renderFaviconPixels } from '../src/favicon.js'
import { LOCATION, skyAt } from '../src/sky.js'

const DAY_SKY = { alt: 36, top: [120, 175, 228], mid: [185, 214, 238], horizon: [242, 236, 222] }
const TWILIGHT_SKY = { alt: 0, top: [52, 70, 126], mid: [168, 134, 162], horizon: [242, 164, 136] }
const NIGHT_SKY = { alt: -30, top: [8, 12, 28], mid: [12, 18, 40], horizon: [16, 24, 52] }

function pxAt(pixels, x, y) {
  const i = (y * FAVICON_SIZE + x) * 4
  return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]
}

function litStats(pixels) {
  let count = 0
  let sumX = 0
  for (let y = 0; y < FAVICON_SIZE; y++) {
    for (let x = 0; x < FAVICON_SIZE; x++) {
      const [r] = pxAt(pixels, x, y)
      if (r > 180) {
        count++
        sumX += x
      }
    }
  }
  return { count, avgX: count ? sumX / count : 0 }
}

test('output buffer is 16x16 RGBA with all channels in 0-255', () => {
  const samples = [
    DAY_SKY,
    TWILIGHT_SKY,
    { ...NIGHT_SKY, moon: { fraction: 1, phase: 0.5 } },
    { ...NIGHT_SKY, moon: { fraction: 0.15, phase: 0.12 } },
    { ...NIGHT_SKY, moon: { fraction: 0.5, phase: 0.75 } },
    { ...NIGHT_SKY, moon: { fraction: 0, phase: 0 } },
    { alt: 20, top: [-30, 300, NaN], mid: [Infinity, 128, -5], horizon: [256, 0, 127.6] },
  ]
  for (const sky of samples) {
    const pixels = renderFaviconPixels(sky)
    assert(pixels instanceof Uint8ClampedArray)
    assert.equal(pixels.length, FAVICON_SIZE * FAVICON_SIZE * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = pixels[i + c]
        assert(Number.isInteger(v) && v >= 0 && v <= 255)
      }
      assert.equal(pixels[i + 3], 255)
    }
  }
})

test('same input and same quantized bucket produce identical key and pixels', () => {
  const a = { ...DAY_SKY, top: [120, 180, 228] }
  const b = { ...DAY_SKY, top: [122, 178, 226] }
  assert.equal(faviconKey(a), faviconKey(b))
  assert.deepEqual(renderFaviconPixels(a), renderFaviconPixels(b))
  assert.deepEqual(renderFaviconPixels(NIGHT_SKY), renderFaviconPixels(NIGHT_SKY))
})

test('day, twilight, and night produce different icons', () => {
  const day = renderFaviconPixels(DAY_SKY)
  const twilight = renderFaviconPixels(TWILIGHT_SKY)
  const night = renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 0.5, phase: 0.25 } })
  assert.notEqual(faviconKey(DAY_SKY), faviconKey(TWILIGHT_SKY))
  assert.notEqual(faviconKey(DAY_SKY), faviconKey(NIGHT_SKY))
  assert.notEqual(faviconKey(TWILIGHT_SKY), faviconKey(NIGHT_SKY))
  assert.notDeepEqual(day, night)
  assert.notDeepEqual(day, twilight)
  assert.notDeepEqual(twilight, night)
})

test('full moon has clearly more lit pixels than crescent, and bright side matches northern hemisphere phase', () => {
  const full = litStats(renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 1, phase: 0.5 } }))
  const quarterWaxing = litStats(renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 0.5, phase: 0.25 } }))
  const quarterWaning = litStats(renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 0.5, phase: 0.75 } }))
  const crescent = litStats(renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 0.15, phase: 0.12 } }))

  assert(full.count > quarterWaxing.count && quarterWaxing.count > crescent.count)
  assert(full.count - crescent.count >= 40)
  assert(crescent.count > 0)
  // phase < 0.5 亮面偏右（x > 7.5），phase > 0.5 亮面偏左（x < 7.5）
  assert(quarterWaxing.avgX > 8)
  assert(quarterWaning.avgX < 7)
  assert(crescent.avgX > 9)
})

test('new moon keeps zero bright lit pixels while showing a visible lunar contour', () => {
  const pixels = renderFaviconPixels({ ...NIGHT_SKY, moon: { fraction: 0, phase: 0 } })
  assert.equal(litStats(pixels).count, 0)
  const [skyR, skyG, skyB] = pxAt(pixels, 0, 7)
  const skySum = skyR + skyG + skyB
  for (const [rx, ry] of [[6, 3], [9, 3], [3, 7], [12, 7], [6, 12], [9, 12]]) {
    const [r, g, b] = pxAt(pixels, rx, ry)
    assert(r + g + b > skySum + 100, `rim pixel (${rx},${ry}) should stand out from night sky`)
  }
})

test('real skyAt scenarios yield distinct day, dusk, full moon, and crescent moon favicons', () => {
  const noon = skyAt(new Date('2026-12-10T12:00:00+08:00'), LOCATION)
  const dusk = skyAt(noon.times.sunset, LOCATION)
  const fullNight = skyAt(new Date('2026-12-23T22:00:00+08:00'), LOCATION)
  const crescentNight = skyAt(new Date('2026-12-13T22:00:00+08:00'), LOCATION)

  assert(faviconKey(noon).startsWith('day:'))
  assert(faviconKey(dusk).startsWith('twilight:'))
  assert(faviconKey(fullNight).startsWith('night:f16:'))
  assert(faviconKey(crescentNight).startsWith('night:r'))

  const fullStats = litStats(renderFaviconPixels(fullNight))
  const crescentStats = litStats(renderFaviconPixels(crescentNight))
  assert(fullStats.count > crescentStats.count + 40)
  assert(crescentStats.avgX > 9)
})

test('updater deduplicates by key, throttles at 250ms, and never alters document.title', () => {
  let time = 1000
  let nextId = 1
  const timers = new Map()
  const link = { rel: 'icon', type: 'image/png', href: './favicon.png' }
  let renderCalls = 0
  const doc = {
    title: 'Welcome to Antrol',
    querySelector: (sel) => (sel === 'link[rel~="icon"]' ? link : null),
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        imageSmoothingEnabled: true,
        fillStyle: '',
        fillRect() {},
      }),
      toDataURL: () => {
        renderCalls++
        return `data:image/png;base64,frame-${renderCalls}`
      },
    }),
  }

  const updater = createFaviconUpdater({
    doc,
    now: () => time,
    setTimer: (fn, ms) => {
      const id = nextId++
      timers.set(id, { fn, ms })
      return id
    },
    clearTimer: (id) => timers.delete(id),
  })

  // 首次立即更新
  assert.equal(updater.update(DAY_SKY), true)
  assert.equal(renderCalls, 1)
  assert.equal(link.type, 'image/png')
  assert.equal(link.href, 'data:image/png;base64,frame-1')

  // 同 key（容差内颜色微调）不重画
  assert.equal(updater.update({ ...DAY_SKY, top: [121, 176, 229] }), false)
  assert.equal(renderCalls, 1)

  // 250ms 窗口内连续变化只排队一次，并在到期后按最新状态刷新
  time = 1050
  assert.equal(updater.update(TWILIGHT_SKY), false)
  assert.equal(timers.size, 1)
  assert.equal([...timers.values()][0].ms, FAVICON_THROTTLE_MS - 50)
  time = 1120
  assert.equal(updater.update(NIGHT_SKY), false)
  assert.equal(renderCalls, 1)
  assert.equal(timers.size, 1)

  time = 1250
  const [id, task] = [...timers.entries()][0]
  timers.delete(id)
  task.fn()
  assert.equal(renderCalls, 2)
  assert.equal(link.href, 'data:image/png;base64,frame-2')

  // 若节流期间回到已应用的 key，取消挂起定时器
  time = 1300
  updater.update(DAY_SKY)
  assert.equal(timers.size, 1)
  updater.update(NIGHT_SKY)
  assert.equal(timers.size, 0)

  // dispose 清理挂起定时器
  time = 1350
  updater.update(TWILIGHT_SKY)
  assert.equal(timers.size, 1)
  updater.dispose()
  assert.equal(timers.size, 0)
  assert.equal(doc.title, 'Welcome to Antrol')
})

test('updater silently keeps original favicon when canvas is unavailable or throws', () => {
  const link = { rel: 'icon', type: 'image/png', href: './favicon.png' }

  const noCtx = createFaviconUpdater({
    doc: {
      querySelector: () => link,
      createElement: () => ({ getContext: () => null }),
    },
  })
  assert.equal(noCtx.update(DAY_SKY), false)
  assert.equal(link.href, './favicon.png')

  const throwing = createFaviconUpdater({
    doc: {
      querySelector: () => link,
      createElement: () => ({
        getContext: () => ({ fillRect() {} }),
        toDataURL: () => { throw new Error('blocked') },
      }),
    },
  })
  assert.equal(throwing.update(NIGHT_SKY), false)
  assert.equal(link.href, './favicon.png')

  const emptyUrl = createFaviconUpdater({
    doc: {
      querySelector: () => link,
      createElement: () => ({
        getContext: () => ({ fillRect() {} }),
        toDataURL: () => 'data:,',
      }),
    },
  })
  assert.equal(emptyUrl.update(TWILIGHT_SKY), false)
  assert.equal(link.href, './favicon.png')

  const noLink = createFaviconUpdater({ doc: { querySelector: () => null } })
  assert.equal(noLink.update(DAY_SKY), false)
})

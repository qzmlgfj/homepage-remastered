// 动态像素 favicon：根据天色与月相生成 16×16 硬边像素图标，并在浏览器端节流更新。
export const FAVICON_SIZE = 16
export const FAVICON_SCALE = 4
export const FAVICON_THROTTLE_MS = 250

const DAY_PALETTE = {
  C: [255, 247, 200],
  Y: [255, 224, 102],
  M: [255, 190, 59],
  O: [235, 143, 30],
  R: [245, 166, 35],
}

const DAY_SPRITE = [
  '................',
  '................',
  '.......RR.......',
  '...R...RR...R...',
  '....R......R....',
  '......OOOO......',
  '.....OMYYMO.....',
  '..RR.OYCCYO.RR..',
  '..RR.OYCCYO.RR..',
  '.....OMYYMO.....',
  '......OOOO......',
  '....R......R....',
  '...R...RR...R...',
  '.......RR.......',
  '................',
  '................',
]

const TWILIGHT_PALETTE = {
  C: [255, 236, 158],
  Y: [255, 196, 86],
  M: [245, 138, 66],
  O: [228, 92, 54],
  R: [250, 152, 76],
  G: [236, 146, 84],
}

const TWILIGHT_SPRITE = [
  '................',
  '................',
  '................',
  '.......RR.......',
  '...R........R...',
  '................',
  '......OOOO......',
  '.....OMYYMO.....',
  '....OMYCCYMO....',
  '....OYCCCCYO....',
  '..R.OMYCCYMO.R..',
  '....OOMYYMOO....',
  '......GGGG......',
  '.......GG.......',
  '................',
  '................',
]

const NIGHT_STARS = [[1, 2], [14, 3], [2, 13], [13, 13]]
const STAR_COLOR = [128, 138, 178]
const MOON_WIDTHS = [2, 3, 4, 5, 5, 5, 5, 4, 3, 2]
const MOON_MARIA = [[-0.32, -0.28, 0.3], [0.24, -0.05, 0.24], [-0.08, 0.36, 0.22]]
const MOON_LIT = [244, 238, 208]
const MOON_MARE = [212, 208, 190]
const MOON_RIM = [98, 114, 152]
const MOON_DARK = [42, 52, 78]

const clampByte = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(255, Math.round(v))) : 0)
const quantColor = (c) => (Array.isArray(c) && c.length >= 3
  ? [0, 1, 2].map((i) => clampByte(Math.round(clampByte(c[i]) / 12) * 12))
  : [0, 0, 0])
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t)

function skyRowColor(top, mid, horizon, t) {
  return t < 0.55 ? mix(top, mid, t / 0.55) : mix(mid, horizon, (t - 0.55) / 0.45)
}

function setPx(d, x, y, color) {
  const i = (y * FAVICON_SIZE + x) * 4
  d[i] = clampByte(color[0])
  d[i + 1] = clampByte(color[1])
  d[i + 2] = clampByte(color[2])
  d[i + 3] = 255
}

function drawSprite(d, sprite, palette) {
  for (let y = 0; y < FAVICON_SIZE; y++) {
    const row = sprite[y]
    for (let x = 0; x < FAVICON_SIZE; x++) {
      const color = palette[row[x]]
      if (color) setPx(d, x, y, color)
    }
  }
}

// 将天色与月相量化为离散规格，保证相同 key 一定生成逐像素一致的图标。
function faviconSpec(sky) {
  const s = sky ?? {}
  const top = quantColor(s.top)
  const horizon = quantColor(s.horizon)
  const mid = s.mid ? quantColor(s.mid) : quantColor([0, 1, 2].map((i) => (top[i] + horizon[i]) / 2))
  const alt = Number.isFinite(s.alt) ? s.alt : 0
  const mode = alt < -6 ? 'night' : alt < 6 ? 'twilight' : 'day'
  const rawPhase = Number.isFinite(s.moon?.phase) ? s.moon.phase : 0.25
  const phase = ((rawPhase % 1) + 1) % 1
  const rawFrac = Number.isFinite(s.moon?.fraction) ? s.moon.fraction : (1 - Math.cos(phase * Math.PI * 2)) / 2
  const fracStep = Math.round(Math.max(0, Math.min(1, rawFrac)) * 16)
  // 北半球肉眼观感：phase < 0.5 亮面在右，> 0.5 亮面在左。
  const side = phase < 0.5 ? 1 : -1
  const moonTag = fracStep === 0 ? 'n0' : fracStep === 16 ? 'f16' : `${side > 0 ? 'r' : 'l'}${fracStep}`
  return { mode, top, mid, horizon, fracStep, side, moonTag }
}

export function faviconKey(sky) {
  const { mode, top, mid, horizon, moonTag } = faviconSpec(sky)
  const colors = `${top.join(',')}:${mid.join(',')}:${horizon.join(',')}`
  return mode === 'night' ? `night:${moonTag}:${colors}` : `${mode}:${colors}`
}

function drawNightMoon(d, fracStep, side) {
  const k = 1 - 2 * (fracStep / 16)
  for (let ry = 0; ry < MOON_WIDTHS.length; ry++) {
    const y = ry + 3
    const w = MOON_WIDTHS[ry]
    const x0 = 8 - w
    const x1 = 7 + w
    const prevW = MOON_WIDTHS[ry - 1] ?? 0
    const nextW = MOON_WIDTHS[ry + 1] ?? 0
    for (let x = x0; x <= x1; x++) {
      const dx = x - 7.5
      const dy = y - 7.5
      if ((dx * side) / w > k) {
        const nx = dx / 5
        const ny = dy / 5
        const mare = MOON_MARIA.some(([cx, cy, cr]) => (nx - cx) ** 2 + (ny - cy) ** 2 < cr * cr)
        setPx(d, x, y, mare ? MOON_MARE : MOON_LIT)
      } else {
        const isRim = ry === 0 || ry === MOON_WIDTHS.length - 1 || x === x0 || x === x1 ||
          x < 8 - prevW || x > 7 + prevW || x < 8 - nextW || x > 7 + nextW
        setPx(d, x, y, isRim ? MOON_RIM : MOON_DARK)
      }
    }
  }
}

export function renderFaviconPixels(sky) {
  const { mode, top, mid, horizon, fracStep, side } = faviconSpec(sky)
  const d = new Uint8ClampedArray(FAVICON_SIZE * FAVICON_SIZE * 4)
  if (mode === 'twilight') {
    for (let y = 0; y < 12; y++) {
      const color = skyRowColor(top, mid, horizon, y / 11)
      for (let x = 0; x < FAVICON_SIZE; x++) setPx(d, x, y, color)
    }
    const horizonEdge = mix(top, mid, 0.25).map((v) => v * 0.42)
    const ground = top.map((v) => v * 0.28)
    for (let y = 12; y < FAVICON_SIZE; y++) {
      const color = y === 12 ? horizonEdge : ground
      for (let x = 0; x < FAVICON_SIZE; x++) setPx(d, x, y, color)
    }
    drawSprite(d, TWILIGHT_SPRITE, TWILIGHT_PALETTE)
    return d
  }

  for (let y = 0; y < FAVICON_SIZE; y++) {
    const color = skyRowColor(top, mid, horizon, y / (FAVICON_SIZE - 1))
    for (let x = 0; x < FAVICON_SIZE; x++) setPx(d, x, y, color)
  }
  if (mode === 'day') {
    drawSprite(d, DAY_SPRITE, DAY_PALETTE)
    return d
  }

  for (const [sx, sy] of NIGHT_STARS) setPx(d, sx, sy, STAR_COLOR)
  drawNightMoon(d, fracStep, side)
  return d
}

// 浏览器薄封装：按量化 key 去重并按时间间隔节流，出错时静默保留原图标。
export function createFaviconUpdater(options = {}) {
  const {
    doc = globalThis.document,
    interval = FAVICON_THROTTLE_MS,
    now = () => Date.now(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
    render,
  } = options

  let canvas = null
  let appliedKey = ''
  let lastRun = -Infinity
  let pendingSky = null
  let pendingKey = ''
  let timer = 0

  function renderDataUrl(pixels) {
    if (render) return render(pixels)
    try {
      if (!doc?.createElement) return null
      if (!canvas) {
        canvas = doc.createElement('canvas')
        canvas.width = FAVICON_SIZE * FAVICON_SCALE
        canvas.height = FAVICON_SIZE * FAVICON_SCALE
      }
      const ctx = canvas.getContext?.('2d')
      if (!ctx) return null
      ctx.imageSmoothingEnabled = false
      for (let y = 0; y < FAVICON_SIZE; y++) {
        for (let x = 0; x < FAVICON_SIZE; x++) {
          const i = (y * FAVICON_SIZE + x) * 4
          ctx.fillStyle = `rgb(${pixels[i]},${pixels[i + 1]},${pixels[i + 2]})`
          ctx.fillRect(x * FAVICON_SCALE, y * FAVICON_SCALE, FAVICON_SCALE, FAVICON_SCALE)
        }
      }
      const url = canvas.toDataURL?.('image/png')
      return typeof url === 'string' && url.startsWith('data:image/png') ? url : null
    } catch {
      return null
    }
  }

  function clearPending() {
    if (timer) {
      clearTimer(timer)
      timer = 0
    }
    pendingSky = null
    pendingKey = ''
  }

  function apply(sky, key) {
    try {
      const link = doc?.querySelector?.('link[rel~="icon"]')
      if (!link) {
        lastRun = now()
        return false
      }
      const url = renderDataUrl(renderFaviconPixels(sky))
      lastRun = now()
      if (!url) return false
      link.type = 'image/png'
      link.href = url
      appliedKey = key
      return true
    } catch {
      return false
    }
  }

  function flush() {
    timer = 0
    const sky = pendingSky
    const key = pendingKey
    pendingSky = null
    pendingKey = ''
    if (sky && key !== appliedKey) apply(sky, key)
  }

  function update(sky) {
    if (!sky) return false
    const key = faviconKey(sky)
    if (key === appliedKey) {
      clearPending()
      return false
    }
    const elapsed = now() - lastRun
    if (elapsed >= interval) {
      clearPending()
      return apply(sky, key)
    }
    pendingSky = sky
    pendingKey = key
    if (!timer) timer = setTimer(flush, Math.max(0, interval - elapsed))
    return false
  }

  function dispose() {
    clearPending()
    canvas = null
  }

  return { update, dispose }
}

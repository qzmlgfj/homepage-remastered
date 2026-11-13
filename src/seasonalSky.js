// 静态星空装饰；坐标单位与天空一致，均为 4px 网格。
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const random = (seed) => () => ((seed = seed * 16807 % 2147483647) / 2147483647)
const clamp = (x) => Math.max(0, Math.min(1, x))
const COOL = [222, 231, 248], BLUE = [205, 222, 255], WARM = [255, 214, 170]

function clearance(x, y, boxes) {
  let distance = Infinity
  for (const b of boxes) {
    distance = Math.min(distance, Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)))
  }
  return clamp(distance / 6)
}

// 优先寻找留白；手机无完整空位时使用低亮度背景构图。
function orionBounds(W, H, boxes, mobile) {
  for (const height of mobile ? [24, 20, 16] : [38, 30, 24]) {
    const width = Math.round(height * .78)
    for (let y = 5; y + height < H - 5; y += 3) {
      for (let x = W - width - 6; x >= 6; x -= 3) {
        if (!boxes.some(b => x < b.right + 4 && x + width > b.left - 4 && y < b.bottom + 4 && y + height > b.top - 4)) {
          return { x, y, width, height }
        }
      }
    }
  }
  if (!mobile) return null
  const height = Math.min(24, H - 10), width = Math.min(Math.round(height * .78), W - 10)
  if (width <= 0 || height <= 0) return null
  const x = W - width - 5
  let bestY = 5, bestScore = Infinity
  for (let y = 5; y <= H - height - 5; y++) {
    const overlap = boxes.reduce((sum, b) => sum
      + Math.max(0, Math.min(x + width, b.right) - Math.max(x, b.left))
      * Math.max(0, Math.min(y + height, b.bottom) - Math.max(y, b.top)), 0)
    const score = overlap + Math.abs(y - H * .45) * .01
    if (score < bestScore) { bestScore = score; bestY = y }
  }
  return { x, y: bestY, width, height, background: true }
}

// 银河光带：中心线 a·u + b·v = c（u、v 为归一化坐标），half 为半宽占短边的比例。
function bandField(W, H, boxes, mobile, { a, b, c, half }) {
  const dust = new Float32Array(W * H)
  const short = Math.min(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H
    const distance = Math.abs(a * u + b * v - c) / Math.hypot(a / W, b / H)
    const edge = clamp(1 - distance / (short * half))
    const cloud = .58 + .20 * Math.sin(u * 23 + v * 17) + .12 * Math.sin(u * 53 - v * 29)
    // 手机正文占据大部分屏幕：云带减弱但保持连续，亮星仍完全避让。
    const visibility = clearance(x, y, boxes)
    dust[y * W + x] = edge ** 2 * cloud * (mobile ? .32 + .68 * visibility : visibility)
  }
  return dust
}

// 固定数量的归一化候选点：缩放只改变坐标，不重新抽取形状。
function bandStars(dust, W, H, boxes, seed, density = 1) {
  const rnd = random(seed)
  const stars = []
  for (let i = 0; i < 900; i++) {
    const x = Math.min(W - 1, Math.floor(rnd() * W))
    const y = Math.min(H - 1, Math.floor(rnd() * H))
    const b = .12 + rnd() * .30
    if (dust[y * W + x] > .08 && i < W * H / 150 * density) stars.push({ x, y, b: b * clearance(x, y, boxes) })
  }
  return stars
}

// 各季银河的亮度与色调，按北半球傍晚的实际星空：
// 夏季朝向银心，最亮最宽；秋季银河过天顶（仙后座一带），中等；
// 冬季朝向银河外缘，暗淡，紧邻猎户座东侧；春季天顶是银极，银河只贴着地平线。
const BANDS = {
  spring: { gain: 5, tint: [.80, .86, 1] },
  summer: { gain: 18, tint: [.72, .85, 1] },
  autumn: { gain: 11, tint: [.76, .86, 1] },
  winter: { gain: 8, tint: [.70, .84, 1] },
}

export function createSeasonalSky(W, H, boxes = [], mobile = false) {
  const short = Math.min(W, H)
  const orion = orionBounds(W, H, boxes, mobile)
  // 夏季银河中心由左下向右上延伸，宽度约为短边的 22%。
  const dust = bandField(W, H, boxes, mobile, { a: 1, b: .72, c: .84, half: .11 })
  const stars = bandStars(dust, W, H, boxes, 9173)
  // 冬季银河从猎户座左（东）侧擦过；没有星座位置时取默认走向。
  const winterC = orion ? (orion.x - short * .075) / W + .3 * (orion.y + orion.height / 2) / H : .88
  const fields = {
    spring: { a: .12, b: 1, c: .95, half: .07 },
    autumn: { a: 1, b: -.4, c: .45, half: .085 },
    winter: { a: 1, b: .3, c: winterC, half: .075 },
  }
  const bands = {}
  let seed = 4421
  for (const [season, field] of Object.entries(fields)) {
    const d = bandField(W, H, boxes, mobile, field)
    bands[season] = { dust: d, stars: bandStars(d, W, H, boxes, seed += 977, BANDS[season].gain / 18) }
  }

  // 星座之外的亮星与深空天体；位置随布局计算，靠近正文时淡出。
  const unit = Math.max(.6, Math.min(1.2, short / 200))
  const extras = { spring: [], autumn: [], winter: [] }
  const add = (season, x, y, color, alpha, major) => {
    x = Math.round(x); y = Math.round(y)
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return
    const visible = clearance(x, y, boxes)
    if (visible > 0) extras[season].push({ x, y, color, alpha: alpha * visible, major })
  }
  // 仙后座的 W 落在秋季银河里。
  const cx = W * (.45 + .4 * .09), cy = Math.max(6, H * .09)
  const W_SHAPE = [[-6, -2, COOL, .62], [-3, 2, WARM, .70], [0, 0, COOL, .72], [3, 3, COOL, .58], [6, -1, COOL, .50]]
  for (const [dx, dy, color, alpha] of W_SHAPE) add('autumn', cx + dx * unit, cy + dy * unit, color, alpha, false)
  if (orion) {
    const { x, y, width, height } = orion
    // 仙女座星系：仙后座与飞马大四边形之间的一小团光斑。
    const mx = cx + (x + width * .5 - cx) * .58, my = cy + (y + height * .4 - cy) * .58
    for (const [dx, dy, alpha] of [[-1, 1, .16], [0, 0, .36], [1, -1, .16]]) add('autumn', mx + dx, my + dy, [196, 204, 232], alpha, false)
    // 春季大曲线：顺着斗柄的弧线到大角星，再延伸到角宿一。
    add('spring', x - width * .10, y + height * 1.72, [255, 190, 130], .86, true)
    add('spring', x + width * .02, y + height * 2.55, [190, 215, 255], .76, true)
    // 天狼星：猎户座左下方，全天最亮的恒星，位于冬季银河边缘。
    add('winter', x - width * .5, y + height * 1.25, [205, 225, 255], .92, true)
  }
  return { dust, stars, orion, bands, extras }
}

// [横向比例, 纵向比例, 颜色, 亮度, 是否带十字光芒]
const CONSTELLATIONS = {
  // 斗柄自左下升起，斗口朝右上：摇光、开阳、玉衡、天权、天玑、天璇、天枢。
  spring: [
    [.06, .95, BLUE, .74, true], [.14, .74, COOL, .70, false], [.26, .58, COOL, .78, true],
    [.40, .42, COOL, .52, false], [.76, .46, COOL, .64, false], [.88, .16, COOL, .66, false],
    [.52, .08, WARM, .80, true],
  ],
  // 大四边形：壁宿二、室宿二（偏红）、室宿一、壁宿一；左下延出马颈至危宿三。
  autumn: [
    [.84, .10, BLUE, .80, true], [.22, .06, [255, 196, 164], .76, true], [.18, .52, COOL, .68, false],
    [.88, .56, COOL, .62, false], [.11, .74, COOL, .50, false], [.04, .95, WARM, .72, true],
  ],
  // 参宿四、参宿五、腰带三星、参宿六、参宿七。
  winter: [
    [.17, .08, [255, 201, 160], .78, true], [.80, .02, [219, 230, 255], .62, false],
    [.36, .45, COOL, .68, false], [.51, .49, COOL, .74, false], [.66, .53, COOL, .68, false],
    [.08, .92, [219, 230, 255], .58, false], [.90, .85, [191, 218, 255], .84, true],
  ],
}

function pixel(d, W, H, x, y, color, alpha) {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const i = (y * W + x) * 4
  for (let c = 0; c < 3; c++) d[i + c] += (color[c] - d[i + c]) * alpha
}

export function drawSeasonalSky(d, W, H, scene, season, strength) {
  if (strength <= 0) return
  const band = BANDS[season]
  if (band) {
    const dust = season === 'summer' ? scene.dust : scene.bands[season].dust
    const stars = season === 'summer' ? scene.stars : scene.bands[season].stars
    const [tr, tg, tb] = band.tint
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const amount = dust[y * W + x] * strength * band.gain
      const threshold = (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16
      const level = Math.floor(amount / 3 + threshold) * 3
      const i = (y * W + x) * 4
      d[i] += level * tr; d[i + 1] += level * tg; d[i + 2] += level * tb
    }
    for (const s of stars) pixel(d, W, H, s.x, s.y, [209, 223, 242], s.b * strength)
  }
  for (const star of scene.extras?.[season] ?? []) {
    pixel(d, W, H, star.x, star.y, star.color, star.alpha * strength)
    if (star.major) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      pixel(d, W, H, star.x + dx, star.y + dy, star.color, star.alpha * strength * .23)
    }
  }
  // 春季北斗七星、秋季飞马座大四边形、冬季猎户座共用同一块留白；氛围构图，不是真实星图。
  const points = CONSTELLATIONS[season]
  if (points && scene.orion) {
    const { x, y, width, height } = scene.orion
    const visibility = scene.orion.background ? .55 : 1
    for (const [u, v, color, alpha, major] of points) {
      const sx = Math.round(x + u * width), sy = Math.round(y + v * height)
      pixel(d, W, H, sx, sy, color, alpha * strength * visibility)
      if (major) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        pixel(d, W, H, sx + dx, sy + dy, color, alpha * strength * visibility * .23)
      }
    }
  }
}

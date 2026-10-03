// 静态星空装饰；坐标单位与天空一致，均为 4px 网格。
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const random = (seed) => () => ((seed = seed * 16807 % 2147483647) / 2147483647)
const clamp = (x) => Math.max(0, Math.min(1, x))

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

export function createSeasonalSky(W, H, boxes = [], mobile = false) {
  const dust = new Float32Array(W * H)
  const short = Math.min(W, H)
  // 银河中心由左下向右上延伸，宽度约为短边的 22%。
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H
    const distance = Math.abs(u + .72 * v - .84) / Math.hypot(1 / W, .72 / H)
    const edge = clamp(1 - distance / (short * .11))
    const cloud = .58 + .20 * Math.sin(u * 23 + v * 17) + .12 * Math.sin(u * 53 - v * 29)
    // 手机正文占据大部分屏幕：云带减弱但保持连续，亮星仍完全避让。
    const visibility = clearance(x, y, boxes)
    dust[y * W + x] = edge ** 2 * cloud * (mobile ? .32 + .68 * visibility : visibility)
  }
  const rnd = random(9173)
  const stars = []
  // 固定数量的归一化候选点：缩放只改变坐标，不重新抽取形状。
  for (let i = 0; i < 900; i++) {
    const x = Math.min(W - 1, Math.floor(rnd() * W))
    const y = Math.min(H - 1, Math.floor(rnd() * H))
    const b = .12 + rnd() * .30
    if (dust[y * W + x] > .08 && i < W * H / 150) stars.push({ x, y, b: b * clearance(x, y, boxes) })
  }
  return { dust, stars, orion: orionBounds(W, H, boxes, mobile) }
}

function pixel(d, W, H, x, y, color, alpha) {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const i = (y * W + x) * 4
  for (let c = 0; c < 3; c++) d[i + c] += (color[c] - d[i + c]) * alpha
}

export function drawSeasonalSky(d, W, H, scene, season, strength) {
  if (strength <= 0) return
  if (season === 'summer') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const amount = scene.dust[y * W + x] * strength * 18
      const threshold = (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16
      const level = Math.floor(amount / 3 + threshold) * 3
      const i = (y * W + x) * 4
      d[i] += level * .72; d[i + 1] += level * .85; d[i + 2] += level
    }
    for (const s of scene.stars) pixel(d, W, H, s.x, s.y, [209, 223, 242], s.b * strength)
  }
  if (season === 'winter' && scene.orion) {
    const { x, y, width, height } = scene.orion
    const visibility = scene.orion.background ? .55 : 1
    // 参宿四、参宿五、腰带三星、参宿六、参宿七；氛围构图，不是真实星图。
    const points = [
      [.17, .08, [255, 201, 160], .78, true],
      [.80, .02, [219, 230, 255], .62, false],
      [.36, .45, [222, 231, 248], .68, false],
      [.51, .49, [222, 231, 248], .74, false],
      [.66, .53, [222, 231, 248], .68, false],
      [.08, .92, [219, 230, 255], .58, false],
      [.90, .85, [191, 218, 255], .84, true],
    ]
    for (const [u, v, color, alpha, major] of points) {
      const sx = Math.round(x + u * width), sy = Math.round(y + v * height)
      pixel(d, W, H, sx, sy, color, alpha * strength * visibility)
      if (major) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        pixel(d, W, H, sx + dx, sy + dy, color, alpha * strength * visibility * .23)
      }
    }
  }
}

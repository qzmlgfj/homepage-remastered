// 主枝从画面上方垂入，末端向右舒展。4px 方块表现木纹与花叶。
const PALETTES = {
  spring: ['#51434a', '#786266', '#c78eaa', '#efd0da', '#dfacbd'],
  summer: ['#474b43', '#6d7160', '#55735b', '#95ab79', '#728e66'],
  autumn: ['#59473b', '#816853', '#a96844', '#d6a260', '#be824c'],
  winter: ['#4c4e54', '#737b83', '#a8bac7', '#e0e7e6', '#c4d3d9'],
}
const FLOWER = ['.23...', '2334..', '.4233.', '..332.', '..2...']
const LEAVES = ['..22...', '.22332.', '2233322', '.22422.', '..22...', '...2...']
const AUTUMN = ['..3..', '.334.', '22343', '.242.', '..2..']
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))

export function createBranch(W, H, boxes, season) {
  const mobile = W * 4 <= 768
  const pixels = new Map()
  const put = (x, y, tone) => pixels.set(`${x},${y}`, { x, y, tone })
  function stroke(points, widths) {
    for (let j = 1; j < points.length; j++) {
      let [x, y] = points[j - 1]
      const [tx, ty] = points[j], dx = Math.abs(tx - x), dy = -Math.abs(ty - y)
      const sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1
      const steep = -dy > dx
      let error = dx + dy
      for (;;) {
        for (let k = 0; k < widths[j - 1]; k++) {
          put(x + (steep ? k : 0), y + (steep ? 0 : k), 0)
        }
        if (x === tx && y === ty) break
        const e = 2 * error
        if (e >= dy) { error += dy; x += sx }
        if (e <= dx) { error += dx; y += sy }
      }
    }
  }
  // 沿用初版疏简的分杈，主枝从上方斜入，只保留轻微转折。
  stroke([[5, -5], [13, 8], [24, 20], [31, 33], [43, 40], [53, 45], [65, 49]], [5, 4, 3, 2, 2, 1])
  stroke([[43, 40], [50, 34], [60, 32]], [1, 1])
  stroke([[53, 45], [54, 54], [65, 60]], [1, 1])
  for (const [x, y] of [[10, 3], [11, 4], [19, 14], [20, 15], [29, 28], [30, 29], [37, 38], [38, 38]]) put(x, y, 1)
  if (season === 'winter') {
    // 只在朝上的轮廓积雪，留出断口，不把整根枝条描成白线。
    const wood = new Set(pixels.keys())
    for (const p of [...pixels.values()]) {
      if (!wood.has(`${p.x},${p.y - 1}`) && p.x % 17 < 11) put(p.x, p.y - 1, p.x % 5 ? 3 : 4)
    }
  } else {
    const pattern = season === 'spring' ? FLOWER : season === 'autumn' ? AUTUMN : LEAVES
    // 沿细枝错落成簇，梢头稍密，主干留白；秋季保留疏叶感。
    const anchors = season === 'autumn'
      ? [[53, 33], [59, 31], [60, 47], [57, 56], [64, 59]]
      : [[50, 34], [56, 31], [60, 33], [56, 45], [61, 47], [65, 49], [54, 54], [59, 58], [64, 60]]
    for (const [cx, cy] of anchors) {
      for (let y = 0; y < pattern.length; y++) for (let x = 0; x < pattern[y].length; x++) {
        if (pattern[y][x] !== '.') put(cx + x - 2, cy + y - 2, +pattern[y][x])
      }
    }
    // 春季只在转折处留一个花苞。
    if (season === 'spring') { put(40, 38, 2); put(41, 37, 4) }
  }
  const source = [...pixels.values()]
  // 连续缩放，不在 768px 切换造型，也不因正文避让而删除整根枝条。
  const width = Math.min(84, Math.max(36, 48 + (W * 4 - 390) / 20))
  const scale = Math.min(width / 84, (W - 1) / 72, (H - 1) / 68)
  const result = new Map()
  for (const p of source) {
    const x = Math.round(p.x * scale), y = Math.round(p.y * scale)
    if (x >= 0 && x < W && y >= 0 && y < H) result.set(`${x},${y}`, { x, y, tone: p.tone })
  }
  const points = [...result.values()]
  const background = mobile || points.some(p => boxes.some(b => p.x >= b.left - 4 && p.x <= b.right + 4 && p.y >= b.top - 4 && p.y <= b.bottom + 4))
  return points.map(p => ({ ...p, background }))
}

export function drawBranch(data, W, pixels, season, sky) {
  const t = Math.max(0, Math.min(1, (sky.alt + 6) / 22))
  const daylight = t * t * (3 - 2 * t)
  const colors = (PALETTES[season] ?? PALETTES.spring).map((color, i) =>
    mix(sky.top.map(v => v * (i > 1 ? .9 : .55)), mix(hex(color), sky.horizon, .12), daylight))
  for (const p of pixels) {
    const offset = (p.y * W + p.x) * 4
    // 手机或与正文相交时作为淡背景，花叶略清晰，木色更轻。
    const opacity = p.background ? (p.tone >= 2 ? .48 : .22) : 1
    for (let c = 0; c < 3; c++) data[offset + c] += (colors[p.tone][c] - data[offset + c]) * opacity
  }
}

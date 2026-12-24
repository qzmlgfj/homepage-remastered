// 主枝从画面上方垂入，末端向右舒展。4px 方块表现木纹与花叶。
// 枝干（tone 0/1）四季共用；季节装饰（tone ≥ 2）只占枝干以外的像素。
// 装饰纹理参考方块游戏的叶子：重复的小贴图 + 镂空；轮廓仍是沿细枝的自然叶簇。
//
// 贴图色阶约定（各季调色板同一含义）：5 最深、2 暗、3 中、4 最亮、. 镂空透出天色。
const PALETTES = {
  // 枝干、枝干高光、花瓣暗粉、花瓣粉、花瓣近白、花心深粉
  spring: ['#51434a', '#786266', '#e394b1', '#f4bccd', '#fde8ee', '#c86a8e'],
  // 枝干、枝干高光、叶背、叶面、亮叶、深处叶影
  summer: ['#474b43', '#6d7160', '#3d6849', '#6f9b5c', '#a9c682', '#2c4f37'],
  // 枝干、枝干高光、枫红、橙、金黄、深红
  autumn: ['#59473b', '#816853', '#b9442f', '#df7b34', '#eab548', '#8a3628'],
  // 枝干、枝干高光、积雪阴影、积雪、积雪高光、积雪深影、蜡梅、蜡梅花心
  winter: ['#4c4e54', '#737b83', '#c3d2dd', '#e6eef2', '#fbfdfd', '#a9bccb', '#ecc458', '#a7702c'],
}
// 夜间装饰保留的本色比例：夜樱与积雪映着月光最亮，秋叶留一点余温，夏叶几乎隐入夜色。
const NIGHT_GLOW = { spring: .6, summer: .08, autumn: .46, winter: .28 }

const TILES = {
  spring: [['3443', '4325', '.243', '3534'], ['344', '4.5', '343']],
  summer: [['3425', '2.32', '5243', '32.2'], ['342', '2.5', '432']],
  autumn: [['4325', '3.53', '2342', '53.4'], ['432', '3.5', '243']],
  winter: [['4342', '3433', '2343', '4325'], ['432', '343', '253']],
}
// 每季叶簇的疏密：step 簇间距、base/spread 半径、tip 梢头簇加大、keep 保留比例、holes 额外镂空。
const CANOPY = {
  spring: { large: [4.2, 2.6, 1.3], small: [3.2, 2.1, 1.1], tip: .6, keep: .92, holes: 0, salt: 11 },
  summer: { large: [4.5, 3, 1.6], small: [3.6, 2, 1.1], tip: .6, keep: 1, holes: 0, salt: 0 },
  autumn: { large: [4.6, 2.4, 1.2], small: [3.8, 1.7, .9], tip: .3, keep: .72, holes: .12, salt: 23 },
}
// 折线与枝干细枝段重合（主枝只取末段），坐标同一套 84×68 手定坐标系。
const TWIGS = [
  [[42, 39.5], [53, 45], [65, 49]],
  [[45, 38], [50, 34], [60, 32]],
  [[53, 47], [54, 54], [65, 60]],
]
// 静止的飘落物：春季花瓣（单像素）、秋季落叶（小块贴图）。
const PETALS = [[69, 55, 3], [63, 65, 4], [48, 50, 3], [72, 62, 2]]
const FALLEN = [[70, 63], [58, 68], [66, 67]]
const WINTERSWEET = ['6.6', '.7.', '6.6']
const WINTERSWEET_SMALL = ['.6', '67']
const WINTER = {
  flowers: [[48, 35], [57, 32], [59, 46], [56, 55], [63, 58]],
  buds: [[53, 33], [64, 49], [60, 57]],
  caps: [[60, 32], [65, 49], [65, 60]],
}
// 立春到雨水期间在当前枝条额外冒出的小簇春花：[x, y, 大屏半径, 小屏半径]，避开星座。
const LICHUN_CLUSTERS = [[51, 33, 2.6, 1.9], [64, 48, 2.8, 2.0], [55, 52, 2.4, 1.8]]
// 沿三段 TWIGS 悬挂的小灯：[x, y, 灯色]。烛金、象牙白、琥珀与浆果红。
const BULBS = [
  [38, 38, 0], [50, 45, 3], [56, 45, 1], [65, 50, 0],
  [44, 37, 1], [50, 33, 0], [57, 34, 2],
  [52, 53, 2], [57, 58, 3], [64, 60, 0],
]
const BULB_DAY = ['#d8b46e', '#e9dfca', '#cf9655', '#b85d64'].map(hex)
const BULB_NIGHT = ['#ffd886', '#fff2d4', '#f5b665', '#e3777f'].map(hex)
const CARDINAL = [[0, 1], [1, 0], [-1, 0], [0, -1]]
const DIAGONAL = [[-1, 1], [1, 1], [-1, -1], [1, -1]]
const BULB_OFFSETS = [[0, 0], ...CARDINAL, ...DIAGONAL]
// 麻绳、奶白绒边与三档深浅的绯红毛线。长袜筒斜向右下，圆润的袜尖垂向左下。
const STOCKING_COLORS = {
  '|': hex('#b89e7c'), w: hex('#f3ead8'), c: hex('#d6cbb6'),
  l: hex('#d65862'), r: hex('#ba3f4a'), m: hex('#8e2c36'),
}
const STOCKING = [
  '.....|...',
  '.....|...',
  '....www..',
  '..wwwwc..',
  '..cwwc...',
  '...lrm...',
  '...lrm...',
  '....lrm..',
  '....lrm..',
  '....lrm..',
  '.....lrm.',
  '....lrrm.',
  '...lrrrm.',
  '..lrrrm..',
  '...rrm...',
]
const STOCKING_SMALL = [
  '....|..',
  '....|..',
  '...www.',
  '.wwwwc.',
  '..lrm..',
  '..lrm..',
  '...lrm.',
  '...lrm.',
  '..lrrm.',
  '.lrrrm.',
  '..rrm..',
]
const LIGHTER = { 5: 2, 2: 3, 3: 4, 4: 4 }, DARKER = { 4: 3, 3: 2, 2: 5, 5: 5 }

// 固定哈希，保证同样输入得到同样图形。
const hash = (a, b) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
function hex(c) { return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) }
const texel = (tile, x, y) => tile[((y % tile.length) + tile.length) % tile.length][((x % tile.length) + tile.length) % tile.length]

// 沿用初版疏简的分杈，主枝从上方斜入，只保留轻微转折。[控制点, 每段粗细]
const STROKES = [
  [[[5, -5], [13, 8], [24, 20], [31, 33], [43, 40], [53, 45], [65, 49]], [5, 4, 3, 2, 2, 1]],
  [[[43, 40], [50, 34], [60, 32]], [1, 1]],
  [[[53, 45], [54, 54], [65, 60]], [1, 1]],
]

// 枝干与季节无关：先缩放控制点，再按目标分辨率光栅化，小屏线条不会因逐点取整而发糊。
function woodAt(scale) {
  const pixels = new Map()
  const put = (x, y) => pixels.set(`${x},${y}`, { x, y, tone: 0 })
  for (const [points, widths] of STROKES) {
    for (let j = 1; j < points.length; j++) {
      let [x, y] = points[j - 1].map(v => Math.round(v * scale))
      const [tx, ty] = points[j].map(v => Math.round(v * scale))
      const width = Math.max(1, Math.round(widths[j - 1] * scale))
      const dx = Math.abs(tx - x), dy = -Math.abs(ty - y)
      const sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1
      const steep = -dy > dx
      let error = dx + dy
      for (;;) {
        for (let k = 0; k < width; k++) put(x + (steep ? k : 0), y + (steep ? 0 : k))
        if (x === tx && y === ty) break
        const e = 2 * error
        if (e >= dy) { error += dy; x += sx }
        if (e <= dx) { error += dx; y += sy }
      }
    }
  }
  // 树皮高光：粗枝朝左上的受光边断续提亮，细枝保持单色。
  const has = (x, y) => pixels.has(`${x},${y}`)
  for (const p of pixels.values()) {
    const edge = !has(p.x - 1, p.y) || !has(p.x, p.y - 1)
    const thick = has(p.x + 1, p.y) && has(p.x, p.y + 1) && has(p.x + 1, p.y + 1)
    if (edge && thick && (p.x + 2 * p.y) % 5 > 1) p.tone = 1
  }
  return [...pixels.values()]
}

// 一个带纹理的圆形小簇：边缘参差缺像素，左上受光、右下背光，后画的簇压在前面形成层次。
function cluster(put, tile, cx, cy, r, holes = 0, salt = 0) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy)
    if (dist > r || (dist > r - 1 && hash(x * 5 + 1, y * 3 + 7) < .5)) continue
    if (holes && hash(x * 9 + salt, y * 7 + salt) < holes) continue
    const c = texel(tile, x, y)
    if (c === '.') continue
    let tone = +c
    const light = (dx + dy) / r
    if (light < -.55) tone = LIGHTER[tone]
    else if (light > .45) tone = DARKER[tone]
    put(x, y, tone)
  }
}

// 沿细枝错落放置大小不一的叶簇，两侧交替偏移，簇间留出天色；梢头再收一簇。
function canopy(put, at, large, tile, { tip, keep, holes, salt, ...sizes }) {
  const [step, base, spread] = sizes[large ? 'large' : 'small']
  const clusters = []
  TWIGS.forEach((twig, n) => {
    let carry = step / 2, side = n % 2 ? 1 : -1
    for (let j = 1; j < twig.length; j++) {
      const [x0, y0] = at(twig[j - 1]), [x1, y1] = at(twig[j])
      const length = Math.hypot(x1 - x0, y1 - y0) || 1
      const nx = -(y1 - y0) / length, ny = (x1 - x0) / length
      let d = carry
      for (; d < length; d += step) {
        const r = base + hash(n * 97 + j + salt, Math.round(d * 10)) * spread
        const lift = side * r * .45
        if (keep >= 1 || hash(n * 31 + salt, j * 1000 + Math.round(d * 10)) < keep) {
          clusters.push([x0 + (x1 - x0) * d / length + nx * lift, y0 + (y1 - y0) * d / length + ny * lift, r])
        }
        side = -side
      }
      carry = d - length
    }
    const [tx, ty] = at(twig.at(-1))
    if (tip) clusters.push([tx + 1, ty, base + tip])
  })
  for (const [cx, cy, r] of clusters) cluster(put, tile, cx, cy, r, holes, salt)
}

function decorate(season, scale, wood, put, has, lichun = false) {
  const large = scale >= .8
  const at = ([x, y]) => [Math.round(x * scale), Math.round(y * scale)]
  const tile = TILES[season][large ? 0 : 1]
  const stamp = (pattern, [cx, cy]) => {
    const ox = cx - (pattern[0].length >> 1), oy = cy - (pattern.length >> 1)
    for (let y = 0; y < pattern.length; y++) for (let x = 0; x < pattern[y].length; x++) {
      if (pattern[y][x] !== '.') put(ox + x, oy + y, +pattern[y][x])
    }
  }

  if (season === 'winter') {
    if (!lichun) {
      // 立春期间不画冬季积雪（含枝干雪层与枝梢雪团），避免遮挡粉花。
      // 积雪层：沿枝干上沿铺雪纹贴图，粗枝段两层、细枝一层，顶面受光、贴枝一侧带冷影，留出断口。
      for (const p of wood) {
        if (has(p.x, p.y - 1) || Math.floor(p.x / scale) % 19 >= 15) continue
        const depth = large ? (p.y / scale < 45 ? 3 : 2) : (p.y / scale < 33 ? 2 : 1)
        for (let k = 1; k <= depth; k++) {
          let tone = +texel(tile, p.x, p.y - k)
          if (k === depth) tone = LIGHTER[tone]
          else tone = DARKER[tone]
          put(p.x, p.y - k, tone)
        }
      }
      // 枝梢与分杈处压着小雪团，同样使用雪纹。
      for (const [x, y] of WINTER.caps.map(at)) cluster(put, tile, x, y - (large ? 2 : 1), large ? 2.4 : 1.6)
    }
    for (const point of WINTER.flowers) stamp(large ? WINTERSWEET : WINTERSWEET_SMALL, at(point))
    for (const point of WINTER.buds) { const [x, y] = at(point); put(x, y, 6) }
    return
  }

  canopy(put, at, large, tile, CANOPY[season])
  if (season === 'spring') {
    for (const [x, y, tone] of PETALS) { const [px, py] = at([x, y]); put(px, py, tone) }
  } else if (season === 'autumn') {
    // 落叶是 2×2 的纹理小块，单独飘在枝下。
    for (const [x, y] of FALLEN.map(at)) {
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const c = texel(tile, x + dx, y + dy)
        put(x + dx, y + dy, c === '.' ? 5 : +c)
      }
    }
  }
}

export function createBranch(W, H, season, { lichun = false, christmas = false } = {}) {
  // 连续缩放，不在 768px 切换造型。
  const width = Math.min(84, Math.max(36, 48 + (W * 4 - 390) / 20))
  const scale = Math.min(width / 84, (W - 1) / 72, (H - 1) / 68)
  const inside = (x, y) => x >= 0 && x < W && y >= 0 && y < H
  const wood = woodAt(scale).filter(p => inside(p.x, p.y))
  const woodKeys = new Set(wood.map(p => `${p.x},${p.y}`))
  const has = (x, y) => woodKeys.has(`${x},${y}`)
  // 装饰只占枝干以外的像素，枝干在四季中保持完全一致。
  const decor = new Map()
  const put = (x, y, tone) => {
    if (inside(x, y) && !has(x, y)) decor.set(`${x},${y}`, { x, y, tone })
  }
  decorate(season in PALETTES ? season : 'spring', scale, wood, put, has, lichun)
  if (lichun) addLichunBlossoms(scale, inside, has, decor)
  if (christmas) {
    for (const [cx, cy, color] of BULBS) {
      const tx = Math.round(cx * scale), ty = Math.round(cy * scale)
      // 按光栅化后的枝干就近找贴边空格，窄竖屏给秋季仙后座留空。
      for (const [dx, dy] of BULB_OFFSETS) {
        const x = tx + dx, y = ty + dy
        if (season === 'autumn' && x > W * .41) continue
        if (!inside(x, y) || has(x, y) || !CARDINAL.some(([a, b]) => has(x + a, y + b))) continue
        const key = `${x},${y}`
        // 灯泡在花叶之后画，光晕也落在花叶上。
        decor.delete(key)
        decor.set(key, { x, y, kind: 'christmas', color })
        break
      }
    }
    addStocking(scale, wood, inside, has, decor)
  }
  return [...wood, ...decor.values()]
}

function addStocking(scale, wood, inside, has, decor) {
  // 按实际光栅化的主枝下沿挂绳，避免缩放取整后悬空或嵌进树皮。
  const cx = Math.round(41 * scale)
  let bottom = -1
  for (const p of wood) if (p.x === cx) bottom = Math.max(bottom, p.y)
  if (bottom < 0) return
  const rows = scale >= .75 ? STOCKING : STOCKING_SMALL
  const left = cx - rows[0].indexOf('|')
  const pixels = []
  for (let dy = 0; dy < rows.length; dy++) for (let dx = 0; dx < rows[dy].length; dx++) {
    const color = rows[dy][dx]
    if (color === '.') continue
    const x = left + dx, y = bottom + 1 + dy
    // 极矮的画布若放不下完整挂件，就留空；允许压过普通花叶，但不遮挡枝干与彩灯。
    if (!inside(x, y) || has(x, y) || decor.get(`${x},${y}`)?.kind === 'christmas') return
    pixels.push({ x, y, kind: 'stocking', color })
  }
  for (const p of pixels) {
    const key = `${p.x},${p.y}`
    decor.delete(key)
    decor.set(key, p)
  }
}

function addLichunBlossoms(scale, inside, has, decor) {
  const large = scale >= .8
  const springTile = TILES.spring[large ? 0 : 1]
  const putSpring = (x, y, tone) => {
    if (inside(x, y) && !has(x, y)) decor.set(`${x},${y}`, { x, y, tone, kind: 'spring' })
  }
  for (const [x, y, lr, sr] of LICHUN_CLUSTERS) {
    cluster(putSpring, springTile, Math.round(x * scale), Math.round(y * scale), large ? lr : sr, 0, 17)
  }
}

function daylightAt(alt) {
  const t = Math.max(0, Math.min(1, (alt + 6) / 22))
  return t * t * (3 - 2 * t)
}

// 按当前天色给每个色阶调色；飘落粒子与枝条共用，保证颜色一致。
export function branchColors(season, sky) {
  const daylight = daylightAt(sky.alt)
  const glow = NIGHT_GLOW[season] ?? NIGHT_GLOW.spring
  return (PALETTES[season] ?? PALETTES.spring).map((color, i) => {
    const day = mix(hex(color), sky.horizon, .12)
    // 夜里枝干压成剪影；花叶与积雪保留一点本色，像被月光照到。
    const night = i < 2 ? sky.top.map(v => v * .55) : mix(sky.top.map(v => v * .9), hex(color), glow)
    return mix(night, day, daylight)
  })
}

function drawBulb(data, W, { x, y, color }, alt) {
  const H = data.length / 4 / W
  const night = Math.max(0, Math.min(1, (6 - alt) / 12))
  const rgb = mix(BULB_DAY[color], BULB_NIGHT[color], night)
  const blend = (px, py, opacity) => {
    if (px < 0 || py < 0 || px >= W || py >= H) return
    const i = (py * W + px) * 4
    for (let c = 0; c < 3; c++) data[i + c] += (rgb[c] - data[i + c]) * opacity
  }
  blend(x, y, .48 + .32 * night)
  if (night > 0) {
    for (const [dx, dy] of CARDINAL) blend(x + dx, y + dy, .20 * night)
    for (const [dx, dy] of DIAGONAL) blend(x + dx, y + dy, .07 * night)
  }
}

export function drawBranch(data, W, pixels, season, sky) {
  const colors = branchColors(season, sky)
  const daylight = daylightAt(sky.alt)
  let sColors = null
  for (const p of pixels) {
    if (p.kind === 'christmas') {
      drawBulb(data, W, p, sky.alt)
      continue
    }
    const offset = (p.y * W + p.x) * 4
    let col, opacity
    if (p.kind === 'stocking') {
      if (p.x < 0 || p.x >= W || offset < 0 || offset >= data.length) continue
      // 白天略染天色，夜里保留灯下的暖色，麻绳比毛线淡一些。
      col = mix(STOCKING_COLORS[p.color], sky.horizon, .08 * daylight)
      opacity = p.color === '|' ? .50 : .76 + .06 * daylight
    } else if (p.kind === 'spring') {
      sColors ??= season === 'spring' ? colors : branchColors('spring', sky)
      col = sColors[p.tone]
      opacity = .48
    } else {
      // 所有宽度固定淡化，不因正文碰撞切换；仍保留昼夜调色。
      col = colors[p.tone]
      opacity = p.tone >= 2 ? .48 : .22
    }
    for (let c = 0; c < 3; c++) data[offset + c] += (col[c] - data[offset + c]) * opacity
  }
}

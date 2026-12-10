// 夜间像素流星与流星雨：纯逻辑与固定种子推进，与季节粒子共用 fx 层。
// 坐标单位与天空画布一致（1 单位 = 4 CSS 像素），只在画面上半部出现。
export const METEOR_HEAD = 'rgb(244,249,255)'
export const METEOR_TAIL = 'rgb(206,226,255)'

// 主要流星雨极大值（UTC 月/日）与辐射点（归一化画布坐标，位于画外上方）。
export const SHOWERS = [
  { id: 'quadrantids', month: 1, day: 4, radiant: [.15, -.08] },
  { id: 'perseids', month: 8, day: 13, radiant: [.85, -.08] },
  { id: 'geminids', month: 12, day: 14.5, radiant: [.82, -.08] },
]

// 平时桌面约 7 颗/分（窄屏按宽度降频后更少）；流星雨峰值每秒 2.5 颗，到点要成片划过。
const BASE_RATE = 1 / 13
const PEAK_RATE = 2.5
const HALF_DAYS = 3
const MAX_METEORS = 20

const smooth = (t) => t * t * (3 - 2 * t)

function dayOfYear(date) {
  const y = date.getUTCFullYear()
  const start = Date.UTC(y, 0, 1)
  const yearDays = (Date.UTC(y + 1, 0, 1) - start) / 86_400_000
  return { y, doy: (+date - start) / 86_400_000, yearDays }
}

// 计算当前日期的流星基础频率（颗/秒）及主流星雨信息，峰值前后约 ±3 天平滑过渡。
export function meteorActivity(date) {
  const { y, doy, yearDays } = dayOfYear(date)
  let best = null
  let bestWeight = 0
  for (const s of SHOWERS) {
    const peakDoy = (Date.UTC(y, s.month - 1, 1) - Date.UTC(y, 0, 1)) / 86_400_000 + (s.day - 1)
    let diff = Math.abs(doy - peakDoy)
    diff = Math.min(diff, yearDays - diff)
    const w = smooth(Math.max(0, 1 - diff / HALF_DAYS))
    if (w > bestWeight) { bestWeight = w; best = s }
  }
  const rate = BASE_RATE + (PEAK_RATE - BASE_RATE) * bestWeight
  return {
    rate,
    shower: bestWeight > 0 ? { id: best.id, weight: bestWeight, prob: (rate - BASE_RATE) / rate, radiant: best.radiant } : null,
  }
}

export const meteorRate = (date) => meteorActivity(date).rate

export function createMeteors(seed = 1) {
  let s = seed >>> 0 || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296)
  // 泊松过程等待间隔（均值 1），让偶发流星分布更自然。
  const nextWait = () => -Math.log(Math.max(1e-7, rnd()))
  return { list: [], rnd, nextWait, carry: 0, next: nextWait() }
}

function spawnMeteor(sys, W, H, shower) {
  const { rnd } = sys
  const maxY = Math.max(0, Math.floor(H * .48))
  if (W < 4 || maxY < 2) return null
  // 路程按屏宽定：横跨过半屏宽，角度压得很平，否则走不远就掉出上部天区。
  const want = Math.max(24, W * (.62 + rnd() * .33))
  let ux, uy

  if (shower && rnd() < shower.prob) {
    const rx = shower.radiant[0]
    const ry = shower.radiant[1]
    // 在归一化天区坐标里求背离辐射点的方向，避免竖屏窄画布把轨迹拉得近乎垂直。
    const tx = rx > .5 ? .06 + rnd() * .26 : .68 + rnd() * .26
    const ty = .04 + rnd() * .16
    const angle = Math.atan2(ty - ry, tx - rx) + (rnd() - .5) * .12
    ux = Math.cos(angle); uy = Math.sin(angle)
    // 限制落角约 9°–22°，兼顾辐射方向感与横跨半屏以上的长划痕。
    const clampedUy = Math.max(.16, Math.min(.38, uy))
    if (clampedUy !== uy) {
      ux = (ux < 0 ? -1 : 1) * Math.sqrt(1 - clampedUy * clampedUy)
      uy = clampedUy
    }
  } else {
    // 同一夜里所有流星朝同一侧飞：有流星雨就跟辐射点同向，否则固定朝左，免得两颗面对面撞上。
    const pitch = .10 + rnd() * .30
    ux = Math.cos(pitch) * (shower && shower.radiant[0] < .5 ? 1 : -1)
    uy = Math.sin(pitch)
  }

  // 整条划痕必须落在画内：横向与纵向各自的上限取小，位置再从剩余空间里取。
  const dist = Math.min(want, (W - 1) / Math.max(1e-4, Math.abs(ux)), maxY / Math.max(1e-4, uy)) * .999
  if (dist < 12) return null
  const minX = Math.max(0, -ux * dist)
  const maxX = Math.min(W - 1, W - 1 - ux * dist)
  const x = minX + rnd() * Math.max(0, maxX - minX)
  const y = rnd() * Math.max(0, maxY - uy * dist)

  // 基准速度 78–104 单位/秒（桌面约 310–415 CSS px/秒），按屏宽温和缩放，窄屏不至于一闪而过。
  const speedScale = Math.max(.52, Math.min(1.6, (W / 360) ** .65))
  const speed = (78 + rnd() * 26) * speedScale
  return {
    x, y, ux, uy, vx: ux * speed, vy: uy * speed, speed,
    age: 0, life: Math.min(6, dist / speed), dist,
    tail: Math.round((17 + rnd() * 10) * Math.max(.55, Math.min(1.25, W / 360))),
    bright: .78 + rnd() * .22,
  }
}

// 推进 dt 秒；白天或 stars <= 0 时立即清空，不依赖季节切换。
export function tickMeteors(sys, { W, H, rate = 0, shower = null, stars = 1 }, dt = .05) {
  if (stars <= 0) { sys.list = []; return }
  if (rate > 0) {
    // 窄屏天空小，按宽度降频，避免手机上挤成一片。
    sys.carry += rate * Math.max(.45, Math.min(1, W / 300)) * dt
    while (sys.carry >= sys.next) {
      sys.carry -= sys.next
      sys.next = sys.nextWait()
      if (sys.list.length < MAX_METEORS) {
        const m = spawnMeteor(sys, W, H, shower)
        if (m) sys.list.push(m)
      }
    }
  }
  for (const m of sys.list) m.age += dt
  sys.list = sys.list.filter(m => m.age < m.life)
}

// 返回本帧要画的方块：[x, y, alpha, head]，坐标保证落在画布上半部范围内。
export function meteorPixels(sys, strength = 1) {
  if (strength <= 0) return []
  const out = []
  for (const m of sys.list) {
    const progress = m.age / m.life
    const env = Math.min(1, progress / .10) * Math.min(1, (1 - progress) / .24)
    const headAlpha = Math.min(1, m.bright * env * strength)
    if (headAlpha <= .02) continue
    const hx = m.x + m.vx * m.age
    const hy = m.y + m.vy * m.age
    const traveled = m.speed * m.age
    out.push([hx, hy, headAlpha, true])
    for (let k = 1; k <= m.tail; k++) {
      const back = k * .9
      if (back > traveled) break
      const a = m.bright * env * strength * (1 - k / (m.tail + 1)) ** 1.65 * .76
      if (a <= .02) break
      out.push([hx - m.ux * back, hy - m.uy * back, a, false])
    }
  }
  return out
}

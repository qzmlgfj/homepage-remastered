// 春节夜间像素烟花：固定种子 + dt 推进，与季节粒子、流星共用 fx 层但互不占用上限。
// 坐标单位与天空画布一致（1 单位 = 4 CSS 像素），只在画面上部约 55% 区域绽放。
export const FIREWORK_COLORS = [
  'rgb(245,86,78)',
  'rgb(255,152,66)',
  'rgb(255,212,92)',
  'rgb(255,128,158)',
  'rgb(255,244,218)',
]

// 主色/点缀色配对：以红、金、橙为主，保留少量粉/暖白。
const PALETTES = [
  [0, 2], [0, 2], [0, 2],
  [2, 4], [2, 4], [2, 4],
  [1, 2], [1, 2],
  [0, 1], [0, 1],
  [3, 4], [0, 3],
]

export function maxFireworkSparks(W) {
  return Math.max(100, Math.min(600, Math.round(100 + Math.max(0, W - 80) * 500 / 280)))
}

const burstWidthScale = (W) => Math.max(.65, Math.min(1.1, W / 360))
const minBurstSparks = (W) => Math.max(28, Math.round(40 * burstWidthScale(W)))

export function createFireworks(seed = 1) {
  let s = seed >>> 0 || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296)
  const nextWait = () => .35 + rnd() * .30
  return { list: [], rnd, nextWait, carry: 0, next: .10 + rnd() * .18, W: 360, H: 225 }
}

function spawnBurst(sys, W, H, budget) {
  if (W < 8 || H < 8 || budget < 6) return []
  const { rnd } = sys
  const mx = Math.min(W * .16, Math.max(6, W * .08))
  const cx = mx + rnd() * Math.max(1, W - mx * 2)
  const minY = Math.max(4, H * .08)
  const maxY = Math.max(minY + 1, H * .46)
  const cy = minY + rnd() * (maxY - minY)

  const [main, accent] = PALETTES[Math.floor(rnd() * PALETTES.length)]
  const desired = Math.max(28, Math.round((40 + rnd() * 20) * burstWidthScale(W)))
  const count = Math.min(desired, budget)
  const baseSpeed = (30 + rnd() * 16) * Math.max(.55, Math.min(1.1, Math.min(W, H) / 225))

  const sparks = []
  const outerN = Math.max(1, Math.round(count * .7))
  const innerN = count - outerN
  const makeSpark = (angle, speed, color) => ({
    x: cx, y: cy,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: 0,
    life: 1.45 + rnd() * .35,
    color,
    bright: .72 + rnd() * .13,
    phase: rnd() * 6.3,
  })

  for (let i = 0; i < outerN; i++) {
    const angle = (i / outerN) * Math.PI * 2 + (rnd() - .5) * .22
    sparks.push(makeSpark(angle, baseSpeed * (.82 + rnd() * .30), rnd() < .75 ? main : accent))
  }
  for (let i = 0; i < innerN; i++) {
    const angle = ((i + .5) / Math.max(1, innerN)) * Math.PI * 2 + (rnd() - .5) * .32
    sparks.push(makeSpark(angle, baseSpeed * (.42 + rnd() * .25), accent))
  }
  return sparks
}

// 推进 dt 秒；非春节或天未黑（stars <= 0）时立即清空。
export function tickFireworks(sys, { W, H, active = false, stars = 0 }, dt = .05) {
  sys.W = W
  sys.H = H
  if (!active || stars <= 0) {
    sys.list = []
    sys.carry = 0
    return
  }

  // 每颗火花最多输出主点 + 1 格短尾迹，按一半预留上限保证同屏像素严格不超 maxFireworkSparks。
  const sparkCap = Math.floor(maxFireworkSparks(W) / 2)
  const minBurst = Math.max(6, Math.min(minBurstSparks(W), sparkCap))
  const rate = 1.15 * Math.max(.50, Math.min(1.15, W / 360))
  sys.carry += rate * dt
  while (sys.carry >= sys.next) {
    const room = sparkCap - sys.list.length
    if (room < minBurst) { sys.carry = sys.next; break }
    sys.carry -= sys.next
    sys.next = sys.nextWait()
    sys.list.push(...spawnBurst(sys, W, H, room))
  }

  const drag = Math.exp(-1.45 * dt)
  for (const p of sys.list) {
    p.age += dt
    p.vx *= drag
    p.vy = p.vy * drag + 6.5 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
  }
  sys.list = sys.list.filter(p => p.age < p.life && p.x >= 0 && p.x < W && p.y >= 0 && p.y < H)
  if (sys.list.length > sparkCap) sys.list.length = sparkCap
}

// 返回本帧要画的方块：[x, y, colorIndex, alpha]。
export function fireworkPixels(sys, strength = 1) {
  if (strength <= 0) return []
  const W = sys.W ?? Infinity
  const H = sys.H ?? Infinity
  const out = []
  for (const p of sys.list) {
    const progress = p.age / p.life
    const fadeIn = Math.min(1, p.age / .08)
    const fadeOut = Math.max(0, 1 - Math.max(0, (progress - .28) / .72)) ** 1.25
    const twinkle = progress > .55 ? (.72 + .28 * Math.sin(p.age * 24 + p.phase)) : 1
    const alpha = Math.min(.85, p.bright * fadeIn * fadeOut * twinkle * strength)
    if (alpha <= .02) continue
    out.push([p.x, p.y, p.color, alpha])
    if (Math.hypot(p.vx, p.vy) > 3.5) {
      const tx = p.x - p.vx * .045
      const ty = p.y - p.vy * .045
      const ta = alpha * .46
      if (tx >= 0 && tx < W && ty >= 0 && ty < H && ta > .02) {
        out.push([tx, ty, p.color, ta])
      }
    }
  }
  return out
}

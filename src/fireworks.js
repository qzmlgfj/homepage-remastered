// 春节夜间像素烟花：固定种子 + dt 推进，经历升空、中心白闪与连续实心径向爆发。
// 坐标单位与天空画布一致（1 单位 = 4 CSS 像素），只在画面上部绽放。
export const FIREWORK_COLORS = [
  'rgb(245,86,78)',
  'rgb(255,152,66)',
  'rgb(255,212,92)',
  'rgb(255,128,158)',
  'rgb(255,244,218)',
  'rgb(255,114,106)',
  'rgb(255,184,76)',
  'rgb(255,232,158)',
]

// 相邻 3 色配对：外围在鲜明节庆色系内随机混合，与暖白/金核心形成层次。
const PALETTES = [
  [0, 5, 1], [0, 5, 1], [0, 5, 1],
  [0, 1, 2], [0, 1, 2],
  [1, 6, 2], [1, 6, 2],
  [3, 5, 0], [3, 5, 7],
  [2, 6, 7], [0, 3, 2], [6, 2, 1],
]

const FLASH_LIFE = .14

export function maxFireworkSparks(W) {
  return Math.max(300, Math.min(1050, Math.round(300 + Math.max(0, W - 80) * 750 / 280)))
}

const burstRange = (W) => {
  const t = Math.max(0, Math.min(1, (W - 90) / 270))
  return [Math.round(40 + t * 30), Math.round(60 + t * 50)]
}

export function createFireworks(seed = 1) {
  let s = seed >>> 0 || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296)
  const nextWait = () => .48 + rnd() * .24
  return { list: [], rnd, nextWait, carry: 0, next: .06 + rnd() * .03, W: 360, H: 225 }
}

function spawnShell(sys, W, H) {
  if (W < 8 || H < 8) return null
  const { rnd } = sys
  const mx = Math.min(W * .16, Math.max(6, W * .08))
  const tx = mx + rnd() * Math.max(1, W - mx * 2)
  const minY = Math.max(2, H * .10)
  const maxY = Math.max(minY + 1, H * .44)
  const ty = minY + rnd() * (maxY - minY)

  const sx = Math.max(1, Math.min(W - 2, tx + (rnd() - .5) * Math.min(6, W * .03)))
  const sy = Math.min(H - 2, Math.max(ty + H * .34, H * (.88 + rnd() * .06)))
  // 升空约 1.3–1.55 秒：远看的烟花要慢，太快就像贴脸炸。
  const life = 1.30 + rnd() * .25
  return { kind: 'shell', sx, sy, tx, ty, x: sx, y: sy, age: 0, life }
}

function spawnBurst(sys, W, H, cx, cy) {
  const { rnd } = sys
  const [minCount, maxCount] = burstRange(W)
  const count = minCount + Math.floor(rnd() * (maxCount - minCount + 1))
  const baseSpeed = (38 + rnd() * 16) * Math.max(.55, Math.min(1.1, Math.min(W, H) / 225))
  const [c0, c1, c2] = PALETTES[Math.floor(rnd() * PALETTES.length)]

  const sparks = []
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rnd() - .5) * .22
    const u = rnd() ** .82
    const speed = baseSpeed * (.05 + u * 1.12)
    let color
    if (u < .22) {
      color = rnd() < .55 ? 4 : 7
    } else if (u < .38) {
      const r = rnd()
      color = r < .25 ? 4 : r < .65 ? 7 : 2
    } else {
      const r = rnd()
      color = r < .48 ? c0 : r < .80 ? c1 : c2
    }
    sparks.push({
      kind: 'spark',
      x: cx, y: cy, cx, cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 1.15 + rnd() * .40,
      color,
      bright: Math.min(.96, .78 + rnd() * .16 + (u < .38 ? .05 : 0)),
      phase: rnd() * 6.3,
    })
  }
  return sparks
}

function stepSpark(p, dt, drag) {
  p.age += dt
  p.vx *= drag
  p.vy = p.vy * drag + 7.2 * dt
  p.x += p.vx * dt
  p.y += p.vy * dt
}

// 推进 dt 秒；非春节或天未黑（stars <= 0）时立即清空（含升空段与闪光）。
export function tickFireworks(sys, { W, H, active = false, stars = 0 }, dt = .05) {
  sys.W = W
  sys.H = H
  if (!active || stars <= 0) {
    sys.list = []
    sys.carry = 0
    return
  }

  const maxShells = W < 150 ? 2 : 3
  const maxFlashes = maxShells
  const reservedPx = maxShells * 5 + maxFlashes * 9
  const sparkCap = Math.max(40, Math.floor((maxFireworkSparks(W) - reservedPx) / 3))
  const [minBurst] = burstRange(W)

  const shells = []
  const flashes = []
  const sparks = []
  for (const p of sys.list) {
    if (p.kind === 'shell') shells.push(p)
    else if (p.kind === 'flash') flashes.push(p)
    else sparks.push(p)
  }

  const rate = Math.max(.65, Math.min(1.05, .52 + W / 750))
  sys.carry += rate * dt
  while (sys.carry >= sys.next) {
    if (shells.length >= maxShells || sparks.length + shells.length * minBurst > sparkCap + minBurst) {
      sys.carry = sys.next
      break
    }
    sys.carry -= sys.next
    sys.next = sys.nextWait()
    const shell = spawnShell(sys, W, H)
    if (shell) shells.push(shell)
  }

  const drag = Math.exp(-1.42 * dt)
  const nextSparks = []
  for (const p of sparks) {
    stepSpark(p, dt, drag)
    if (p.age < p.life && p.x >= 0 && p.x < W && p.y >= 0 && p.y < H) nextSparks.push(p)
  }

  const nextFlashes = []
  for (const p of flashes) {
    p.age += dt
    if (p.age < p.life && p.x >= 0 && p.x < W && p.y >= 0 && p.y < H) nextFlashes.push(p)
  }

  const nextShells = []
  for (const p of shells) {
    p.age += dt
    if (p.age >= p.life) {
      const rem = Math.min(dt, p.age - p.life)
      if (rem < FLASH_LIFE && p.tx >= 0 && p.tx < W && p.ty >= 0 && p.ty < H) {
        nextFlashes.push({ kind: 'flash', x: p.tx, y: p.ty, age: rem, life: FLASH_LIFE })
      }
      const burst = spawnBurst(sys, W, H, p.tx, p.ty)
      const rDrag = rem > 0 ? Math.exp(-1.42 * rem) : 1
      for (const s of burst) {
        if (rem > 0) stepSpark(s, rem, rDrag)
        if (s.age < s.life && s.x >= 0 && s.x < W && s.y >= 0 && s.y < H) nextSparks.push(s)
      }
    } else {
      const t = p.age / p.life
      const ease = 1 - (1 - t) ** 1.65
      p.x = p.sx + (p.tx - p.sx) * t
      p.y = p.sy + (p.ty - p.sy) * ease
      nextShells.push(p)
    }
  }

  if (nextShells.length > maxShells) nextShells.length = maxShells
  if (nextFlashes.length > maxFlashes) nextFlashes.length = maxFlashes
  if (nextSparks.length > sparkCap) nextSparks.splice(0, nextSparks.length - sparkCap)
  sys.list = [...nextShells, ...nextFlashes, ...nextSparks]
}

// 返回本帧要画的方块：[x, y, colorIndex, alpha]。
export function fireworkPixels(sys, strength = 1) {
  if (strength <= 0) return []
  const W = sys.W ?? Infinity
  const H = sys.H ?? Infinity
  const limit = Number.isFinite(W) ? maxFireworkSparks(W) : Infinity
  const out = []

  const pushPx = (x, y, color, alpha) => {
    if (alpha > .02 && x >= 0 && x < W && y >= 0 && y < H && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(alpha)) {
      out.push([x, y, color, alpha])
    }
  }

  const shells = []
  const flashes = []
  for (const p of sys.list) {
    if (p.kind === 'shell') { shells.push(p); continue }
    if (p.kind === 'flash') { flashes.push(p); continue }
    const progress = p.age / p.life
    const fadeIn = .35 + .65 * Math.min(1, p.age / .08)
    const fadeOut = Math.max(0, 1 - Math.max(0, (progress - .25) / .75)) ** 1.45
    const twinkle = progress > .48 ? (.58 + .42 * Math.sin(p.age * 26 + p.phase)) : 1
    const alpha = Math.min(.92, p.bright * fadeIn * fadeOut * twinkle * strength)
    if (alpha <= .02) continue
    pushPx(p.x, p.y, p.color, alpha)

    const speed = Math.hypot(p.vx, p.vy)
    const t1 = Math.min(.054, p.age * .48)
    if (speed > 4 && speed * t1 >= .45) {
      pushPx(p.x - p.vx * t1, p.y - p.vy * t1, p.color, alpha * .54)
      const t2 = Math.min(.112, p.age * .90)
      if (speed > 9 && speed * (t2 - t1) >= .45) {
        pushPx(p.x - p.vx * t2, p.y - p.vy * t2, p.color, alpha * .28)
      }
    }
  }

  for (const p of shells) {
    const t = Math.min(1, p.age / p.life)
    const headAlpha = Math.min(.98, (.88 + .08 * Math.sin(p.age * 40)) * strength)
    pushPx(p.x, p.y, 4, headAlpha)

    const dx = p.tx - p.sx
    const dy = (p.ty - p.sy) * 1.65 * Math.max(.05, 1 - t) ** .65
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const traveled = Math.hypot(p.x - p.sx, p.y - p.sy)
    for (let k = 1; k <= 4; k++) {
      const back = k * 1.55
      if (back > traveled) break
      const c = k === 1 ? 4 : k === 2 ? 7 : 1
      pushPx(p.x - ux * back, p.y - uy * back, c, headAlpha * (1 - k / 5) ** 1.35 * .88)
    }
  }

  for (const p of flashes) {
    const t = Math.min(1, p.age / p.life)
    if (t < .52) {
      pushPx(p.x, p.y, 4, Math.min(.99, .99 * strength))
      const cardA = .92 * (1 - t * .35) * strength
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pushPx(p.x + dx, p.y + dy, 4, cardA)
      const diagA = .68 * (1 - t / .55) * strength
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) pushPx(p.x + dx, p.y + dy, 4, diagA)
    } else if (t < .82) {
      pushPx(p.x, p.y, 4, (1 - t * .55) * .96 * strength)
      const cardA = Math.max(0, 1 - (t - .48) / .36) * .72 * strength
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pushPx(p.x + dx, p.y + dy, 4, cardA)
    } else {
      pushPx(p.x, p.y, 4, ((1 - t) / .18) * .55 * strength)
    }
  }

  if (out.length > limit) out.length = limit
  return out
}

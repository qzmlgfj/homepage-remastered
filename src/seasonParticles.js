// 季节粒子：参考方块游戏的粒子——小方块、几种固定的小精灵形状；只做平移，按真实帧间隔连续推进。
// 坐标单位与天空画布一致（1 单位 = 4 CSS 像素），位置保留小数以便平滑移动。纯逻辑、固定种子，便于测试与复现。
export const TICK_MS = 50

// 每季：rate 每秒生成数（按 360 格宽归一）、max 同屏上限、kind 粒子种类。
const SEASONS = {
  spring: { kind: 'petal', rate: 1.1, max: 16 },
  summer: { kind: 'leaf', rate: .22, max: 4 },
  autumn: { kind: 'leaf', rate: .6, max: 9 },
  winter: { kind: 'snow', rate: .9, max: 48 },
}
const FIREFLIES = { rate: 2, max: 14 }

// 形状以 [dx, dy, 色阶偏移] 列出像素；色阶偏移 1 表示更亮一级，-1 表示更暗一级。
const PETAL_FRAMES = [[[0, 0, 0], [1, 0, 1]], [[0, 0, 1]], [[0, 0, 0], [0, 1, -1]], [[0, 0, 0]]]
const LEAF_FRAMES = [
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 1], [1, 1, -1]],
  [[1, 0, 0], [0, 1, -1], [1, 1, 0]],
  [[0, 0, 0], [0, 1, 1], [1, 1, -1]],
]
const SNOW_BIG = [[0, 0, 1], [1, 0, 0], [0, 1, 0], [1, 1, -1]]
const SNOW_SMALL = [[0, 0, 1]]
const LIGHTER = { 5: 2, 2: 3, 3: 4, 4: 4 }, DARKER = { 4: 3, 3: 2, 2: 5, 5: 5 }

export function createParticles(seed = 1) {
  let s = seed >>> 0 || 1
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296)
  return { list: [], rnd, carry: 0, flyCarry: 0, season: null }
}

function spawn(sys, kind, W, H, emitters) {
  const { rnd } = sys
  if (kind === 'snow') {
    const big = rnd() < .35
    return { kind, x: rnd() * (W + 20) - 10, y: -2, vy: 2.6 + rnd() * 2.6 + (big ? .8 : 0), age: 0, life: 60, phase: rnd() * 6.3, big, tone: rnd() < .5 ? 3 : 4 }
  }
  if (kind === 'firefly') {
    // 萤火虫在枝条附近与画面下半部游荡。
    const near = emitters.length && rnd() < .6
    const e = near ? emitters[Math.floor(rnd() * emitters.length)] : null
    return {
      kind, x: e ? e.x + (rnd() - .5) * 24 : rnd() * W, y: e ? e.y + (rnd() - .3) * 18 : H * (.45 + rnd() * .5),
      vx: 0, vy: 0, age: 0, life: 3.5 + rnd() * 3.5, phase: rnd() * 6.3,
    }
  }
  if (!emitters.length) return null
  const e = emitters[Math.floor(rnd() * emitters.length)]
  const petal = kind === 'petal'
  return {
    kind, x: e.x, y: e.y, vy: petal ? 2.2 + rnd() * 1.6 : 3 + rnd() * 2, age: 0, life: petal ? 14 : 12,
    phase: rnd() * 6.3, sway: petal ? 3.5 + rnd() * 2 : 2.5 + rnd() * 2, tone: e.tone,
  }
}

// 推进 dt 秒（默认 50ms）。night 为 0–1 的夜色强度，决定萤火虫数量；emitters 为枝头花叶像素。
export function tickParticles(sys, { W, H, season, emitters = [], night = 0 }, dt = TICK_MS / 1000) {
  const jitter = Math.sqrt(dt / .05) * .8
  if (sys.season !== season) { sys.list = []; sys.carry = 0; sys.flyCarry = 0; sys.season = season }
  const config = SEASONS[season]
  const widthScale = Math.max(.35, W / 360)
  if (config) {
    const kinds = sys.list.filter(p => p.kind === config.kind).length
    sys.carry += config.rate * widthScale * dt
    while (sys.carry >= 1) {
      sys.carry--
      if (kinds < Math.round(config.max * Math.min(1.6, widthScale))) {
        const p = spawn(sys, config.kind, W, H, emitters)
        if (p) sys.list.push(p)
      }
    }
  }
  if (season === 'summer' && night > 0) {
    const flies = sys.list.filter(p => p.kind === 'firefly').length
    sys.flyCarry += FIREFLIES.rate * night * dt
    while (sys.flyCarry >= 1) {
      sys.flyCarry--
      if (flies < Math.round(FIREFLIES.max * night)) sys.list.push(spawn(sys, 'firefly', W, H, emitters))
    }
  }
  const { rnd } = sys
  for (const p of sys.list) {
    p.age += dt
    if (p.kind === 'firefly') {
      p.vx = Math.max(-1.2, Math.min(1.2, p.vx + (rnd() - .5) * jitter))
      p.vy = Math.max(-1, Math.min(1, p.vy + (rnd() - .5) * jitter))
      p.x += p.vx * dt; p.y += p.vy * dt
    } else if (p.kind === 'snow') {
      p.y += p.vy * dt
      p.x += (.5 + Math.sin(p.age * .9 + p.phase) * 1.1) * dt
    } else {
      // 花瓣与落叶左右摆荡下落，带一点向右的风。
      p.y += p.vy * dt * (.75 + .25 * Math.cos(p.age * 2.4 + p.phase))
      p.x += (1.2 + Math.cos(p.age * 1.7 + p.phase) * p.sway) * dt
    }
  }
  sys.list = sys.list.filter(p => p.age < p.life && p.y < H + 3 && p.x > -12 && p.x < W + 12)
}

// 返回本帧要画的方块：[x, y, 色阶, 不透明度]，x/y 带小数。萤火虫色阶为 'fly'，由调用方使用固定的萤光色。
export function particlePixels(sys) {
  const out = []
  for (const p of sys.list) {
    const x = p.x, y = p.y
    const fadeIn = Math.min(1, p.age / .4)
    if (p.kind === 'firefly') {
      // 明灭：正弦起伏，生命首尾淡入淡出；最亮时四周泛一圈微光。
      const pulse = Math.max(0, Math.sin(p.age * 2.2 + p.phase))
      const a = pulse * fadeIn * Math.min(1, (p.life - p.age) / .6) * .9
      if (a <= .02) continue
      out.push([x, y, 'fly', a])
      if (a > .5) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.push([x + dx, y + dy, 'fly', a * .22])
      continue
    }
    const fade = fadeIn * Math.min(1, (p.life - p.age) / 1.2)
    // 每个粒子出生时选定一个形状，之后只平移，不翻转、不变形。
    let frame
    if (p.kind === 'snow') frame = p.big ? SNOW_BIG : SNOW_SMALL
    else {
      const frames = p.kind === 'petal' ? PETAL_FRAMES : LEAF_FRAMES
      frame = frames[Math.floor(p.phase * frames.length / 6.3) % frames.length]
    }
    for (const [dx, dy, shift] of frame) {
      const tone = shift > 0 ? LIGHTER[p.tone] ?? p.tone : shift < 0 ? DARKER[p.tone] ?? p.tone : p.tone
      out.push([x + dx, y + dy, tone, .55 * fade])
    }
  }
  return out
}

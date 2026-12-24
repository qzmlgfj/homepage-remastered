<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { createSeasonalSky, drawSeasonalSky } from '../seasonalSky.js'
import { branchColors, createBranch, drawBranch } from '../seasonBranch.js'
import { createParticles, particlePixels, tickParticles } from '../seasonParticles.js'
import { METEOR_HEAD, METEOR_TAIL, createMeteors, meteorPixels, tickMeteors } from '../meteors.js'
import { FIREWORK_COLORS, createFireworks, fireworkPixels, tickFireworks } from '../fireworks.js'
import { CHRISTMAS_GLOW, createChristmas, christmasPixels, tickChristmas } from '../christmas.js'
import { MOON_GLOW, drawMoon, moonGlow } from '../moon.js'
import { beltWeights } from '../sky.js'

// 以 4px 为一个"像素"绘制天空，并用 Bayer 有序抖动做出像素渐变的颗粒感
const props = defineProps({ sky: { type: Object, required: true }, season: String })
const canvas = ref(null)
const fx = ref(null)
const PX = 4
const Q = 5 // 量化步长，越大颗粒越明显
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)

let stars = []
let scene, sceneKey = '', observer
let branch = [], christmasLights = []
function seedStars(W, H) {
  let s = 514
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  stars = Array.from({ length: Math.round((W * H) / 2400) }, () => ({
    x: Math.floor(rnd() * W), y: Math.floor(rnd() * H * 0.62), b: 0.25 + rnd() * 0.6,
  }))
}

function draw() {
  const el = canvas.value
  if (!el) return
  const bounds = el.getBoundingClientRect()
  const W = Math.max(1, Math.ceil(bounds.width / PX))
  const H = Math.max(2, Math.ceil(bounds.height / PX))
  if (el.width !== W || el.height !== H) { el.width = W; el.height = H; seedStars(W, H) }
  const ctx = el.getContext('2d')
  if (!ctx) return
  // 星空只取决于画布尺寸、季节与节日枝头状态，不避让正文，滚动和布局变化都不会重排。
  const mobile = window.innerWidth <= 768
  const lichun = Boolean(props.sky.festival?.lichun)
  const christmas = Boolean(props.sky.festival?.christmas)
  const key = JSON.stringify([W, H, mobile, props.season, lichun, christmas])
  if (key !== sceneKey) {
    branch = createBranch(W, H, props.season, { lichun, christmas })
    christmasLights = branch.filter(p => p.kind === 'christmas')
    scene = createSeasonalSky(W, H, mobile)
    sceneKey = key
  }
  const img = ctx.createImageData(W, H)
  const d = img.data
  const { top, mid, horizon, sunX, alt, glow, glowColor, belt = 0, beltColor, shadowColor, stars: starA } = props.sky
  const sx = sunX * W
  const sy = H * (1.05 - Math.min(Math.max(alt, 0), 60) / 60 * 0.75)
  const R = Math.max(W, H) * 0.6
  // 月光越亮，星星和银河越淡；满月高悬时银河几乎看不见。
  const { moon, moonlight = 0 } = props.sky
  const night = Math.max(0, Math.min(1, (4 - alt) / 14))
  const mg = moonGlow(W, H, moon, night, Boolean(props.sky.festival?.midautumn))
  const mgColor = mg?.color ?? MOON_GLOW
  const bw = [0, 0]

  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    let base
    if (t < 0.58) { const k = t / 0.58; base = [0, 1, 2].map((i) => top[i] + (mid[i] - top[i]) * k) }
    else { const k = (t - 0.58) / 0.42; base = [0, 1, 2].map((i) => mid[i] + (horizon[i] - mid[i]) * k) }
    for (let x = 0; x < W; x++) {
      let r = base[0], g = base[1], b = base[2]
      if (glow > 0) {
        const dist = Math.hypot(x - sx, (y - sy) * 1.3) / R
        if (dist < 1) {
          const a = glow * (1 - dist) ** 2.2
          r += (glowColor[0] - r) * a; g += (glowColor[1] - g) * a; b += (glowColor[2] - b) * a
        }
      }
      if (belt > 0 && beltColor && shadowColor && t >= .45) {
        const [ba, sa] = beltWeights(W > 1 ? x / (W - 1) : .5, t, props.sky, bw)
        if (ba > 0) {
          r += (beltColor[0] - r) * ba; g += (beltColor[1] - g) * ba; b += (beltColor[2] - b) * ba
        }
        if (sa > 0) {
          r += (shadowColor[0] - r) * sa; g += (shadowColor[1] - g) * sa; b += (shadowColor[2] - b) * sa
        }
      }
      if (mg) {
        const dist = Math.hypot(x - mg.x, y - mg.y) / mg.R
        if (dist < 1) {
          const a = mg.strength * (1 - dist) ** 2
          r += (mgColor[0] - r) * a; g += (mgColor[1] - g) * a; b += (mgColor[2] - b) * a
        }
      }
      const th = BAYER[(y & 3) * 4 + (x & 3)] * Q
      const i = (y * W + x) * 4
      d[i] = Math.round((r + th) / Q) * Q
      d[i + 1] = Math.round((g + th) / Q) * Q
      d[i + 2] = Math.round((b + th) / Q) * Q
      d[i + 3] = 255
    }
  }
  if (starA > 0) {
    for (const s of stars) {
      const i = (s.y * W + s.x) * 4
      const a = starA * s.b * (1 - .35 * moonlight)
      d[i] += (235 - d[i]) * a; d[i + 1] += (238 - d[i + 1]) * a; d[i + 2] += (255 - d[i + 2]) * a
    }
  }
  drawSeasonalSky(d, W, H, scene, props.season, starA * (1 - .55 * moonlight))
  drawMoon(d, W, H, moon, night)
  drawBranch(d, W, branch, props.season, props.sky)
  ctx.putImageData(img, 0, 0)
  // 粒子层与天空同一网格；花叶像素作为飘落粒子的出生点，颜色随天色与枝条一致。
  // 粒子层用设备分辨率：方块仍是 4px，但可以停在任意小数位置，移动才平滑。
  const layer = fx.value
  fxScale = PX * Math.min(2, window.devicePixelRatio || 1)
  fxW = W; fxH = H
  if (layer && (layer.width !== W * fxScale || layer.height !== H * fxScale)) { layer.width = W * fxScale; layer.height = H * fxScale; paintFx() }
  emitters = branch.filter(p => !p.kind && p.tone >= 2)
  fxColors = branchColors(props.season, props.sky).map(c => `rgb(${c.join(',')})`)
}

// 粒子动画：每帧按真实间隔推进并重画粒子层，跟随屏幕刷新率；减少动态效果时不启动。
let emitters = [], fxColors = [], fxScale = PX, fxW = 1, fxH = 1
const particles = createParticles(7)
const meteors = createMeteors(19)
const fireworks = createFireworks(31)
let christmas = createChristmas()
const FIREFLY = 'rgb(226,242,138)'
let fxRaf = 0, lastFrame = 0, motionQuery
function paintFx() {
  const layer = fx.value
  const ctx = layer?.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, layer.width, layer.height)
  for (const [x, y, tone, alpha] of particlePixels(particles)) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = tone === 'fly' ? FIREFLY : fxColors[tone] ?? FIREFLY
    ctx.fillRect(x * fxScale, y * fxScale, fxScale, fxScale)
  }
  const meteorAlpha = props.sky.stars * (1 - .4 * (props.sky.moonlight ?? 0))
  for (const [x, y, alpha, head] of meteorPixels(meteors, meteorAlpha)) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = head ? METEOR_HEAD : METEOR_TAIL
    ctx.fillRect(x * fxScale, y * fxScale, fxScale, fxScale)
  }
  for (const [x, y, color, alpha] of fireworkPixels(fireworks, props.sky.stars)) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = FIREWORK_COLORS[color]
    ctx.fillRect(x * fxScale, y * fxScale, fxScale, fxScale)
  }
  for (const [x, y, alpha] of christmasPixels(christmas, props.sky.stars)) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = CHRISTMAS_GLOW
    const left = Math.round(x * fxScale), top = Math.round(y * fxScale)
    ctx.fillRect(left, top, Math.round((x + 1) * fxScale) - left, Math.round((y + 1) * fxScale) - top)
  }
  ctx.globalAlpha = 1
}
function frame(now) {
  fxRaf = requestAnimationFrame(frame)
  if (!fx.value) return
  // 切回标签页时不补算积压的时间，避免粒子瞬移。
  const dt = Math.min(.1, lastFrame ? (now - lastFrame) / 1000 : 0)
  lastFrame = now
  const state = { W: fxW, H: fxH, season: props.season, emitters, night: props.sky.stars }
  // 开场或换季时先在后台预演 45 秒，让画面一出现就处于稳定的飘落状态。
  if (particles.season !== props.season) for (let i = 0; i < 900; i++) tickParticles(particles, state)
  if (dt > 0) {
    tickParticles(particles, state, dt)
    tickMeteors(meteors, {
      W: fxW, H: fxH,
      rate: props.sky.meteorRate ?? 0,
      shower: props.sky.meteorShower ?? null,
      stars: props.sky.stars,
    }, dt)
    tickFireworks(fireworks, {
      W: fxW, H: fxH,
      active: Boolean(props.sky.festival?.fireworks),
      stars: props.sky.stars,
    }, dt)
    tickChristmas(christmas, {
      W: fxW, H: fxH,
      active: Boolean(props.sky.festival?.christmas),
      stars: props.sky.stars,
      lights: christmasLights,
    }, dt)
  }
  paintFx()
}
function startMotion() {
  cancelAnimationFrame(fxRaf)
  particles.list = []
  particles.season = null
  meteors.list = []
  fireworks.list = []
  fireworks.carry = 0
  christmas = createChristmas()
  lastFrame = 0
  if (motionQuery.matches) paintFx()
  else fxRaf = requestAnimationFrame(frame)
}

let raf = 0
// 已排队就不再重排：延时播放时每帧都会改天色，先取消再请求会让 draw 永远被推到下一帧。
const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() }) }
watch([() => props.sky, () => props.season], schedule)
onMounted(() => {
  draw()
  motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
  motionQuery.addEventListener('change', startMotion)
  startMotion()
  window.addEventListener('resize', schedule)
  observer = new ResizeObserver(schedule)
  observer.observe(canvas.value)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(fxRaf)
  motionQuery?.removeEventListener('change', startMotion)
  observer?.disconnect()
  window.removeEventListener('resize', schedule)
})
</script>

<template>
  <canvas ref="canvas" class="sky" aria-hidden="true" />
  <canvas ref="fx" class="sky" aria-hidden="true" />
</template>

<style scoped>
.sky {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  /* 用最大视口高度：移动端地址栏伸缩时 dvh 会变，导致画布尺寸变化、星空整体重排 */
  height: 100lvh;
  image-rendering: pixelated;
  z-index: 0;
  pointer-events: none;
}
</style>

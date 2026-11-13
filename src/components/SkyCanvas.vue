<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { createSeasonalSky, drawSeasonalSky } from '../seasonalSky.js'
import { branchColors, createBranch, drawBranch } from '../seasonBranch.js'
import { createParticles, particlePixels, tickParticles } from '../seasonParticles.js'

// 以 4px 为一个"像素"绘制天空，并用 Bayer 有序抖动做出像素渐变的颗粒感
const props = defineProps({ sky: { type: Object, required: true }, season: String })
const canvas = ref(null)
const fx = ref(null)
const PX = 4
const Q = 5 // 量化步长，越大颗粒越明显
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)

let stars = []
let scene, sceneKey = '', observer, disposed = false
let branch = [], branchKey = ''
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
  const boxes = [...document.querySelectorAll('.profile, .menu, .caption, .time-ruler')].map(node => {
    const r = node.getBoundingClientRect()
    return { left: Math.floor(r.left / PX), right: Math.ceil(r.right / PX), top: Math.floor(r.top / PX), bottom: Math.ceil(r.bottom / PX) }
  })
  const key = JSON.stringify([W, H, boxes])
  const nextBranchKey = key + props.season
  if (nextBranchKey !== branchKey) { branch = createBranch(W, H, boxes, props.season); branchKey = nextBranchKey }
  const nextSceneKey = nextBranchKey
  if (nextSceneKey !== sceneKey) {
    const sceneryBoxes = branch.length ? [...boxes, {
      left: Math.min(...branch.map(p => p.x)), right: Math.max(...branch.map(p => p.x)),
      top: 0, bottom: Math.max(...branch.map(p => p.y)),
    }] : boxes
    scene = createSeasonalSky(W, H, sceneryBoxes, window.innerWidth <= 768)
    sceneKey = nextSceneKey
  }
  const img = ctx.createImageData(W, H)
  const d = img.data
  const { top, mid, horizon, sunX, alt, glow, glowColor, stars: starA } = props.sky
  const sx = sunX * W
  const sy = H * (1.05 - Math.min(Math.max(alt, 0), 60) / 60 * 0.75)
  const R = Math.max(W, H) * 0.6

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
      const a = starA * s.b
      d[i] += (235 - d[i]) * a; d[i + 1] += (238 - d[i + 1]) * a; d[i + 2] += (255 - d[i + 2]) * a
    }
  }
  drawSeasonalSky(d, W, H, scene, props.season, starA)
  drawBranch(d, W, branch, props.season, props.sky)
  ctx.putImageData(img, 0, 0)
  // 粒子层与天空同一网格；花叶像素作为飘落粒子的出生点，颜色随天色与枝条一致。
  // 粒子层用设备分辨率：方块仍是 4px，但可以停在任意小数位置，移动才平滑。
  const layer = fx.value
  fxScale = PX * Math.min(2, window.devicePixelRatio || 1)
  fxW = W; fxH = H
  if (layer && (layer.width !== W * fxScale || layer.height !== H * fxScale)) { layer.width = W * fxScale; layer.height = H * fxScale; paintFx() }
  emitters = branch.filter(p => p.tone >= 2)
  fxColors = branchColors(props.season, props.sky).map(c => `rgb(${c.join(',')})`)
}

// 粒子动画：每帧按真实间隔推进并重画粒子层，跟随屏幕刷新率；减少动态效果时不启动。
let emitters = [], fxColors = [], fxScale = PX, fxW = 1, fxH = 1
const particles = createParticles(7)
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
  if (dt > 0) tickParticles(particles, state, dt)
  paintFx()
}
function startMotion() {
  cancelAnimationFrame(fxRaf)
  particles.list = []
  particles.season = null
  lastFrame = 0
  if (motionQuery.matches) paintFx()
  else fxRaf = requestAnimationFrame(frame)
}

let raf = 0
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw) }
watch([() => props.sky, () => props.season], schedule)
onMounted(() => {
  draw()
  motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
  motionQuery.addEventListener('change', startMotion)
  startMotion()
  window.addEventListener('resize', schedule)
  window.addEventListener('scroll', schedule, { passive: true })
  document.addEventListener('animationend', schedule)
  observer = new ResizeObserver(schedule)
  observer.observe(canvas.value)
  document.querySelectorAll('.profile, .menu, .caption, .time-ruler').forEach(node => observer.observe(node))
  document.fonts.ready.then(() => { if (!disposed) schedule() })
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  cancelAnimationFrame(fxRaf)
  motionQuery?.removeEventListener('change', startMotion)
  observer?.disconnect()
  window.removeEventListener('resize', schedule)
  window.removeEventListener('scroll', schedule)
  document.removeEventListener('animationend', schedule)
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
  height: 100dvh;
  image-rendering: pixelated;
  z-index: 0;
  pointer-events: none;
}
</style>

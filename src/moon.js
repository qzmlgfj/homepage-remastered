// 真实月亮：位置、月相与亮边朝向来自 suncalc，按 4px 网格画成像素圆盘。
import { getMoonIllumination, getMoonPosition } from 'suncalc'

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const smooth = (t) => t * t * (3 - 2 * t)
const ramp = (value, start, end) => smooth(clamp((value - start) / (end - start)))

// alt/az 为度；fraction 为受照比例；bright 为亮边相对天顶的角度（弧度，向东即屏幕左侧为正）。
export function moonAt(date, loc) {
  const pos = getMoonPosition(date, loc.lat, loc.lng)
  const ill = getMoonIllumination(date)
  return {
    alt: pos.altitude,
    az: pos.azimuth,
    fraction: ill.fraction,
    phase: ill.phase,
    bright: (ill.angle - pos.parallacticAngle) * Math.PI / 180,
  }
}

// 月光强度 0–1：满月高悬时最强，用来压暗星星和银河。
export const moonlight = (moon) => moon ? moon.fraction * ramp(moon.alt, -1, 8) : 0

// 面朝南：东在左、西在右，与太阳日出在左、日落在右一致；高度映射与太阳光晕相同。
// 偏北的方位贴在左右边缘。
export function moonPlacement(W, H, moon) {
  const r = Math.round(clamp(Math.min(W, H) / 45, 4, 6))
  const x = Math.round(clamp((moon.az - 90) / 180, .06, .94) * W)
  const y = Math.round(H * (1.05 - Math.min(Math.max(moon.alt, 0), 60) / 60 * .75))
  return { x, y, r }
}

// 月海：圆盘上几处固定的暗斑（归一化坐标与半径）。
const MARIA = [[-.32, -.28, .30], [.22, -.05, .24], [-.08, .38, .2], [.38, .4, .14]]
const LIT = [238, 234, 214], MARE = [206, 204, 192], EARTHSHINE = [70, 80, 108]

function blend(d, i, color, a) {
  for (let c = 0; c < 3; c++) d[i + c] += (color[c] - d[i + c]) * a
}

// 月晕：返回圆心、半径、强度与颜色，由天空渐变在量化前混入，保持与太阳光晕相同的抖动颗粒。
export const MOON_GLOW = [196, 208, 236]
export const MOON_GLOW_WARM = [248, 214, 152]
export function moonGlow(W, H, moon, night, warm = false) {
  if (!moon || moon.alt < -1 || night <= 0) return null
  const { x, y, r } = moonPlacement(W, H, moon)
  const strength = .2 * moon.fraction * night * ramp(moon.alt, -1, 4)
  if (strength <= 0) return null
  return {
    x, y,
    R: r * (warm ? 9.1 : 7),
    strength: warm ? Math.min(.32, strength * 1.2) : strength,
    color: warm ? MOON_GLOW_WARM : MOON_GLOW,
  }
}

// night：0 为白天、1 为全黑夜。白天月亮更淡，未受照部分只在夜里透出一点地照。
export function drawMoon(d, W, H, moon, night) {
  if (!moon) return
  const { x: mx, y: my, r } = moonPlacement(W, H, moon)
  if (my - r >= H) return
  const alpha = .5 + .45 * night
  const k = 1 - 2 * moon.fraction
  // 亮边方向换成屏幕坐标（x 向右、y 向下）：天顶为上，向东为左。
  const bx = -Math.sin(moon.bright), by = -Math.cos(moon.bright)
  // 圆盘略大于 r，让像素轮廓更圆；归一化按实际半径，受照计算才落在单位圆内。
  const limit = r * r + r * .8, rr = Math.sqrt(limit)
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > limit) continue
    const x = mx + dx, y = my + dy
    if (x < 0 || y < 0 || x >= W || y >= H) continue
    const nx = dx / rr, ny = dy / rr
    const u = nx * bx + ny * by, v = -nx * by + ny * bx
    const i = (y * W + x) * 4
    if (u > k * Math.sqrt(Math.max(0, 1 - v * v))) {
      const mare = MARIA.some(([cx, cy, cr]) => (nx - cx) ** 2 + (ny - cy) ** 2 < cr * cr)
      blend(d, i, mare ? MARE : LIT, alpha)
    } else {
      blend(d, i, EARTHSHINE, .22 * night)
    }
  }
}

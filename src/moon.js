// 真实月相 + 日落到日出的固定拱形轨迹，按 4px 网格画成像素圆盘。
import { getMoonIllumination, getPosition, getTimes } from 'suncalc'

const DAY_MS = 86_400_000
const MOON_PEAK_ALT = 64
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const smooth = (t) => t * t * (3 - 2 * t)
const ramp = (value, start, end) => smooth(clamp((value - start) / (end - start)))

// 计算当前时刻在「日落 → 次日日出」夜间的归一化进度 [0, 1]；白天返回 null。
function nightProgress(date, loc) {
  const t = +date
  const rises = [], sets = []
  for (const offset of [-DAY_MS, 0, DAY_MS]) {
    const times = getTimes(new Date(t + offset), loc.lat, loc.lng)
    const rise = times.sunrise ? +times.sunrise : NaN
    const set = times.sunset ? +times.sunset : NaN
    if (Number.isFinite(rise)) rises.push(rise)
    if (Number.isFinite(set)) sets.push(set)
  }
  let lastSet = -Infinity, lastRise = -Infinity, nextRise = Infinity
  for (const s of sets) if (s <= t && s > lastSet) lastSet = s
  for (const r of rises) {
    if (r <= t && r > lastRise) lastRise = r
    if (r > t && r < nextRise) nextRise = r
  }
  // 最近一次日出晚于最近一次日落，说明此刻处于白天。
  if (lastRise > lastSet) return null
  if (Number.isFinite(lastSet) && Number.isFinite(nextRise) && nextRise > lastSet) {
    return (t - lastSet) / (nextRise - lastSet)
  }
  // 极昼 / 极夜兜底：太阳在地平线以上视为白天，极夜按太阳下中天（nadir）走 24 小时周期。
  if (getPosition(date, loc.lat, loc.lng).altitude >= 0) return null
  const nadir = +getTimes(date, loc.lat, loc.lng).nadir
  if (!Number.isFinite(nadir)) return .5
  return ((((t - nadir) / DAY_MS + .5) % 1) + 1) % 1
}

// progress 为夜间进度 0–1（白天为 null）；alt 为等效高度角（-1° 到 64°）；
// fraction/phase 来自真实天文月相；bright 为亮边方向（弧度，向东即屏幕左侧为正）。
export function moonAt(date, loc) {
  const ill = getMoonIllumination(date)
  const progress = nightProgress(date, loc)
  const alt = progress === null ? -15 : -1 + (MOON_PEAK_ALT + 1) * Math.sin(Math.PI * progress)
  // 上半月亮面朝右、下半月亮面朝左，略带微倾角让弯月更自然，与 favicon 一致。
  const bright = (ill.phase < .5 ? -1 : 1) * (Math.PI / 2 + .22)
  return {
    progress,
    alt,
    fraction: ill.fraction,
    phase: ill.phase,
    bright,
  }
}

// 月光强度 0–1：满月高悬时最强，用来压暗星星和银河。
export const moonlight = (moon) => moon ? moon.fraction * ramp(moon.alt, -1, 8) : 0

// 日落从左侧升起、午夜拱至顶部 20%、日出在右侧落下；仅传 { alt, az } 时也保持在画布内。
export function moonPlacement(W, H, moon) {
  const r = Math.round(clamp(Math.min(W, H) / 45, 4, 6))
  const p = Number.isFinite(moon.progress)
    ? clamp(moon.progress)
    : clamp(((moon.az ?? 180) - 90) / 180)
  const x = Math.round((.08 + .84 * p) * W)
  const lift = clamp((moon.alt + 1) / (MOON_PEAK_ALT + 1), 0, 1)
  const y = Math.round(H * (1.05 - lift * .85))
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

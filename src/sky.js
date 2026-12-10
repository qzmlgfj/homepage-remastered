// 天色引擎：根据太阳高度角（度）插值出一组渐变色。
// 清晨与傍晚分开调色——晨光偏暖黄，暮色偏粉紫。
import { getPosition, getTimes } from 'suncalc'
import { seasonAt } from './seasons.js'
import { moonAt, moonlight } from './moon.js'
import { meteorActivity } from './meteors.js'
import { festivalAt } from './calendar.js'

export const LOCATION = { name: 'Beijing', lat: 39.9, lng: 116.4, timezone: 'Asia/Shanghai' }

// [高度角, 天顶, 中段, 地平线]
const DUSK = [
  [-90, '#070a17', '#0b1022', '#10172d'],
  [-18, '#080c1c', '#0d1428', '#141c36'],
  [-12, '#0c1230', '#141c3e', '#232c55'],
  [-6, '#1b2552', '#3a3f72', '#7a5f8c'],
  [-2, '#34467e', '#8a79a6', '#e79a86'],
  [2, '#6f8fc4', '#c9a9b8', '#f5bc96'],
  [8, '#9fbfe3', '#dccfd0', '#f5dcc2'],
  [20, '#bcd5ee', '#e6e6e6', '#f6ede0'],
  [45, '#c9dff3', '#eaeff2', '#faf6ee'],
  [90, '#cde2f4', '#edf2f4', '#fbf8f1'],
]
const DAWN = [
  [-90, '#070a17', '#0b1022', '#10172d'],
  [-18, '#080c1c', '#0d1428', '#141c36'],
  [-12, '#0d1433', '#172043', '#27325c'],
  [-6, '#1e2c5a', '#44528a', '#8a7a9e'],
  [-2, '#3c5690', '#9aa0c2', '#f1b58e'],
  [2, '#7a9dd0', '#d6c3c0', '#f8d2a6'],
  [8, '#a6c5e6', '#e3dcd2', '#f7e4c8'],
  [20, '#bcd5ee', '#e6e8e6', '#f6eee0'],
  [45, '#c9dff3', '#eaeff2', '#faf6ee'],
  [90, '#cde2f4', '#edf2f4', '#fbf8f1'],
]

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))
const smooth = (t) => t * t * (3 - 2 * t)
const ramp = (value, start, end) => smooth(Math.max(0, Math.min(1, (value - start) / (end - start))))

// 每组依次是天顶、中段、地平线；只轻混入季节色，保留原来的晨昏层次。
const SEASON_TINTS = {
  spring: {
    wash: '#efa2bf', washMix: .28,
    day: ['#bcd6ec', '#f0dedf', '#f7d5df'], dayMix: [.10, .12, .22],
    twilight: ['#77649b', '#c28fab', '#efa8bf'], twilightMix: [.10, .16, .22],
    glow: '#ffc5d2', glowMix: .22,
  },
  summer: {
    wash: '#72bdf0', washMix: .24,
    day: ['#669fd7', '#a8d8e7', '#e5eee0'], dayMix: [.30, .18, .10],
    twilight: ['#535f9c', '#d6928b', '#ffaf65'], twilightMix: [.12, .16, .24],
    night: '#0a2530', nightMix: [.12, .10, .08],
    glow: '#ffc078', glowMix: .25, glowBoost: .08,
  },
  autumn: {
    // 秋高气爽：清蓝天顶、明亮中段，金色只留在低处和阳光里。
    wash: '#f3c767', washMix: .18, washLayers: [0, .12, 1],
    day: ['#4b97cd', '#cce4ee', '#ffe1a1'], dayMix: [.42, .24, .22],
    twilight: ['#566ca0', '#d3a398', '#ffd08a'], twilightMix: [.10, .14, .24],
    glow: '#ffe4ad', glowMix: .26,
  },
  winter: {
    wash: '#9ed9ec', washMix: .28,
    day: ['#d7e3eb', '#e3e8ec', '#e6edf0'], dayMix: [.36, .24, .30],
    twilight: ['#8396b3', '#b5bacb', '#d9cbd4'], twilightMix: [.14, .18, .24],
    night: '#132343', nightMix: [.14, .12, .10],
    glow: '#e6e9f4', glowMix: .40,
  },
}

function seasonWash(color, tint, day, twilight, night, layer = 2) {
  // 将泛色写入天空颜色，继续使用像素抖动，不在文字上覆盖透明色层。
  // 目标色匹配原色的最高通道亮度，夜晚不会被明亮的主题色抬亮。
  const wash = hex(tint.wash)
  const target = wash.map(v => v / Math.max(...wash) * Math.max(...color))
  return mix(color, target, tint.washMix * (tint.washLayers?.[layer] ?? 1) * (day + twilight * .5 + night * .08))
}

function seasonalColors(colors, tint, day, twilight, night) {
  return colors.map((color, i) => {
    let result = mix(color, hex(tint.day[i]), tint.dayMix[i] * day)
    result = mix(result, hex(tint.twilight[i]), tint.twilightMix[i] * twilight)
    if (tint.night) result = mix(result, hex(tint.night), tint.nightMix[i] * night)
    return seasonWash(result, tint, day, twilight, night, i)
  })
}

function sample(table, alt) {
  for (let i = 1; i < table.length; i++) {
    const [a1, ...c1] = table[i]
    if (alt <= a1) {
      const [a0, ...c0] = table[i - 1]
      const t = smooth((alt - a0) / (a1 - a0))
      return c0.map((c, k) => mix(hex(c), hex(c1[k]), t))
    }
  }
  return table[table.length - 1].slice(1).map(hex)
}

// 相对亮度，用来决定文字用深色还是浅色
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function skyAt(date, loc = LOCATION, season = seasonAt(date, loc)) {
  const pos = getPosition(date, loc.lat, loc.lng)
  const alt = pos.altitude // suncalc 2.x 直接返回角度
  const times = getTimes(date, loc.lat, loc.lng)
  const morning = date < times.solarNoon
  const tint = SEASON_TINTS[season] ?? SEASON_TINTS[seasonAt(date, loc)]
  const day = ramp(alt, 2, 18)
  const night = 1 - ramp(alt, -18, -6)
  const twilight = (1 - day) * (1 - night)
  const [top, mid, horizon] = seasonalColors(sample(morning ? DAWN : DUSK, alt), tint, day, twilight, night)

  // 太阳在画面中的横向位置：日出在左，日落在右
  const rise = +times.sunrise
  const set = +times.sunset
  let sunX = (date - rise) / (set - rise)
  if (!Number.isFinite(sunX)) sunX = 0.5
  sunX = Math.min(1.15, Math.max(-0.15, sunX))

  // 光晕强度：贴近地平线时最浓，正午淡，入夜消失
  const baseGlow = alt < 0 ? .9 * ramp(alt, -8, 0) : alt < 10 ? lerp(.9, .55, ramp(alt, 0, 10)) : Math.max(0.18, 0.55 - (alt - 10) / 60)
  const glow = Math.min(1, baseGlow * (1 + (tint.glowBoost ?? 0) * twilight))
  const baseGlowColor = mix(hex('#ffb489'), hex('#fff4de'), ramp(alt, -4, 10))
  const glowColor = seasonWash(mix(baseGlowColor, hex(tint.glow), tint.glowMix * twilight), tint, day, twilight, night)

  // 维纳斯带与地影：民用暮光（太阳高度约 -4°～0°）时出现在背向太阳一侧的低空，两端平滑渐入渐出。
  const belt = ramp(alt, -6, -4) * (1 - ramp(alt, 0, 2))
  const beltTone = ramp(alt, -6, 0)
  // 淡粉光带与深蓝灰地影：轻微混入季节暮色，保持克制，不改变 mid 与 dark 判断。
  const beltColor = mix(mix(hex('#eb9db0'), hex('#f6b8c4'), beltTone), hex(tint.twilight[2]), .12)
  const shadowColor = mix(mix(hex('#1e2a48'), hex('#36496e'), beltTone), hex(tint.twilight[0]), .12)

  const dark = lum(mid) < 0.22
  const stars = alt < -6 ? Math.min(1, (-6 - alt) / 8) : 0
  const moon = moonAt(date, loc)
  const moonLevel = moonlight(moon)
  const { rate: baseMeteorRate, shower: meteorShower } = meteorActivity(date)
  // 流星只在夜里出现，月光越亮越少；日期判断留在纯函数里，画布直接读取。
  const meteorRate = baseMeteorRate * stars * (1 - .55 * moonLevel)
  const festival = festivalAt(date, loc.timezone)
  return {
    alt, morning, top, mid, horizon, sunX, glow, glowColor,
    belt, beltColor, shadowColor, dark,
    stars,
    moon, moonlight: moonLevel,
    meteorRate, meteorShower,
    festival,
    times,
  }
}

// 返回像素 (u, t) 处维纳斯带与地影的混色权重；背向太阳一侧更浓，横向平滑过渡，无硬边。
export function beltWeights(u, t, sky, out = [0, 0]) {
  out[0] = 0; out[1] = 0
  if (!sky.belt || t < .45) return out
  const side = sky.morning ? u : 1 - u
  const horiz = ramp(side, .15, 1)
  if (horiz <= 0) return out
  // 太阳越低于地平线，地影升得越高，维纳斯带随之略微上移；背向太阳处呈轻微拱形。
  const dip = Math.max(0, Math.min(1, -sky.alt / 6))
  const shadowTop = .91 - dip * .07 + (1 - side) * .04
  const beltCenter = shadowTop - .10
  const k = sky.belt * horiz
  out[0] = k * Math.exp(-(((t - beltCenter) / .075) ** 2)) * .55
  out[1] = k * ramp(t, shadowTop - .04, shadowTop + .06) * .62
  return out
}

export const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`

export function fmtTime(d, timeZone = LOCATION.timezone) {
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
}

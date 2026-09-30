// 天色引擎：根据太阳高度角（度）插值出一组渐变色。
// 清晨与傍晚分开调色——晨光偏暖黄，暮色偏粉紫。
import { getPosition, getTimes } from 'suncalc'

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

export function skyAt(date, loc = LOCATION) {
  const pos = getPosition(date, loc.lat, loc.lng)
  const alt = pos.altitude // suncalc 2.x 直接返回角度
  const times = getTimes(date, loc.lat, loc.lng)
  const morning = date < times.solarNoon
  const [top, mid, horizon] = sample(morning ? DAWN : DUSK, alt)

  // 太阳在画面中的横向位置：日出在左，日落在右
  const rise = +times.sunrise
  const set = +times.sunset
  let sunX = (date - rise) / (set - rise)
  if (!Number.isFinite(sunX)) sunX = 0.5
  sunX = Math.min(1.15, Math.max(-0.15, sunX))

  // 光晕强度：贴近地平线时最浓，正午淡，入夜消失
  const glow = alt < -8 ? 0 : alt < 0 ? (alt + 8) / 8 * 0.55 : alt < 10 ? 0.55 + (10 - alt) / 10 * 0.35 : Math.max(0.18, 0.55 - (alt - 10) / 60)
  const glowColor = alt < 6 ? mix(hex('#ffb489'), hex('#ffd9a8'), Math.max(0, alt + 4) / 10) : hex('#fff4de')

  const dark = lum(mid) < 0.22
  return {
    alt, morning, top, mid, horizon, sunX, glow, glowColor, dark,
    stars: alt < -6 ? Math.min(1, (-6 - alt) / 8) : 0,
    times,
  }
}

export const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`

export function fmtTime(d, timeZone = LOCATION.timezone) {
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
}

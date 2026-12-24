// 农历节日与节气纯函数判断：统一按中国传统历法与太阳黄经计算，不随南半球反转。
const DAY_MS = 86_400_000
const NONE = { fireworks: false, lichun: false, midautumn: false, christmas: false }

// Intl/ICU 在朔时贴近午夜的年份偏一天；按官方历法（紫金山/HKO）修正正月初一。
const LUNAR_CORRECTIONS = {
  '2027': { chineseNewYear: '2027-02-06' },
  '2030': { chineseNewYear: '2030-02-03' },
}

function correctedLunarDate(local, today) {
  const entry = LUNAR_CORRECTIONS[String(local.y)]
  if (!entry?.chineseNewYear) return null
  const [cy, cm, cd] = entry.chineseNewYear.split('-').map(Number)
  const diff = Math.round((Date.UTC(local.y, local.m - 1, local.d) - Date.UTC(cy, cm - 1, cd)) / DAY_MS)
  if (diff === -1) {
    return { month: 12, day: !today.leap && today.month === 12 ? today.day : 30, leap: false, chuxi: true }
  }
  if (diff >= 0 && (diff < 29 || (diff === 29 && !today.leap && today.month === 1))) {
    return { month: 1, day: diff + 1, leap: false, chuxi: false }
  }
  // 该年除夕已由官方正月初一唯一确定，其余日期沿用 Intl 但不再把偏差前一日误判为除夕。
  return { ...today, chuxi: false }
}

const MONTH_NAMES = {
  正: 1, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6,
  七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 冬: 11, 十二: 12, 腊: 12, 臘: 12,
}
const CN_DIGITS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

// 延时摄影每帧都会调用 skyAt，按时区缓存 formatter 并按当地日期缓存农历结果。
let cachedCtor = null
const gregorianFormatters = new Map()
const chineseFormatters = new Map()
const lunarCache = new Map()

function ensureCache() {
  const ctor = globalThis.Intl?.DateTimeFormat
  if (ctor === cachedCtor) return
  gregorianFormatters.clear()
  chineseFormatters.clear()
  lunarCache.clear()
  cachedCtor = ctor
}

function parseChineseDay(text) {
  if (text === '十' || text === '初十') return 10
  if (text === '二十' || text === '廿') return 20
  if (text === '三十' || text === '卅') return 30
  if (text.startsWith('初') && text.length === 2) return CN_DIGITS[text[1]] ?? null
  if (text.startsWith('十') && text.length === 2) {
    const ones = CN_DIGITS[text[1]]
    return ones >= 1 && ones <= 9 ? 10 + ones : null
  }
  if ((text.startsWith('廿') || text.startsWith('二十')) && text.length <= 3) {
    const rest = text.startsWith('二十') ? text.slice(2) : text.slice(1)
    const ones = CN_DIGITS[rest]
    return ones >= 1 && ones <= 9 ? 20 + ones : null
  }
  return null
}

// 兼容不同 JS 引擎（数字、"正月"、"闰六月"、"6bis" 等）的 formatToParts 输出。
export function parseLunarParts(parts) {
  if (!Array.isArray(parts)) return null
  const rawMonth = parts.find((p) => p.type === 'month')?.value
  const rawDay = parts.find((p) => p.type === 'day')?.value
  if (rawMonth == null || rawDay == null) return null

  const mStr = String(rawMonth).trim()
  const leap = /[闰閏]|bis$|L$/i.test(mStr)
  const mClean = mStr
    .replace(/[闰閏月\s]/g, '')
    .replace(/bis$/i, '')
    .replace(/L$/i, '')
    .replace(/^M/i, '')
  const month = /^\d+$/.test(mClean) ? Number(mClean) : MONTH_NAMES[mClean]
  if (!Number.isInteger(month) || month < 1 || month > 12) return null

  const dClean = String(rawDay).trim().replace(/[日\s]/g, '')
  const day = /^\d+$/.test(dClean) ? Number(dClean) : parseChineseDay(dClean)
  if (!Number.isInteger(day) || day < 1 || day > 30) return null

  return { month, day, leap }
}

function localDateParts(date, timeZone) {
  let fmt = gregorianFormatters.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    })
    gregorianFormatters.set(timeZone, fmt)
  }
  const parts = fmt.formatToParts(date)
  const y = Number(parts.find((p) => p.type === 'year')?.value)
  const m = Number(parts.find((p) => p.type === 'month')?.value)
  const d = Number(parts.find((p) => p.type === 'day')?.value)
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null
  return { y, m, d, key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` }
}

function lunarFormatter(timeZone) {
  if (chineseFormatters.has(timeZone)) return chineseFormatters.get(timeZone)
  const candidate = new Intl.DateTimeFormat('zh-u-ca-chinese', {
    timeZone, month: 'numeric', day: 'numeric',
  })
  const fmt = candidate.resolvedOptions?.().calendar === 'chinese' ? candidate : null
  chineseFormatters.set(timeZone, fmt)
  return fmt
}

export function lunarDate(date, timeZone = 'Asia/Shanghai') {
  if (!(date instanceof Date) || !Number.isFinite(+date)) return null
  try {
    ensureCache()
    return readLunarDate(date, timeZone)
  } catch {
    return null
  }
}

function readLunarDate(date, timeZone) {
  const local = localDateParts(date, timeZone)
  if (!local) return null
  const cacheKey = `${timeZone}|${local.key}`
  if (lunarCache.has(cacheKey)) return lunarCache.get(cacheKey)

  const fmt = lunarFormatter(timeZone)
  if (!fmt) return null
  const today = parseLunarParts(fmt.formatToParts(date))
  if (!today) return null

  const corrected = correctedLunarDate(local, today)
  let result
  if (corrected) {
    result = corrected
  } else {
    // 除夕不一定是腊月三十（如 2025–2029 不少年份腊月仅 29 天），按次日是否为正月初一判断。
    let chuxi = false
    if (!today.leap && today.month === 12 && today.day >= 28) {
      const nextCal = new Date(Date.UTC(local.y, local.m - 1, local.d + 1))
      const nextY = nextCal.getUTCFullYear()
      const nextM = nextCal.getUTCMonth() + 1
      const nextD = nextCal.getUTCDate()
      let nextDate = new Date(+date + DAY_MS)
      const np = localDateParts(nextDate, timeZone)
      if (!np || np.y !== nextY || np.m !== nextM || np.d !== nextD) {
        const sameDay = np && np.y === local.y && np.m === local.m && np.d === local.d
        nextDate = new Date(+date + (sameDay ? 30 : 18) * 3_600_000)
      }
      const tomorrow = parseLunarParts(fmt.formatToParts(nextDate))
      chuxi = Boolean(tomorrow && !tomorrow.leap && tomorrow.month === 1 && tomorrow.day === 1)
    }
    result = { ...today, chuxi }
  }

  if (lunarCache.size >= 512) lunarCache.clear()
  lunarCache.set(cacheKey, result)
  return result
}

// 低精度太阳视黄经（Meeus 简化式，度，0–360）：315° 为立春，330° 为雨水。
export function solarLongitude(date) {
  const n = +date / DAY_MS + 2440587.5 - 2451545.0
  const L = 280.460 + 0.9856474 * n
  const g = (357.528 + 0.9856003 * n) * Math.PI / 180
  const omega = (125.04 - 0.05295 * n) * Math.PI / 180
  const lambda = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g) - 0.00569 - 0.00478 * Math.sin(omega)
  return ((lambda % 360) + 360) % 360
}

const isSpring = (l) => Boolean(l && (l.chuxi || (!l.leap && l.month === 1 && l.day >= 1 && l.day <= 15)))
const isMidAutumn = (l) => Boolean(l && !l.leap && l.month === 8 && l.day === 15)

export function festivalAt(date, timeZone = 'Asia/Shanghai') {
  if (!(date instanceof Date) || !Number.isFinite(+date)) return { ...NONE }
  try {
    ensureCache()
    // 圣诞按当地公历零点切换，即使引擎回退到公历也能判断。
    const local = localDateParts(date, timeZone)
    if (!local) return { ...NONE }
    const christmas = local.m === 12 && (local.d === 24 || local.d === 25)
    // 烟花与中秋按"夜晚所属日期"（当前时刻 - 12h）判断，让除夕夜与十五夜延续到次日天亮。
    const night = readLunarDate(new Date(+date - 12 * 3_600_000), timeZone)
    if (!night) return { ...NONE, christmas }
    const lon = solarLongitude(date)
    return {
      fireworks: isSpring(night),
      lichun: lon >= 315 && lon < 330,
      midautumn: isMidAutumn(night),
      christmas,
    }
  } catch {
    return { ...NONE }
  }
}

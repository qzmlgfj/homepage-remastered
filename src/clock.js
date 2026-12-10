// 在所选位置的当地日期上设置时钟，而不是使用运行设备的时区。
export function timeOnDate(date, value, timezone) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
  const parts = (d) => Object.fromEntries(formatter.formatToParts(d).map(({ type, value }) => [type, value]))
  const day = parts(date)
  const [hour, minute] = value.split(':').map(Number)
  const target = Date.UTC(+day.year, +day.month - 1, +day.day, hour, minute)
  let result = target
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(result))
    const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
    result += target - local
  }
  return new Date(result)
}

export function minuteLabel(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

// 解析 ?d=YYYY-MM-DD&t=HH:MM 预览参数（按北京时间）；非法字段各自忽略。
export function initialTime(search, now = new Date()) {
  const params = new URLSearchParams(search)
  const dm = params.get('d')?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  let validDate = null
  if (dm) {
    const y = +dm[1], m = +dm[2], d = +dm[3]
    const probe = new Date(0)
    probe.setUTCFullYear(y, m - 1, d)
    probe.setUTCHours(0, 0, 0, 0)
    if (y >= 100 && probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
      validDate = [y, m, d]
    }
  }
  const tm = params.get('t')?.match(/^(\d{1,2}):(\d{2})$/)
  const validTime = tm && +tm[1] <= 23 && +tm[2] <= 59 ? [+tm[1], +tm[2]] : null
  if (!validDate && !validTime) return null

  const bj = new Date(+now + 8 * 3_600_000)
  const [ty, tm2, td] = validDate ?? [bj.getUTCFullYear(), bj.getUTCMonth() + 1, bj.getUTCDate()]
  const [th, tmi, ts, tms] = validTime
    ? [validTime[0], validTime[1], 0, 0]
    : [bj.getUTCHours(), bj.getUTCMinutes(), bj.getUTCSeconds(), bj.getUTCMilliseconds()]
  return new Date(Date.UTC(ty, tm2 - 1, td, th - 8, tmi, ts, tms))
}

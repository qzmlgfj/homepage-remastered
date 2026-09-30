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

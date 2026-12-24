import { test } from 'node:test'
import assert from 'node:assert/strict'
import { festivalAt, lunarDate, parseLunarParts, solarLongitude } from '../src/calendar.js'
import { initialTime } from '../src/clock.js'
import { LOCATION, skyAt } from '../src/sky.js'

const bj = (iso) => new Date(`${iso}+08:00`)

test('2026 Spring Festival: 2/16 (腊月廿九) Chuxi through 3/3 (正月十五) Yuanxiao', () => {
  // 2026-02-16 为除夕（腊月廿九，次日正月初一）；前一天无烟花
  const feb15 = lunarDate(bj('2026-02-15T21:00:00'))
  assert.deepEqual(feb15, { month: 12, day: 28, leap: false, chuxi: false })
  assert.deepEqual(festivalAt(bj('2026-02-15T21:00:00')), {
    fireworks: false, lichun: true, midautumn: false, christmas: false,
  })

  const chuxiDay = festivalAt(bj('2026-02-16T11:00:00'))
  assert.deepEqual(lunarDate(bj('2026-02-16T11:00:00')), { month: 12, day: 29, leap: false, chuxi: true })
  assert.equal(chuxiDay.fireworks, false)

  const chuxiNight = festivalAt(bj('2026-02-16T21:00:00'))
  assert.equal(chuxiNight.fireworks, true)

  const chuxiLate = festivalAt(bj('2026-02-17T02:00:00'))
  assert.equal(chuxiLate.fireworks, true)

  // 元宵夜 23:00 与次日 02:00（夜晚所属日期仍是十五）均有烟花，十六夜无
  const yxNight = festivalAt(bj('2026-03-03T23:00:00'))
  assert.equal(yxNight.fireworks, true)

  const yxAfterMidnight = festivalAt(bj('2026-03-04T02:00:00'))
  assert.equal(yxAfterMidnight.fireworks, true)

  const day16Night = festivalAt(bj('2026-03-04T21:00:00'))
  assert.equal(day16Night.fireworks, false)
})

test('2027 official Spring Festival correction: 2/5 Chuxi, 2/6 CNY, 2/20 Yuanxiao', () => {
  // 2027 官方正月初一为 2027-02-06（除夕 2027-02-05，正月十五元宵 = 初一 + 14 天 = 2027-02-20，正月十六普通夜 2027-02-21）。
  assert.deepEqual(lunarDate(bj('2027-02-04T21:00:00')), { month: 12, day: 28, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-04T21:00:00')).fireworks, false)

  // 2027-02-05 除夕：白天无星光不放烟花，夜里放烟花
  assert.deepEqual(lunarDate(bj('2027-02-05T11:00:00')), { month: 12, day: 29, leap: false, chuxi: true })
  assert.equal(festivalAt(bj('2027-02-05T11:00:00')).fireworks, false)
  assert.equal(skyAt(bj('2027-02-05T12:00:00'), LOCATION, 'winter').stars, 0)

  const f2027ChuxiNight = festivalAt(bj('2027-02-05T21:00:00'))
  assert.equal(f2027ChuxiNight.fireworks, true)
  assert.equal(f2027ChuxiNight.lichun, true)

  // 2027-02-06 初一：夜有烟花
  assert.deepEqual(lunarDate(bj('2027-02-06T12:00:00')), { month: 1, day: 1, leap: false, chuxi: false })
  assert.equal(skyAt(bj('2027-02-06T12:00:00'), LOCATION, 'winter').stars, 0)

  const f2027CnyNight = festivalAt(bj('2027-02-06T21:00:00'))
  assert.equal(f2027CnyNight.fireworks, true)
  assert.equal(f2027CnyNight.lichun, true)

  // 2027-02-10 初五白天：有立春花，白天无星光故不放烟花
  assert.deepEqual(lunarDate(bj('2027-02-10T12:00:00')), { month: 1, day: 5, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-10T12:00:00')).lichun, true)
  assert.equal(skyAt(bj('2027-02-10T12:00:00'), LOCATION, 'winter').stars, 0)

  // 2027-02-19 正月十四夜、2027-02-20 正月十五元宵夜有烟花，2027-02-21 正月十六普通夜无烟花
  assert.deepEqual(lunarDate(bj('2027-02-19T21:00:00')), { month: 1, day: 14, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-19T21:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2027-02-20T21:00:00')), { month: 1, day: 15, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-20T21:00:00')).fireworks, true)
  assert.equal(festivalAt(bj('2027-02-21T02:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2027-02-21T21:00:00')), { month: 1, day: 16, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-21T21:00:00')).fireworks, false)

  // 正月大月 30 天末（3/7）与二月初一（3/8）衔接正确
  assert.deepEqual(lunarDate(bj('2027-03-07T12:00:00')), { month: 1, day: 30, leap: false, chuxi: false })
  assert.deepEqual(lunarDate(bj('2027-03-08T12:00:00')), { month: 2, day: 1, leap: false, chuxi: false })
})

test('2030 official Spring Festival correction: 2/2 Chuxi, 2/3 CNY, 2/17 Yuanxiao', () => {
  // 2030 官方正月初一为 2030-02-03，除夕 2030-02-02（腊月三十），元宵 2030-02-17；2/1 不应被误判为除夕
  assert.deepEqual(lunarDate(bj('2030-02-01T21:00:00')), { month: 12, day: 29, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2030-02-01T21:00:00')).fireworks, false)

  assert.deepEqual(lunarDate(bj('2030-02-02T21:00:00')), { month: 12, day: 30, leap: false, chuxi: true })
  assert.equal(festivalAt(bj('2030-02-02T21:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2030-02-03T21:00:00')), { month: 1, day: 1, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2030-02-03T21:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2030-02-17T21:00:00')), { month: 1, day: 15, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2030-02-17T21:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2030-02-18T21:00:00')), { month: 1, day: 16, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2030-02-18T21:00:00')).fireworks, false)

  assert.deepEqual(lunarDate(bj('2030-03-04T12:00:00')), { month: 2, day: 1, leap: false, chuxi: false })
})

test('Mid-Autumn Festival in 2026 and 2027 follows night-belonging lunar day', () => {
  assert.equal(festivalAt(bj('2026-09-25T02:00:00')).midautumn, false)
  assert.equal(festivalAt(bj('2026-09-25T21:00:00')).midautumn, true)
  assert.equal(festivalAt(bj('2026-09-26T02:00:00')).midautumn, true)
  assert.equal(festivalAt(bj('2026-09-26T21:00:00')).midautumn, false)

  assert.equal(festivalAt(bj('2027-09-15T21:00:00')).midautumn, true)
  assert.equal(festivalAt(bj('2027-09-16T02:00:00')).midautumn, true)
  assert.equal(festivalAt(bj('2027-09-16T21:00:00')).midautumn, false)
})

test('Lichun solar longitude window [315, 330) holds for 2026 and 2027', () => {
  assert(solarLongitude(bj('2026-02-03T12:00:00')) < 315)
  assert.equal(festivalAt(bj('2026-02-03T12:00:00')).lichun, false)
  assert(solarLongitude(bj('2026-02-04T12:00:00')) >= 315)
  assert.equal(festivalAt(bj('2026-02-04T12:00:00')).lichun, true)
  assert.equal(festivalAt(bj('2026-02-18T12:00:00')).lichun, true)
  assert(solarLongitude(bj('2026-02-19T12:00:00')) >= 330)
  assert.equal(festivalAt(bj('2026-02-19T12:00:00')).lichun, false)

  assert.equal(festivalAt(bj('2027-02-03T12:00:00')).lichun, false)
  assert.equal(festivalAt(bj('2027-02-04T12:00:00')).lichun, true)
  assert.equal(festivalAt(bj('2027-02-06T21:00:00')).lichun, true)
  assert.equal(festivalAt(bj('2027-02-19T12:00:00')).lichun, false)
})

test('leap months are detected and excluded from normal festival dates', () => {
  assert.deepEqual(lunarDate(bj('2025-07-25T12:00:00')), { month: 6, day: 1, leap: true, chuxi: false })
  const s = festivalAt(bj('2025-07-25T21:00:00'))
  assert.deepEqual(s, { fireworks: false, lichun: false, midautumn: false, christmas: false })
})

test('skyAt exposes festival flags independent of southern hemisphere latitude or manual season', () => {
  const sydney = { name: 'Sydney', lat: -33.87, lng: 151.21, timezone: 'Australia/Sydney' }
  const sky = skyAt(new Date('2026-02-16T22:00:00+11:00'), sydney, 'summer')
  assert.deepEqual(sky.festival, { fireworks: true, lichun: true, midautumn: false, christmas: false })

  const normal = skyAt(bj('2026-12-10T21:00:00'), LOCATION, 'spring')
  assert.deepEqual(normal.festival, { fireworks: false, lichun: false, midautumn: false, christmas: false })
})

test('Christmas starts and ends at local midnight, including daytime and both nights', () => {
  for (const [day, expected] of [[23, false], [24, true], [25, true], [26, false]]) {
    for (const time of ['00:00:00', '12:00:00', '21:00:00', '23:59:59']) {
      const date = bj(`2026-12-${day}T${time}`)
      assert.deepEqual(festivalAt(date), { fireworks: false, lichun: false, midautumn: false, christmas: expected })
    }
  }
})

test('Christmas uses the selected timezone regardless of hemisphere and season override', () => {
  const sydney = { name: 'Sydney', lat: -33.87, lng: 151.21, timezone: 'Australia/Sydney' }
  for (const [iso, expected] of [['2026-12-23T13:00:00Z', true], ['2026-12-25T13:00:00Z', false]]) {
    const date = new Date(iso)
    assert.equal(festivalAt(date, 'Asia/Shanghai').christmas, !expected)
    for (const season of [undefined, 'winter', 'summer']) {
      assert.equal(skyAt(date, sydney, season).festival.christmas, expected)
    }
  }
  assert.equal(festivalAt(bj('2026-12-24T11:00:00'), 'America/New_York').christmas, false)
  assert.equal(festivalAt(bj('2026-12-26T11:00:00'), 'America/New_York').christmas, true)
})

test('parseLunarParts handles numeric, Chinese, and leap formats across engines', () => {
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '12' }, { type: 'day', value: '29' }]), {
    month: 12, day: 29, leap: false,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '正月' }, { type: 'day', value: '初一' }]), {
    month: 1, day: 1, leap: false,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '腊月' }, { type: 'day', value: '廿九' }]), {
    month: 12, day: 29, leap: false,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '冬月' }, { type: 'day', value: '三十' }]), {
    month: 11, day: 30, leap: false,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '闰6' }, { type: 'day', value: '15' }]), {
    month: 6, day: 15, leap: true,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '閏六月' }, { type: 'day', value: '十五' }]), {
    month: 6, day: 15, leap: true,
  })
  assert.deepEqual(parseLunarParts([{ type: 'month', value: '6bis' }, { type: 'day', value: '1' }]), {
    month: 6, day: 1, leap: true,
  })
  assert.equal(parseLunarParts([{ type: 'month', value: '13' }, { type: 'day', value: '1' }]), null)
  assert.equal(parseLunarParts([{ type: 'month', value: '正月' }]), null)
})

test('Intl unavailable or throwing disables all festival flags silently, and formatters/results are cached', () => {
  const Original = Intl.DateTimeFormat
  try {
    let calls = 0
    Intl.DateTimeFormat = function (...args) {
      calls++
      return new Original(...args)
    }
    const d = bj('2026-02-16T21:00:00')
    festivalAt(d, 'Asia/Shanghai')
    const afterFirst = calls
    for (let i = 0; i < 10; i++) festivalAt(new Date(+d + i * 60_000), 'Asia/Shanghai')
    assert.equal(calls, afterFirst, 'expected cached formatters and lunar day results')

    // 模拟 Intl 不支持 chinese历法（回落成公历）
    Intl.DateTimeFormat = function (_, options) {
      return new Original('en-GB', options)
    }
    const eve = bj('2026-12-24T21:00:00')
    const none = { fireworks: false, lichun: false, midautumn: false, christmas: false }
    assert.deepEqual(festivalAt(eve), { ...none, christmas: true })
    assert.deepEqual(festivalAt(new Date(NaN)), none)
    assert.deepEqual(festivalAt(eve, 'Invalid/Zone'), none)
    assert.deepEqual(festivalAt(bj('2026-02-16T21:00:00')), {
      fireworks: false, lichun: false, midautumn: false, christmas: false,
    })
    assert.deepEqual(festivalAt(bj('2027-02-06T21:00:00')), {
      fireworks: false, lichun: false, midautumn: false, christmas: false,
    })

    // 即使只有农历 formatter 抛错，也应安全关闭所有开关。
    Intl.DateTimeFormat = function (locale, options) {
      if (locale === 'zh-u-ca-chinese') throw new RangeError('unsupported calendar')
      return new Original(locale, options)
    }
    assert.deepEqual(festivalAt(eve), none)

    // 模拟 Intl 抛错
    Intl.DateTimeFormat = function () {
      throw new RangeError('unsupported calendar')
    }
    assert.deepEqual(festivalAt(eve), none)
    assert.deepEqual(festivalAt(bj('2026-02-16T21:00:00')), {
      fireworks: false, lichun: false, midautumn: false, christmas: false,
    })
    assert.deepEqual(festivalAt(bj('2027-02-06T21:00:00')), {
      fireworks: false, lichun: false, midautumn: false, christmas: false,
    })
  } finally {
    Intl.DateTimeFormat = Original
  }
})

test('initialTime parses ?d=YYYY-MM-DD and ?t=HH:MM in Beijing time and ignores invalid inputs', () => {
  const refNow = new Date('2026-06-15T14:25:30.500Z') // 北京时间 2026-06-15 22:25:30.500

  assert.equal(initialTime('', refNow), null)
  assert.equal(initialTime('?season=winter', refNow), null)
  assert.equal(initialTime('?d=2027-02-06&t=21:00', refNow)?.toISOString(), '2027-02-06T13:00:00.000Z')
  assert.equal(initialTime('?d=2027-02-06', refNow)?.toISOString(), '2027-02-06T14:25:30.500Z')
  assert.equal(initialTime('?t=21:00', refNow)?.toISOString(), '2026-06-15T13:00:00.000Z')
  assert.equal(initialTime('?t=9:05', refNow)?.toISOString(), '2026-06-15T01:05:00.000Z')

  // 非法日期或时间会被忽略，仅保留合法部分；都非法时返回 null
  assert.equal(initialTime('?d=2026-02-29', refNow), null)
  assert.equal(initialTime('?d=2026-02-30&t=21:00', refNow)?.toISOString(), '2026-06-15T13:00:00.000Z')
  assert.equal(initialTime('?d=2027-02-06&t=25:00', refNow)?.toISOString(), '2027-02-06T14:25:30.500Z')
  assert.equal(initialTime('?d=bad&t=12:99', refNow), null)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { festivalAt, lunarDate, parseLunarParts, solarLongitude } from '../src/calendar.js'
import { initialTime } from '../src/clock.js'
import { LOCATION, skyAt } from '../src/sky.js'

const bj = (iso) => new Date(`${iso}+08:00`)

test('2026 Spring Festival: 2/16 (腊月廿九) Chuxi through 3/3 (正月十五) Yuanxiao', () => {
  // 2026-02-16 为除夕（腊月廿九，次日正月初一）；前一天无灯笼和烟花
  const feb15 = lunarDate(bj('2026-02-15T21:00:00'))
  assert.deepEqual(feb15, { month: 12, day: 28, leap: false, chuxi: false })
  assert.deepEqual(festivalAt(bj('2026-02-15T21:00:00')), {
    lanterns: false, fireworks: false, lichun: true, midautumn: false,
  })

  const chuxiDay = festivalAt(bj('2026-02-16T11:00:00'))
  assert.deepEqual(lunarDate(bj('2026-02-16T11:00:00')), { month: 12, day: 29, leap: false, chuxi: true })
  assert.equal(chuxiDay.lanterns, true)
  assert.equal(chuxiDay.fireworks, false)

  const chuxiNight = festivalAt(bj('2026-02-16T21:00:00'))
  assert.equal(chuxiNight.lanterns, true)
  assert.equal(chuxiNight.fireworks, true)

  const chuxiLate = festivalAt(bj('2026-02-17T02:00:00'))
  assert.equal(chuxiLate.lanterns, true)
  assert.equal(chuxiLate.fireworks, true)

  // 元宵夜 23:00 与次日 02:00（夜晚所属日期仍是十五）均有烟花，十六夜无
  const yxNight = festivalAt(bj('2026-03-03T23:00:00'))
  assert.equal(yxNight.lanterns, true)
  assert.equal(yxNight.fireworks, true)

  const yxAfterMidnight = festivalAt(bj('2026-03-04T02:00:00'))
  assert.equal(yxAfterMidnight.lanterns, false)
  assert.equal(yxAfterMidnight.fireworks, true)

  const day16Night = festivalAt(bj('2026-03-04T21:00:00'))
  assert.equal(day16Night.lanterns, false)
  assert.equal(day16Night.fireworks, false)
})

test('2027 lunar dates match actual Intl Chinese calendar output (2/6 Chuxi, 2/21 Yuanxiao)', () => {
  // 实测 Node/Chrome ICU：2027-02-05 为腊月廿九，2027-02-06 为腊月三十（次日正月初一），2027-02-21 为正月十五
  assert.deepEqual(lunarDate(bj('2027-02-05T21:00:00')), { month: 12, day: 29, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-05T21:00:00')).lanterns, false)

  assert.deepEqual(lunarDate(bj('2027-02-06T21:00:00')), { month: 12, day: 30, leap: false, chuxi: true })
  const f2027Chuxi = festivalAt(bj('2027-02-06T21:00:00'))
  assert.equal(f2027Chuxi.lanterns, true)
  assert.equal(f2027Chuxi.fireworks, true)
  assert.equal(f2027Chuxi.lichun, true)

  assert.deepEqual(lunarDate(bj('2027-02-20T21:00:00')), { month: 1, day: 14, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-20T21:00:00')).lanterns, true)
  assert.equal(festivalAt(bj('2027-02-20T21:00:00')).fireworks, true)

  assert.deepEqual(lunarDate(bj('2027-02-21T23:00:00')), { month: 1, day: 15, leap: false, chuxi: false })
  assert.equal(festivalAt(bj('2027-02-21T23:00:00')).fireworks, true)
  assert.equal(festivalAt(bj('2027-02-22T02:00:00')).lanterns, false)
  assert.equal(festivalAt(bj('2027-02-22T02:00:00')).fireworks, true)
  assert.equal(festivalAt(bj('2027-02-22T21:00:00')).fireworks, false)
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
  assert.deepEqual(s, { lanterns: false, fireworks: false, lichun: false, midautumn: false })
})

test('skyAt exposes festival flags independent of southern hemisphere latitude or manual season', () => {
  const sydney = { name: 'Sydney', lat: -33.87, lng: 151.21, timezone: 'Australia/Sydney' }
  const sky = skyAt(new Date('2026-02-16T22:00:00+11:00'), sydney, 'summer')
  assert.deepEqual(sky.festival, { lanterns: true, fireworks: true, lichun: true, midautumn: false })

  const normal = skyAt(bj('2026-12-10T21:00:00'), LOCATION, 'spring')
  assert.deepEqual(normal.festival, { lanterns: false, fireworks: false, lichun: false, midautumn: false })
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
    Intl.DateTimeFormat = function () {
      return {
        resolvedOptions: () => ({ calendar: 'gregory' }),
        formatToParts: () => [{ type: 'year', value: '2026' }, { type: 'month', value: '02' }, { type: 'day', value: '16' }],
      }
    }
    assert.deepEqual(festivalAt(bj('2026-02-16T21:00:00')), {
      lanterns: false, fireworks: false, lichun: false, midautumn: false,
    })

    // 模拟 Intl 抛错
    Intl.DateTimeFormat = function () {
      throw new RangeError('unsupported calendar')
    }
    assert.deepEqual(festivalAt(bj('2026-02-16T21:00:00')), {
      lanterns: false, fireworks: false, lichun: false, midautumn: false,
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

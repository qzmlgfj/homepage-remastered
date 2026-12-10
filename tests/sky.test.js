import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOCATION, beltWeights, skyAt } from '../src/sky.js'

const isRgb = (c) => Array.isArray(c) && c.length === 3 && c.every((v) => Number.isFinite(v) && v >= 0 && v <= 255)

test('Belt of Venus is 0 at noon and deep night, and peaks near twilight', () => {
  const noon = skyAt(new Date('2026-12-10T12:00:00+08:00'), LOCATION, 'winter')
  const night = skyAt(new Date('2026-12-10T01:00:00+08:00'), LOCATION, 'winter')
  const sunset = skyAt(new Date('2026-12-10T17:00:00+08:00'), LOCATION, 'winter')
  const sunrise = skyAt(new Date('2026-12-10T07:12:00+08:00'), LOCATION, 'winter')

  assert.equal(noon.belt, 0)
  assert.equal(night.belt, 0)
  assert(sunset.alt > -4 && sunset.alt < 0, `expected sunset alt in (-4, 0), got ${sunset.alt}`)
  assert.equal(sunset.belt, 1)
  assert.equal(sunset.morning, false)
  assert(sunrise.alt > -4 && sunrise.alt < 0, `expected sunrise alt in (-4, 0), got ${sunrise.alt}`)
  assert.equal(sunrise.belt, 1)
  assert.equal(sunrise.morning, true)
  assert(isRgb(sunset.beltColor) && isRgb(sunset.shadowColor))
})

test('Belt of Venus fades smoothly across both twilight boundaries and stays deterministic', () => {
  const lateDusk = skyAt(new Date('2026-12-10T17:20:00+08:00'), LOCATION, 'winter')
  const midDusk = skyAt(new Date('2026-12-10T17:15:00+08:00'), LOCATION, 'winter')
  const peakDusk = skyAt(new Date('2026-12-10T17:00:00+08:00'), LOCATION, 'winter')
  const beforeSet = skyAt(new Date('2026-12-10T16:45:00+08:00'), LOCATION, 'winter')
  const afternoon = skyAt(new Date('2026-12-10T16:30:00+08:00'), LOCATION, 'winter')

  assert(lateDusk.belt > 0 && lateDusk.belt < midDusk.belt && midDusk.belt < peakDusk.belt)
  assert(beforeSet.belt > 0 && beforeSet.belt < peakDusk.belt)
  assert.equal(afternoon.belt, 0)

  const again = skyAt(new Date('2026-12-10T17:15:00+08:00'), LOCATION, 'winter')
  assert.deepEqual(again.belt, midDusk.belt)
  assert.deepEqual(again.beltColor, midDusk.beltColor)
  assert.deepEqual(again.shadowColor, midDusk.shadowColor)
  assert.equal(again.dark, midDusk.dark)
})

test('beltWeights concentrates on the anti-solar side and stacks belt above shadow', () => {
  const dusk = skyAt(new Date('2026-12-10T17:15:00+08:00'), LOCATION, 'winter')
  const dawn = skyAt(new Date('2026-12-10T07:05:00+08:00'), LOCATION, 'winter')

  const [duskLeftBelt] = beltWeights(.05, .75, dusk)
  const [duskRightBelt, duskRightShadow] = beltWeights(.95, .75, dusk)
  assert(duskLeftBelt > .2)
  assert.equal(duskRightBelt, 0)
  assert.equal(duskRightShadow, 0)

  const [dawnLeftBelt, dawnLeftShadow] = beltWeights(.05, .75, dawn)
  const [dawnRightBelt] = beltWeights(.95, .75, dawn)
  assert.equal(dawnLeftBelt, 0)
  assert.equal(dawnLeftShadow, 0)
  assert(dawnRightBelt > .2)

  // 光带中轴高于地影，且画面上半部不受影响。
  const [beltAtPeak, shadowAtPeak] = beltWeights(.05, .75, dusk)
  const [beltNearHorizon, shadowNearHorizon] = beltWeights(.05, .95, dusk)
  assert(beltAtPeak > shadowAtPeak)
  assert(shadowNearHorizon > beltNearHorizon)
  assert.deepEqual(beltWeights(.05, .3, dusk), [0, 0])

  const noon = skyAt(new Date('2026-12-10T12:00:00+08:00'), LOCATION, 'winter')
  assert.deepEqual(beltWeights(.05, .8, noon), [0, 0])
})

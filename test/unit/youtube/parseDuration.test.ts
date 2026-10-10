import { describe, expect, it } from 'vitest'
import { parseDuration } from '../../../src/youtube/parseDuration.ts'

const expectFailure = (durationIso: string): void => {
  const result = parseDuration(durationIso)

  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.message).toMatch(/\S/)
  }
}

describe('parseDuration', () => {
  it.each([
    { durationIso: 'PT1H2M3S', duration: 3723 },
    { durationIso: 'P1DT2H3M4S', duration: 93784 },
    { durationIso: 'P1D', duration: 86400 },
    { durationIso: 'PT1H', duration: 3600 },
    { durationIso: 'PT1M', duration: 60 },
    { durationIso: 'PT1S', duration: 1 },
    { durationIso: 'PT1H3S', duration: 3603 },
    { durationIso: 'P1DT3S', duration: 86403 },
    { durationIso: 'PT90M', duration: 5400 },
    { durationIso: 'PT90S', duration: 90 },
    { durationIso: 'PT25H', duration: 90000 },
    { durationIso: 'PT0S', duration: 0 },
    { durationIso: 'P0D', duration: 0 },
    { durationIso: 'P0DT0H0M0S', duration: 0 },
  ])('converts $durationIso to $duration seconds', ({ durationIso, duration }) => {
    const result = parseDuration(durationIso)

    expect(result).toEqual({ ok: true, duration })
  })

  it.each(['PT9007199254740991S', 'PT150119987579016M31S'])(
    'accepts a total of Number.MAX_SAFE_INTEGER seconds: %s',
    (durationIso) => {
      const result = parseDuration(durationIso)

      expect(result).toEqual({ ok: true, duration: Number.MAX_SAFE_INTEGER })
    },
  )

  it.each(['', 'P', 'PT', 'P1DT', 'P1H', 'P1D2H', 'PT1', '1H', 'PT1M1H', 'PT1S1S', 'PT1Sextra'])(
    'returns a failure result for an invalid duration format: %j',
    expectFailure,
  )

  it.each(['P1Y', 'P1M', 'P1W', 'PT1.5S', 'PT1e3S', 'PT-1S', 'PT+1S', '-PT1S', '+PT1S', 'pt1s'])(
    'returns a failure result for an unsupported duration format: %j',
    expectFailure,
  )

  it.each([' PT1S', 'PT1S ', 'PT 1S', 'PT1 S', 'PT1S\n', 'PT1S\r\n', '\tPT1S'])(
    'returns a failure result for a duration containing whitespace: %j',
    expectFailure,
  )

  it.each(['PT9007199254740992S', 'PT150119987579017M', 'P104249991375D', 'PT150119987579016M32S'])(
    'returns a failure result when the total exceeds Number.MAX_SAFE_INTEGER: %s',
    expectFailure,
  )
})

import { describe, expect, it } from 'vitest'

import { durationSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { durationSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/durationSchema'

const cases = durationSchemaSuite.cases

// Define expected descriptions from the acceptance criteria independently of the production schema.
const invalidFormatMessage =
  'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds'
const outOfRangeMessage = 'Expected total seconds to be a safe integer'

/**
 * This component validates duration itself, so its issue path is always the empty array. The
 * parseVideosResponse tests check the AppError category and path from the response root.
 *
 * @param duration - Candidate duration expected to fail validation.
 * @param message - Expected validation issue message.
 * @returns The reported relative paths and messages.
 * @throws Fails if the duration is accepted or the issue differs.
 */
const expectFailure = (duration: unknown, message: string) => {
  const result = durationSchema.safeParse(duration)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected an invalid duration')
  }

  const details = result.error.issues.map(({ path, message }) => ({ path, message }))
  expect(details).toEqual([{ path: [], message }])
  return details
}

describe('durationSchema', () => {
  // Convert combinations of days, hours, minutes and seconds, including zero, to a total in seconds.
  it.each(
    caseRows(cases.validDuration, {
      hoursMinutesSeconds: { durationIso: 'PT1H2M3S', duration: 3723 },
      daysHoursMinutesSeconds: { durationIso: 'P1DT2H3M4S', duration: 93784 },
      daysOnly: { durationIso: 'P1D', duration: 86400 },
      hoursOnly: { durationIso: 'PT1H', duration: 3600 },
      minutesOnly: { durationIso: 'PT1M', duration: 60 },
      secondsOnly: { durationIso: 'PT1S', duration: 1 },
      hoursAndSeconds: { durationIso: 'PT1H3S', duration: 3603 },
      daysAndSeconds: { durationIso: 'P1DT3S', duration: 86403 },
      minutesAbove59: { durationIso: 'PT90M', duration: 5400 },
      secondsAbove59: { durationIso: 'PT90S', duration: 90 },
      hoursAbove23: { durationIso: 'PT25H', duration: 90000 },
      zeroSeconds: { durationIso: 'PT0S', duration: 0 },
      zeroDays: { durationIso: 'P0D', duration: 0 },
      allZeroUnits: { durationIso: 'P0DT0H0M0S', duration: 0 },
      leadingZeroSeconds: { durationIso: 'PT0001S', duration: 1 },
      leadingZeroDays: { durationIso: 'P01D', duration: 86400 },
    }),
  )('$name', ({ data: { durationIso, duration } }) => {
    const result = durationSchema.safeParse(durationIso)

    // Expect a successful result containing the corresponding total seconds.
    expect(result).toEqual({ success: true, data: duration })
  })

  // Preserve missing input here and test whole-video normalization to null separately.
  it.each(
    caseRows(cases.absentDuration, {
      undefined: undefined,
      null: null,
    }),
  )('$name', ({ data: duration }) => {
    expect(durationSchema.safeParse(duration)).toEqual({ success: true, data: duration })
  })

  // Accept a duration whose total equals the largest safe integer.
  it.each(
    caseRows(cases.maximumSeconds, {
      secondsOnly: 'PT9007199254740991S',
      minutesAndSeconds: 'PT150119987579016M31S',
    }),
  )('$name', ({ data: durationIso }) => {
    const result = durationSchema.safeParse(durationIso)

    // Accept single- and multiple-unit durations that reach the same upper bound.
    expect(result).toEqual({ success: true, data: Number.MAX_SAFE_INTEGER })
  })

  // Report non-string inputs as type errors without implicit conversion.
  it.each(
    caseRows(cases.invalidType, {
      number: { input: 123 },
      boolean: { input: false },
      array: { input: [] },
      object: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    expectFailure(input, 'Expected a string or null')
  })

  // Reject malformed durations with missing, repeated or out-of-order units.
  it.each(
    caseRows(cases.invalidFormat, {
      empty: '',
      periodOnly: 'P',
      timePrefixOnly: 'PT',
      emptyTimeSection: 'P1DT',
      missingTimeSeparator: 'P1H',
      missingSeparatorAfterDays: 'P1D2H',
      missingUnit: 'PT1',
      missingPeriodPrefix: '1H',
      reversedUnits: 'PT1M1H',
      repeatedUnits: 'PT1S1S',
      // Intentionally invalid input with trailing characters.
      // cspell:disable-next-line
      trailingText: 'PT1Sextra',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // Reject unsupported years, months, weeks, fractions, exponents, signs and lowercase units.
  it.each(
    caseRows(cases.unsupportedFormat, {
      years: 'P1Y',
      months: 'P1M',
      weeks: 'P1W',
      fraction: 'PT1.5S',
      exponent: 'PT1e3S',
      negativeUnit: 'PT-1S',
      positiveUnit: 'PT+1S',
      negativeDuration: '-PT1S',
      positiveDuration: '+PT1S',
      lowercase: 'pt1s',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // Reject whitespace, tabs and line breaks before, inside or after a duration.
  it.each(
    caseRows(cases.whitespace, {
      leadingSpace: ' PT1S',
      trailingSpace: 'PT1S ',
      spaceAfterSeparator: 'PT 1S',
      spaceBeforeUnit: 'PT1 S',
      trailingLineFeed: 'PT1S\n',
      trailingCarriageReturnLineFeed: 'PT1S\r\n',
      leadingTab: '\tPT1S',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // Report a range error for a valid format whose total exceeds the safe integer limit.
  it.each(
    caseRows(cases.outOfRange, {
      secondsOverflow: 'PT9007199254740992S',
      minutesOverflow: 'PT150119987579017M',
      daysOverflow: 'P104249991375D',
      combinedOverflow: 'PT150119987579016M32S',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, outOfRangeMessage)
  })
})

describe('durationSchema error details', () => {
  // Distinguish format and range diagnostics and keep input values out of their descriptions.
  it.each(
    caseRows(cases.privateErrorDetails, {
      unsupported: {
        duration: 'private duration value',
        message: invalidFormatMessage,
      },
      aboveSafeLimit: {
        duration: 'PT9007199254740992S',
        message: outOfRangeMessage,
      },
      infiniteSeconds: {
        // Reject syntactically valid durations outside the finite range during range validation.
        duration: 'PT' + '9'.repeat(400) + 'S',
        message: outOfRangeMessage,
      },
      infiniteDays: {
        // A finite day count can overflow to Infinity when multiplied into seconds.
        duration: 'P' + '9'.repeat(304) + 'D',
        message: outOfRangeMessage,
      },
      malformedLargeNumber: {
        // Reject invalid syntax before conversion or range checking even with very large digits.
        // Use expectFailure to require exactly one issue and catch spurious range errors.
        // cspell:disable-next-line
        duration: 'PT' + '9'.repeat(400) + 'Sextra',
        message: invalidFormatMessage,
      },
    }),
  )('$name', ({ data: { duration, message } }) => {
    const details = expectFailure(duration, message)

    expect(JSON.stringify(details)).not.toContain(duration)
  })
})

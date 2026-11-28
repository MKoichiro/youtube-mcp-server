import { describe, expect, it } from 'vitest'

import { statisticCountSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { statisticCountSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/statisticCountSchema'

const cases = statisticCountSchemaSuite.cases

// Define expected descriptions from the acceptance criteria independently of the production schema.
const invalidTypeMessage = 'Expected a string'
const invalidFormatMessage = 'Expected a non-negative decimal integer string'
const outOfRangeMessage = 'Expected a value within the unsigned 64-bit integer range'

/**
 * This component validates the statistic itself, so its issue path is always the empty array. The
 * parseVideosResponse tests cover missing values and paths relative to the whole response.
 *
 * @param count - Candidate statistic count expected to fail validation.
 * @param message - Expected validation issue message.
 * @returns No value.
 * @throws Fails if the count is accepted or the issue differs.
 */
const expectFailure = (count: unknown, message: string) => {
  const result = statisticCountSchema.safeParse(count)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected an invalid statistic count')
  }

  const details = result.error.issues.map(({ path, message }) => ({ path, message }))
  expect(details).toEqual([{ path: [], message }])
}

describe('statisticCountSchema', () => {
  // Return decimal digit strings in the uint64 range unchanged.
  it.each(
    caseRows(cases.validCount, {
      zero: '0',
      ordinary: '12345',
      aboveSafeInteger: '9007199254740993',
      uint64Maximum: '18446744073709551615',
      leadingZeros: '007',
    }),
  )('$name', ({ data: count }) => {
    expect(statisticCountSchema.safeParse(count)).toEqual({ success: true, data: count })
  })

  // Reject digit strings above the uint64 maximum with a range error.
  it.each(
    caseRows(cases.outOfRange, {
      justAboveUint64Maximum: '18446744073709551616',
      veryLongDigits: '9'.repeat(400),
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, outOfRangeMessage)
  })

  // Reject strings containing characters other than decimal digits before passing them to BigInt.
  it.each(
    caseRows(cases.invalidFormat, {
      empty: '',
      negative: '-1',
      positiveSign: '+1',
      fraction: '1.5',
      exponent: '1e3',
      hexadecimal: '0x10',
      leadingSpace: ' 1',
      trailingLineFeed: '1\n',
      fullWidthDigits: '１２',
      malformedLargeNumber: `${'9'.repeat(400)}x`,
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, invalidFormatMessage)
  })

  // Reject non-string input without numeric conversion or missing-value defaults.
  it.each(
    caseRows(cases.invalidType, {
      number: 12,
      bigint: 12n,
      boolean: false,
      null: null,
      undefined: undefined,
      array: ['12'],
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, invalidTypeMessage)
  })
})

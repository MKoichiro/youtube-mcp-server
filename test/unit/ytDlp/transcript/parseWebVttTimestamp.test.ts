import { describe, expect, it } from 'vitest'

import { parseWebVttTimestamp } from '#src/ytDlp/transcript/parseWebVttTimestamp'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseWebVttTimestampSuite } from '#test/cases/unit/ytDlp/transcript/parseWebVttTimestamp'

const cases = parseWebVttTimestampSuite.cases

describe('parseWebVttTimestamp', () => {
  it.each(
    caseRows(cases.valid, {
      zero: { value: '00:00.000', expected: 0 },
      oneMillisecond: { value: '00:00.001', expected: 0.001 },
      withoutHours: { value: '01:02.345', expected: 62.345 },
      fullHours: { value: '01:02:03.004', expected: 3723.004 },
      oneDigitHours: { value: '1:02:03.004', expected: 3723.004 },
      longHours: { value: '123:45:56.789', expected: 445556.789 },
      minuteBoundary: { value: '59:59.999', expected: 3599.999 },
      hourBoundary: { value: '01:00:00.000', expected: 3600 },
      leadingZeroHours: { value: '0001:00:00.000', expected: 3600 },
      exactFraction: { value: '00:01.360', expected: 1.36 },
    }),
  )('$name', ({ data }) => {
    expect(parseWebVttTimestamp(data.value)).toBe(data.expected)
  })

  it.each(
    caseRows(cases.invalidSyntax, {
      empty: '',
      secondsOnly: '01.000',
      oneDigitMinutes: '1:02.003',
      oneDigitSeconds: '01:2.003',
      hourMinuteWidth: '01:1:03.004',
      minuteOverflow: '60:00.000',
      secondOverflow: '00:60.000',
      hourMinuteOverflow: '01:60:00.000',
      missingFraction: '00:01',
      shortFraction: '00:01.00',
      longFraction: '00:01.0000',
      decimalComma: '00:01,500',
      negative: '-01:00.000',
      positiveSign: '+01:00.000',
      exponent: '1e2:00:00.000',
      nonAsciiDigits: '００:０１.０００',
      leadingSpace: ' 00:01.000',
      trailingSpace: '00:01.000 ',
      trailingLineFeed: '00:01.000\n',
      trailingCarriageReturn: '00:01.000\r',
      trailingCrLf: '00:01.000\r\n',
      internalSpace: '00: 01.000',
      cueSettings: '00:01.000 line:90%',
      extraComponent: '00:00:00:00.000',
      trailingCharacter: '00:01.000x',
    }),
  )('$name', ({ data }) => {
    expect(parseWebVttTimestamp(data)).toBeNull()
  })

  it(caseTitle(cases.largeExact), () => {
    const result = parseWebVttTimestamp('2501999792:59:00.990')
    expect(result).toBe(9007199254740.99)
    if (result !== null) {
      expect(Math.round(result * 1000)).toBe(9007199254740990)
    }
  })

  it.each(
    caseRows(cases.precisionLoss, {
      safeInteger: '2501999792:59:00.989',
      maximumSafeInteger: '2501999792:59:00.991',
      beyondSafeInteger: '2501999792:59:00.992',
      overflow: `${'9'.repeat(400)}:00:00.000`,
    }),
  )('$name', ({ data }) => {
    expect(parseWebVttTimestamp(data)).toBeNull()
  })
})

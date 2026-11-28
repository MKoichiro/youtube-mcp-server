import type { CaseSuite } from '#test/cases/types'

/** Check WebVTT timestamp syntax, conversion to seconds and millisecond precision. */
export const parseWebVttTimestampSuite = {
  testFile: 'test/unit/ytDlp/transcript/parseWebVttTimestamp.test.ts',
  cases: {
    valid: {
      id: 'unit.parseWebVttTimestamp.valid',
      title: 'converts a complete WebVTT timestamp to seconds',
      condition: 'The input contains only a timestamp accepted by the WebVTT reading rules.',
      expectedResult: 'Returns the stated nonnegative number of seconds, preserving milliseconds.',
      patterns: {
        zero: { label: 'zero', condition: 'All timestamp components are zero.' },
        oneMillisecond: {
          label: 'one millisecond',
          condition: 'Only the final millisecond digit is nonzero.',
        },
        withoutHours: {
          label: 'hours omitted',
          condition: 'The timestamp contains minutes, seconds, and a fractional second.',
        },
        fullHours: {
          label: 'hours included',
          condition: 'Hours, minutes, seconds, and milliseconds are all nonzero.',
        },
        oneDigitHours: {
          label: 'one digit for hours',
          condition:
            'The hour component contains one digit and two colons separate the components.',
        },
        longHours: {
          label: 'more than two hour digits',
          condition: 'The hour component has three digits.',
        },
        minuteBoundary: {
          label: 'last millisecond before an hour',
          condition: 'The timestamp omits hours and uses the upper minute and second values.',
        },
        hourBoundary: {
          label: 'one complete hour',
          condition: 'The smaller time components are zero.',
        },
        leadingZeroHours: {
          label: 'leading zeros in hours',
          condition: 'The hour component has multiple leading zeros.',
        },
        exactFraction: {
          label: 'fractional second without accumulation error',
          condition: 'The millisecond fraction is added to one whole second.',
        },
      },
    },
    invalidSyntax: {
      id: 'unit.parseWebVttTimestamp.invalidSyntax',
      title: 'rejects malformed or incomplete timestamp input',
      condition: 'The supplied string does not consist of one supported timestamp.',
      expectedResult: 'Returns null without accepting a valid prefix or trimming the input.',
      patterns: {
        empty: { label: 'empty string', condition: 'No characters are supplied.' },
        secondsOnly: {
          label: 'seconds without minutes',
          condition: 'Only seconds and milliseconds are present.',
        },
        oneDigitMinutes: {
          label: 'one minute digit',
          condition: 'Hours are omitted and the minute component has one digit.',
        },
        oneDigitSeconds: {
          label: 'one second digit',
          condition: 'The second component has one digit.',
        },
        hourMinuteWidth: {
          label: 'one minute digit after hours',
          condition: 'The timestamp includes hours but its minute component has one digit.',
        },
        minuteOverflow: {
          label: 'minutes above the range',
          condition: 'Hours are omitted and minutes equal sixty.',
        },
        secondOverflow: {
          label: 'seconds above the range',
          condition: 'Seconds equal sixty.',
        },
        hourMinuteOverflow: {
          label: 'minutes above the range after hours',
          condition: 'Hours are present and minutes equal sixty.',
        },
        missingFraction: {
          label: 'missing fractional part',
          condition: 'The timestamp stops after whole seconds.',
        },
        shortFraction: {
          label: 'short fractional part',
          condition: 'Only two fractional digits are supplied.',
        },
        longFraction: {
          label: 'long fractional part',
          condition: 'Four fractional digits are supplied.',
        },
        decimalComma: {
          label: 'decimal comma',
          condition: 'A comma separates seconds from the fractional part.',
        },
        negative: {
          label: 'negative timestamp',
          condition: 'A minus sign precedes the timestamp.',
        },
        positiveSign: {
          label: 'explicit positive sign',
          condition: 'A plus sign precedes the timestamp.',
        },
        exponent: {
          label: 'exponent in hours',
          condition: 'The hour component uses numeric exponent notation.',
        },
        nonAsciiDigits: {
          label: 'non-ASCII digits',
          condition: 'The components use full-width decimal digits.',
        },
        leadingSpace: {
          label: 'leading space',
          condition: 'A space precedes an otherwise valid timestamp.',
        },
        trailingSpace: {
          label: 'trailing space',
          condition: 'A space follows an otherwise valid timestamp.',
        },
        trailingLineFeed: {
          label: 'trailing line feed',
          condition: 'A line feed follows an otherwise valid timestamp.',
        },
        trailingCarriageReturn: {
          label: 'trailing carriage return',
          condition: 'A carriage return follows an otherwise valid timestamp.',
        },
        trailingCrLf: {
          label: 'trailing CRLF',
          condition: 'A carriage return and line feed follow an otherwise valid timestamp.',
        },
        internalSpace: {
          label: 'space inside timestamp',
          condition: 'A space separates the colon from the second component.',
        },
        cueSettings: {
          label: 'cue settings after timestamp',
          condition: 'A valid timestamp is followed by a cue setting.',
        },
        extraComponent: {
          label: 'extra time component',
          condition: 'An additional colon and time component precede the fractional part.',
        },
        trailingCharacter: {
          label: 'trailing character',
          condition: 'A letter follows an otherwise valid timestamp.',
        },
      },
    },
    largeExact: {
      id: 'unit.parseWebVttTimestamp.largeExact',
      title: 'retains milliseconds near the safe integer limit',
      condition:
        'The millisecond count is one below the largest safe integer and remains recoverable from the returned seconds.',
      expectedResult:
        'Returns the seconds value from which the original millisecond count is recovered.',
    },
    precisionLoss: {
      id: 'unit.parseWebVttTimestamp.precisionLoss',
      title: 'rejects timestamp values whose milliseconds cannot be preserved',
      condition: 'The timestamp has valid syntax but exceeds supported numeric precision.',
      expectedResult: 'Returns null instead of an inaccurate or infinite timestamp.',
      patterns: {
        safeInteger: {
          label: 'safe integer loses a millisecond',
          condition:
            'The millisecond count is a safe integer, but converting it to seconds cannot preserve it.',
        },
        maximumSafeInteger: {
          label: 'largest safe integer',
          condition:
            'The millisecond count is the largest safe integer, but converting it to seconds loses precision.',
        },
        beyondSafeInteger: {
          label: 'one above the safe integer limit',
          condition: 'The millisecond count exceeds the largest safe integer by one.',
        },
        overflow: {
          label: 'numeric overflow',
          condition: 'The hour component has enough digits to overflow the finite number range.',
        },
      },
    },
  },
} as const satisfies CaseSuite

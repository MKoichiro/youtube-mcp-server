import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const durationSchemaSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/durationSchema.test.ts',
  cases: {
    validDuration: {
      id: 'unit.durationSchema.validDuration',
      title: 'converts supported durations to total seconds',
      condition: 'A supported duration uses non-negative integer units.',
      expectedResult: 'Succeeds and returns the expected total seconds.',
      patterns: {
        hoursMinutesSeconds: {
          label: 'hours, minutes, and seconds',
          condition: 'The duration contains hours, minutes, and seconds.',
          expectedResult: 'Succeeds with 3723 seconds.',
        },
        daysHoursMinutesSeconds: {
          label: 'days, hours, minutes, and seconds',
          condition: 'All four supported units are present.',
          expectedResult: 'Succeeds with 93784 seconds.',
        },
        daysOnly: {
          label: 'days only',
          condition: 'Only the day component is present.',
          expectedResult: 'Succeeds with 86400 seconds.',
        },
        hoursOnly: {
          label: 'hours only',
          condition: 'Only the hour component is present.',
          expectedResult: 'Succeeds with 3600 seconds.',
        },
        minutesOnly: {
          label: 'minutes only',
          condition: 'Only the minute component is present.',
          expectedResult: 'Succeeds with 60 seconds.',
        },
        secondsOnly: {
          label: 'seconds only',
          condition: 'Only the second component is present.',
          expectedResult: 'Succeeds with 1 second.',
        },
        hoursAndSeconds: {
          label: 'hours and seconds',
          condition: 'The duration contains hours and seconds but no minutes.',
          expectedResult: 'Succeeds with 3603 seconds.',
        },
        daysAndSeconds: {
          label: 'days and seconds',
          condition: 'The duration contains days and seconds but no hours or minutes.',
          expectedResult: 'Succeeds with 86403 seconds.',
        },
        minutesAbove59: {
          label: 'minutes above 59',
          condition: 'The minute component is 90.',
          expectedResult: 'Succeeds with 5400 seconds.',
        },
        secondsAbove59: {
          label: 'seconds above 59',
          condition: 'The second component is 90.',
          expectedResult: 'Succeeds with 90 seconds.',
        },
        hoursAbove23: {
          label: 'hours above 23',
          condition: 'The hour component is 25.',
          expectedResult: 'Succeeds with 90000 seconds.',
        },
        zeroSeconds: {
          label: 'zero seconds',
          condition: 'The only component is zero seconds.',
          expectedResult: 'Succeeds with 0 seconds.',
        },
        zeroDays: {
          label: 'zero days',
          condition: 'The only component is zero days.',
          expectedResult: 'Succeeds with 0 seconds.',
        },
        allZeroUnits: {
          label: 'all units are zero',
          condition: 'Days, hours, minutes, and seconds are all zero.',
          expectedResult: 'Succeeds with 0 seconds.',
        },
        leadingZeroSeconds: {
          label: 'leading zeros in seconds',
          condition: 'The second component has leading zeros.',
          expectedResult: 'Succeeds with 1 second.',
        },
        leadingZeroDays: {
          label: 'leading zero in days',
          condition: 'The day component has a leading zero.',
          expectedResult: 'Succeeds with 86400 seconds.',
        },
      },
    },
    absentDuration: {
      id: 'unit.durationSchema.absentDuration',
      title: 'preserves absent durations',
      condition: 'The duration is absent.',
      expectedResult: 'Succeeds and preserves the original nullish value.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The duration is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The duration is null.',
        },
      },
    },
    maximumSeconds: {
      id: 'unit.durationSchema.maximumSeconds',
      title: 'accepts the maximum safe total seconds',
      condition: 'The duration totals Number.MAX_SAFE_INTEGER seconds.',
      expectedResult: 'Succeeds with Number.MAX_SAFE_INTEGER.',
      patterns: {
        secondsOnly: {
          label: 'seconds only',
          condition: 'The total is expressed entirely in seconds.',
        },
        minutesAndSeconds: {
          label: 'minutes and seconds',
          condition: 'The total is expressed as minutes and seconds.',
        },
      },
    },
    invalidType: {
      id: 'unit.durationSchema.invalidType',
      title: 'rejects non-string durations without coercion',
      condition: 'A non-nullish duration has a non-string type.',
      expectedResult: 'Fails with one root issue: Expected a string or null.',
      patterns: {
        number: {
          label: 'a number',
          condition: 'The supplied duration is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The supplied duration is a boolean.',
        },
        array: {
          label: 'an array',
          condition: 'The supplied duration is an array.',
        },
        object: {
          label: 'an object',
          condition: 'The supplied duration is an object.',
        },
      },
    },
    invalidFormat: {
      id: 'unit.durationSchema.invalidFormat',
      title: 'rejects malformed durations',
      condition: 'The duration has a malformed ISO 8601 structure.',
      expectedResult:
        'Fails with one root issue describing the supported non-negative integer duration format.',
      patterns: {
        empty: {
          label: 'an empty string',
          condition: 'The duration is an empty string.',
        },
        periodOnly: {
          label: 'only the period prefix',
          condition: 'The duration contains only P.',
        },
        timePrefixOnly: {
          label: 'only the period and time prefixes',
          condition: 'The duration contains only PT.',
        },
        emptyTimeSection: {
          label: 'a day followed by an empty time section',
          condition: 'A day component is followed by T without time components.',
        },
        missingTimeSeparator: {
          label: 'hours without a time separator',
          condition: 'An hour component appears without T.',
        },
        missingSeparatorAfterDays: {
          label: 'days and hours without a time separator',
          condition: 'Day and hour components are joined without T.',
        },
        missingUnit: {
          label: 'a number without a unit',
          condition: 'A number appears without a unit.',
        },
        missingPeriodPrefix: {
          label: 'hours without the period prefix',
          condition: 'An hour component appears without the leading P.',
        },
        reversedUnits: {
          label: 'minutes before hours',
          condition: 'Minutes precede hours.',
        },
        repeatedUnits: {
          label: 'repeated seconds',
          condition: 'The seconds unit appears twice.',
        },
        trailingText: {
          label: 'text after seconds',
          condition: 'Extra text follows the seconds component.',
        },
      },
    },
    unsupportedFormat: {
      id: 'unit.durationSchema.unsupportedFormat',
      title: 'rejects unsupported duration formats',
      condition: 'The duration uses an unsupported unit or numeric notation.',
      expectedResult:
        'Fails with one root issue describing the supported non-negative integer duration format.',
      patterns: {
        years: {
          label: 'years',
          condition: 'The duration uses a year component.',
        },
        months: {
          label: 'months',
          condition: 'The duration uses a month component.',
        },
        weeks: {
          label: 'weeks',
          condition: 'The duration uses a week component.',
        },
        fraction: {
          label: 'fractional seconds',
          condition: 'The seconds value is fractional.',
        },
        exponent: {
          label: 'exponential notation',
          condition: 'The seconds value uses exponential notation.',
        },
        negativeUnit: {
          label: 'a negative unit value',
          condition: 'The seconds value has a negative sign.',
        },
        positiveUnit: {
          label: 'an explicit positive unit sign',
          condition: 'The seconds value has an explicit positive sign.',
        },
        negativeDuration: {
          label: 'a negative duration sign',
          condition: 'A negative sign precedes the duration.',
        },
        positiveDuration: {
          label: 'a positive duration sign',
          condition: 'A positive sign precedes the duration.',
        },
        lowercase: {
          label: 'lowercase prefixes and units',
          condition: 'The prefixes and units are lowercase.',
        },
      },
    },
    whitespace: {
      id: 'unit.durationSchema.whitespace',
      title: 'rejects whitespace in durations',
      condition: 'The duration contains whitespace beyond its supported syntax.',
      expectedResult:
        'Fails with one root issue describing the supported non-negative integer duration format.',
      patterns: {
        leadingSpace: {
          label: 'a leading space',
          condition: 'A space precedes the duration.',
        },
        trailingSpace: {
          label: 'a trailing space',
          condition: 'A space follows the duration.',
        },
        spaceAfterSeparator: {
          label: 'a space after the time separator',
          condition: 'A space follows the time separator.',
        },
        spaceBeforeUnit: {
          label: 'a space before the unit',
          condition: 'A space appears between the number and unit.',
        },
        trailingLineFeed: {
          label: 'a trailing line feed',
          condition: 'A line feed follows the duration.',
        },
        trailingCarriageReturnLineFeed: {
          label: 'a trailing CRLF',
          condition: 'A carriage return and line feed follow the duration.',
        },
        leadingTab: {
          label: 'a leading tab',
          condition: 'A tab precedes the duration.',
        },
      },
    },
    outOfRange: {
      id: 'unit.durationSchema.outOfRange',
      title: 'rejects totals exceeding the safe integer range',
      condition: 'The format is valid but total seconds exceed Number.MAX_SAFE_INTEGER.',
      expectedResult: 'Fails with one root issue: Expected total seconds to be a safe integer.',
      patterns: {
        secondsOverflow: {
          label: 'overflow in seconds',
          condition: 'The seconds component alone exceeds the safe integer limit.',
        },
        minutesOverflow: {
          label: 'overflow in minutes',
          condition: 'Converting the minute component to seconds exceeds the safe integer limit.',
        },
        daysOverflow: {
          label: 'overflow in days',
          condition: 'Converting the day component to seconds exceeds the safe integer limit.',
        },
        combinedOverflow: {
          label: 'overflow from minutes and seconds combined',
          condition: 'The combined minute and second components exceed the safe integer limit.',
        },
      },
    },
    privateErrorDetails: {
      id: 'unit.durationSchema.privateErrorDetails',
      title: 'reports duration failures without copying the input',
      condition: 'An invalid duration may contain private or very large input values.',
      expectedResult:
        'Returns exactly one root issue with the expected explanation and excludes the input from serialized details.',
      patterns: {
        unsupported: {
          label: 'an unsupported duration',
          condition: 'The input contains private text instead of a supported duration.',
          expectedResult: 'Reports the duration-format explanation without copying the input.',
        },
        aboveSafeLimit: {
          label: 'a total just above the safe integer limit',
          condition: 'The seconds total is one above Number.MAX_SAFE_INTEGER.',
          expectedResult: 'Reports the safe-integer explanation without copying the input.',
        },
        infiniteSeconds: {
          label: 'seconds converted to Infinity',
          condition: 'The seconds component has 400 digits and converts to Infinity.',
          expectedResult: 'Reports the safe-integer explanation without copying the input.',
        },
        infiniteDays: {
          label: 'days overflowing during conversion to seconds',
          condition: 'The day component is finite but overflows during conversion to seconds.',
          expectedResult: 'Reports the safe-integer explanation without copying the input.',
        },
        malformedLargeNumber: {
          label: 'an invalid format containing a very large number',
          condition: 'A 400-digit seconds component is followed by invalid trailing text.',
          expectedResult: 'Reports only the duration-format explanation without copying the input.',
        },
      },
    },
  },
} as const satisfies CaseSuite

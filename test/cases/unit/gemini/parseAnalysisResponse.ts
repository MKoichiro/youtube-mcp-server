import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const parseAnalysisResponseSuite = {
  testFile: 'test/unit/gemini/parseAnalysisResponse.test.ts',
  cases: {
    answer: {
      id: 'unit.parseAnalysisResponse.answer',
      title: 'returns the answer and the evidence with its times in seconds',
      condition: 'The status is completed and output_text is JSON that matches the output schema.',
      expectedResult:
        'Returns a success with the answer unchanged and each scene time converted to seconds.',
      patterns: {
        minutesSeconds: {
          label: 'M:SS times',
          condition: 'A scene is from 11:27 to 11:30.',
          expectedResult: 'The scene is from 687 to 690 seconds.',
        },
        hoursMinutesSeconds: {
          label: 'H:MM:SS times',
          condition: 'A scene is from 1:02:15 to 1:02:40.',
          expectedResult: 'The scene is from 3735 to 3760 seconds.',
        },
        lenientFirstField: {
          label: 'zero-padded and over-59 first fields',
          condition: 'A scene is from 09:40 to 75:10.',
          expectedResult: 'The scene is from 580 to 4510 seconds.',
        },
        oneDigitFields: {
          label: 'one-digit fields after a colon',
          condition: 'One scene is from 9:39 to 10:5, and another from 1:2:5 to 1:2:15.',
          expectedResult: 'The scenes are from 579 to 605 and from 3725 to 3735 seconds.',
        },
        evidenceAsGiven: {
          label: 'evidence outside a typical range and a zero-length scene',
          condition:
            'The evidence has a scene from 18:43 to 18:49, which a 600 to 900 second range would not contain, and a scene from 0:00 to 0:00.',
          expectedResult:
            'Both scenes are returned, at 1123 to 1129 and 0 to 0 seconds, without being removed.',
        },
        noEvidence: {
          label: 'no evidence',
          condition: 'The evidence array is empty.',
          expectedResult: 'The success has an empty evidence array.',
        },
      },
    },
    unknownKeys: {
      id: 'unit.parseAnalysisResponse.unknownKeys',
      title: 'drops keys that the output schema does not request',
      condition: 'The JSON adds a top-level key and a key in an evidence scene.',
      expectedResult: 'The success has only answer, evidence, and the three scene keys.',
    },
    status: {
      id: 'unit.parseAnalysisResponse.status',
      title: 'does not treat a status other than completed as an answer',
      condition: 'output_text holds a valid answer, but the status is not completed.',
      expectedResult: 'Returns GEMINI_API_ERROR (3409) without a cause.',
      patterns: {
        failed: { label: 'failed', condition: 'The status is failed.' },
        incomplete: { label: 'incomplete', condition: 'The status is incomplete.' },
        requiresContinuation: {
          label: 'requires_continuation',
          condition: 'The status is requires_continuation.',
        },
      },
    },
    missingOutputText: {
      id: 'unit.parseAnalysisResponse.missingOutputText',
      title: 'rejects a completed response without output text',
      condition:
        'The status is completed and output_text is absent, as the SDK leaves it for empty text.',
      expectedResult: 'Returns GEMINI_RESPONSE_INVALID (3410) without a cause.',
    },
    invalidJson: {
      id: 'unit.parseAnalysisResponse.invalidJson',
      title: 'rejects output text that is not JSON',
      condition: 'output_text is JSON cut off in the middle of the evidence array.',
      expectedResult: 'Returns GEMINI_RESPONSE_INVALID (3410) with the SyntaxError as its cause.',
    },
    invalidAnswer: {
      id: 'unit.parseAnalysisResponse.invalidAnswer',
      title: 'rejects JSON that does not match the output schema',
      condition:
        'output_text is JSON with one invalid part, while the rest of the answer is valid.',
      expectedResult:
        'Returns GEMINI_RESPONSE_INVALID (3410) with the ZodError as its cause, and no part of the answer.',
      patterns: {
        secondsOnly: {
          label: 'seconds without a colon',
          condition: 'A scene starts at "940", minutes and seconds written together.',
        },
        threeDigitSeconds: {
          label: 'three-digit seconds',
          condition: 'A scene starts at "9:040".',
        },
        secondsOver59: {
          label: 'seconds over 59',
          condition: 'A scene starts at "9:60".',
        },
        minutesOver59WithHours: {
          label: 'minutes over 59 after hours',
          condition: 'A scene starts at "1:60:00".',
        },
        fractionalSeconds: {
          label: 'fractional seconds',
          condition: 'A scene starts at "9:40.5".',
        },
        negativeTime: {
          label: 'negative time',
          condition: 'A scene starts at "-0:01".',
        },
        unsafeSeconds: {
          label: 'seconds beyond the safe integer range',
          condition: 'A scene starts at "9007199254740992:00".',
        },
        startAfterEnd: {
          label: 'start after end',
          condition: 'A scene starts at 13:20 and ends at 11:40.',
        },
        missingKey: {
          label: 'missing key',
          condition: 'The evidence key is absent.',
        },
        wrongType: {
          label: 'wrong type',
          condition: 'A scene has its start as the number 580 instead of a time string.',
        },
      },
    },
    invalidTimeIssues: {
      id: 'unit.parseAnalysisResponse.invalidTimeIssues',
      title: 'reports only the time issue when a scene has an invalid time',
      condition: 'One time of a scene is invalid, and the other is earlier than it as written.',
      expectedResult:
        'Returns GEMINI_RESPONSE_INVALID (3410) whose ZodError has only the issue of the invalid time, without an order issue.',
      patterns: {
        invalidFormat: {
          label: 'time in another format',
          condition: 'A scene starts at 13:20 and ends at "9:60".',
        },
        unsafeSeconds: {
          label: 'seconds beyond the safe integer range',
          condition: 'A scene starts at "9007199254740992:00" and ends at 11:30.',
        },
      },
    },
    unexpectedException: {
      id: 'unit.parseAnalysisResponse.unexpectedException',
      title: 'propagates a parser exception other than SyntaxError',
      condition: 'JSON.parse throws a TypeError.',
      expectedResult: 'The same TypeError is thrown instead of being returned as a failure.',
    },
  },
} as const satisfies CaseSuite

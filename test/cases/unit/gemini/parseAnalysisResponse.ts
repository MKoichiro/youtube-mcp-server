import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const parseAnalysisResponseSuite = {
  testFile: 'test/unit/gemini/parseAnalysisResponse.test.ts',
  cases: {
    answer: {
      id: 'unit.parseAnalysisResponse.answer',
      title: 'returns the answer and the evidence as Gemini gave them',
      condition: 'The status is completed and output_text is JSON that matches the output schema.',
      expectedResult: 'Returns a success with the answer and evidence unchanged.',
      patterns: {
        evidenceAsGiven: {
          label: 'evidence outside a typical range and a zero-length scene',
          condition:
            'The evidence has a scene at 1123 to 1129 seconds, which a 600 to 900 second range would not contain, and a scene from 0 to 0 seconds.',
          expectedResult: 'Both scenes are returned without removing or converting their times.',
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
        negativeSeconds: {
          label: 'negative seconds',
          condition: 'A scene starts at -1 seconds.',
        },
        startAfterEnd: {
          label: 'start after end',
          condition: 'A scene starts at 800 seconds and ends at 700 seconds.',
        },
        missingKey: {
          label: 'missing key',
          condition: 'The evidence key is absent.',
        },
        wrongType: {
          label: 'wrong type',
          condition: 'A scene has its start as the string "1:30".',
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

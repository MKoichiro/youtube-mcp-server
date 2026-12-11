import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const classifyGeminiErrorSuite = {
  testFile: 'test/unit/gemini/classifyGeminiError.test.ts',
  cases: {
    ignoredDetails: {
      id: 'unit.classifyGeminiError.ignoredDetails',
      title: 'ignores error details that are not ErrorInfo reasons',
      condition:
        'An HTTP 403 error carries FREE_TIER_VERIFICATION_REQUIRED only in a place that is not an ErrorInfo reason.',
      expectedResult: 'Returns GEMINI_VIDEO_REJECTED (3405), as for an HTTP 403 without a reason.',
      patterns: {
        detailsNotArray: {
          label: 'details is not an array',
          condition: 'details is an object that holds the reason.',
        },
        otherDetailType: {
          label: 'another detail type',
          condition: 'The detail with the reason has the @type of google.rpc.Help.',
        },
        malformedArrayEntry: {
          label: 'array entry without an error object',
          condition: 'The body is an array whose second entry is a string.',
        },
      },
    },
    reasonWithoutDomain: {
      id: 'unit.classifyGeminiError.reasonWithoutDomain',
      title: 'reads an ErrorInfo reason without checking its domain',
      condition:
        'An HTTP 403 error has an ErrorInfo with FREE_TIER_VERIFICATION_REQUIRED and no domain.',
      expectedResult: 'Returns GEMINI_QUOTA_EXCEEDED (3403).',
    },
    statusWithoutBody: {
      id: 'unit.classifyGeminiError.statusWithoutBody',
      title: 'classifies a numeric status without a string body by the status alone',
      condition: 'The error has status 429 and a body that is not a string.',
      expectedResult: 'Returns GEMINI_RATE_LIMITED (3404) with the error as its cause.',
    },
    noNumericStatus: {
      id: 'unit.classifyGeminiError.noNumericStatus',
      title: 'treats a value without a numeric status as a network error',
      condition: 'The rejected value has no numeric status and is not a SyntaxError.',
      expectedResult: 'Returns GEMINI_NETWORK_ERROR (3408) with the value as its cause.',
      patterns: {
        stringStatus: {
          label: 'status as a string',
          condition: 'The value is an Error whose status is the string "403".',
        },
        nonError: {
          label: 'non-Error value',
          condition: 'The value is a string.',
        },
      },
    },
  },
} as const satisfies CaseSuite

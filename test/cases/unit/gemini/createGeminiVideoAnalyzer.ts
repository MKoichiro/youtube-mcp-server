import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createGeminiVideoAnalyzerSuite = {
  testFile: 'test/unit/gemini/createGeminiVideoAnalyzer.test.ts',
  cases: {
    requestOptions: {
      id: 'unit.createGeminiVideoAnalyzer.requestOptions',
      title: "sends the built parameters with the caller's signal and without retries",
      condition: 'A stub client records the arguments of interactions.create.',
      expectedResult:
        "The first argument is the result of buildAnalysisRequest, and the options are the caller's signal and maxRetries: 0 only.",
    },
    abortedAfterResponse: {
      id: 'unit.createGeminiVideoAnalyzer.abortedAfterResponse',
      title: 'rejects with the abort reason when the signal aborts as the response arrives',
      condition:
        'The stub client aborts the signal and then resolves to a completed interaction with a valid answer.',
      expectedResult:
        'Rejects with the reason itself, and logs cancelled with the status and the token counts.',
    },
    loggedStatus: {
      id: 'unit.createGeminiVideoAnalyzer.loggedStatus',
      title: 'logs an unexpected interaction status as unrecognized',
      condition: 'The interaction status is not a short lowercase identifier.',
      expectedResult:
        'Resolves to GEMINI_API_ERROR (3409), and logs interactionStatus as unrecognized without the received value.',
      patterns: {
        text: {
          label: 'text',
          condition: 'The status is a sentence that contains a canary string.',
        },
        absent: {
          label: 'absent',
          condition: 'The interaction has no status.',
        },
      },
    },
  },
} as const satisfies CaseSuite

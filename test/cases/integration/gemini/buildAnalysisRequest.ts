import type { CaseSuite } from '#test/cases/types'

/** Stable IDs, conditions and expected results for the analysis request body sent through the SDK. */
export const buildAnalysisRequestSuite = {
  testFile: 'test/integration/gemini/buildAnalysisRequest.test.ts',
  cases: {
    sentBody: {
      id: 'integration.buildAnalysisRequest.sentBody',
      title: 'sends the built parameters as the body without the SDK-only option',
      condition:
        'The Gemini client sends the parameters built for a request with fps and media resolution to a local HTTP server.',
      expectedResult:
        'The server receives a JSON body equal to the built parameters except automatic_continuation, which the SDK removes.',
    },
  },
} as const satisfies CaseSuite

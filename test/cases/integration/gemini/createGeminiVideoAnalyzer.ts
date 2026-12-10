import type { CaseSuite } from '#test/cases/types'

/** Stable IDs, conditions and expected results for the Gemini analyzer against a local HTTP server. */
export const createGeminiVideoAnalyzerSuite = {
  testFile: 'test/integration/gemini/createGeminiVideoAnalyzer.test.ts',
  cases: {
    success: {
      id: 'integration.createGeminiVideoAnalyzer.success',
      title: 'returns the answer and logs the outcome with the token counts',
      condition:
        'The server returns a completed interaction whose text is a valid answer and whose usage has token counts.',
      expectedResult:
        'Resolves to the answer and evidence after one request, and logs gemini.analysis.completed at info with success, the duration, the status, and the token counts.',
    },
    rejectedResponse: {
      id: 'integration.createGeminiVideoAnalyzer.rejectedResponse',
      title: 'rejects a received response without retrying and still logs its token counts',
      condition: 'The server returns an interaction that parseAnalysisResponse does not accept.',
      expectedResult:
        'Resolves to the failure after one request, and logs failure with the status and the token counts.',
      patterns: {
        invalidAnswer: {
          label: 'answer that does not match the schema',
          condition: 'The interaction is completed, but its text is JSON without evidence.',
          expectedResult: 'The failure is GEMINI_RESPONSE_INVALID (3410).',
        },
        requiresContinuation: {
          label: 'requires_continuation',
          condition:
            'The interaction has the status requires_continuation and a continuation token, so the SDK would send another request if automatic continuation were enabled.',
          expectedResult: 'The failure is GEMINI_API_ERROR (3409).',
        },
      },
    },
    requestFailure: {
      id: 'integration.createGeminiVideoAnalyzer.requestFailure',
      title: 'classifies a failed request without retrying it',
      condition: 'The request fails in a way that the SDK would retry by default.',
      expectedResult:
        'Resolves to the classified failure after exactly one request, and logs failure with the duration only.',
      patterns: {
        serviceUnavailable: {
          label: '503',
          condition: 'The server returns HTTP 503.',
          expectedResult: 'The failure is GEMINI_API_ERROR (3409).',
        },
        rateLimited: {
          label: '429',
          condition: 'The server returns HTTP 429.',
          expectedResult: 'The failure is GEMINI_RATE_LIMITED (3404).',
        },
        connectionReset: {
          label: 'connection reset',
          condition: 'The server closes the connection without responding.',
          expectedResult: 'The failure is GEMINI_NETWORK_ERROR (3408).',
        },
      },
    },
    aborted: {
      id: 'integration.createGeminiVideoAnalyzer.aborted',
      title: 'rejects with the abort reason when the signal aborts during the request',
      condition: 'The signal aborts while the server holds the request.',
      expectedResult:
        'Rejects with the reason itself after one request, and logs cancelled with the duration only.',
    },
    loggedContent: {
      id: 'integration.createGeminiVideoAnalyzer.loggedContent',
      title: 'keeps the key and the request and response bodies out of the logs',
      condition:
        'One analysis succeeds and another receives HTTP 502 with an HTML body that contains a marker.',
      expectedResult:
        'No logged value contains the key, the question, the answer, the evidence description, or the marker.',
    },
  },
} as const satisfies CaseSuite

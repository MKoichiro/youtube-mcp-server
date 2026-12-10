import type { CaseSuite } from '#test/cases/types'

/** Stable IDs, conditions and expected results for the Gemini client against a local HTTP server. */
export const createGeminiClientSuite = {
  testFile: 'test/integration/gemini/createGeminiClient.test.ts',
  cases: {
    explicitSettings: {
      id: 'integration.createGeminiClient.explicitSettings',
      title: 'sends with the explicit key, API version, and endpoint despite SDK variables',
      condition:
        'GEMINI_API_KEY and GOOGLE_API_KEY hold other keys, GOOGLE_GENAI_USE_ENTERPRISE is true, GOOGLE_GENAI_API_VERSION is v1beta, and GOOGLE_GEMINI_BASE_URL points to a second local server.',
      expectedResult:
        'One POST request reaches /v1/interactions on the supplied endpoint with the explicit key, and the second server receives none.',
    },
    debugOutput: {
      id: 'integration.createGeminiClient.debugOutput',
      title: 'keeps SDK debug output off stdout',
      condition:
        'GOOGLE_GENAI_DEBUG is set to a value that enables SDK debug output before the client is created, and the client sends one request.',
      expectedResult:
        'No console method that writes to stdout is called, the variable is removed from the process environment, and one warning is logged.',
      patterns: {
        trueValue: { label: 'true', condition: 'GOOGLE_GENAI_DEBUG is true.' },
        one: { label: '1', condition: 'GOOGLE_GENAI_DEBUG is 1.' },
      },
    },
    debugUnset: {
      id: 'integration.createGeminiClient.debugUnset',
      title: 'logs nothing when SDK debug output is not requested',
      condition: 'GOOGLE_GENAI_DEBUG is not set when the client is created.',
      expectedResult: 'No warning is logged and the variable stays absent.',
    },
  },
} as const satisfies CaseSuite

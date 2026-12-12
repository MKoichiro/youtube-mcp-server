import type { CaseSuite } from '#test/cases/types'

/** Stable IDs, conditions and expected results for classifying errors that the Gemini SDK throws. */
export const classifyGeminiErrorSuite = {
  testFile: 'test/integration/gemini/classifyGeminiError.test.ts',
  cases: {
    httpFailure: {
      id: 'integration.classifyGeminiError.httpFailure',
      title: 'classifies an HTTP failure by its status and reason',
      condition:
        'A local HTTP server returns an error status, and the SDK rejects interactions.create with its HTTP error.',
      expectedResult:
        'Returns the analysis error for the status and reason, with the SDK error as its cause and no parameters.',
      patterns: {
        unauthenticated: {
          label: '401',
          condition: 'The server returns HTTP 401 UNAUTHENTICATED.',
          expectedResult: 'Returns GEMINI_AUTH_ERROR (3402).',
        },
        invalidKeyInArray: {
          label: 'invalid key in an array body',
          condition:
            'The server returns HTTP 400 with the reason API_KEY_INVALID in an array body, as the real Interactions API did.',
          expectedResult: 'Returns GEMINI_AUTH_ERROR (3402).',
        },
        invalidKeyInObject: {
          label: 'invalid key in an object body',
          condition:
            'The server returns HTTP 400 with the reason API_KEY_INVALID in an object body.',
          expectedResult: 'Returns GEMINI_AUTH_ERROR (3402).',
        },
        badRequest: {
          label: '400 without an invalid key',
          condition: 'The server returns HTTP 400 INVALID_ARGUMENT without a reason.',
          expectedResult: 'Returns GEMINI_REQUEST_REJECTED (3406).',
        },
        invalidRequest: {
          label: '400 invalid_request',
          condition:
            'The server returns HTTP 400 with the code invalid_request and no details, as Gemini did for a live video.',
          expectedResult: 'Returns GEMINI_REQUEST_REJECTED (3406).',
        },
        paymentRequired: {
          label: '402',
          condition: 'The server returns HTTP 402.',
          expectedResult: 'Returns GEMINI_QUOTA_EXCEEDED (3403).',
        },
        freeTierVerification: {
          label: '403 for free tier verification',
          condition: 'The server returns HTTP 403 with the reason FREE_TIER_VERIFICATION_REQUIRED.',
          expectedResult: 'Returns GEMINI_QUOTA_EXCEEDED (3403).',
        },
        billingDisabled: {
          label: '403 for disabled billing',
          condition: 'The server returns HTTP 403 with the reason BILLING_DISABLED.',
          expectedResult: 'Returns GEMINI_QUOTA_EXCEEDED (3403).',
        },
        otherReason: {
          label: '403 with another reason',
          condition:
            'The server returns HTTP 403 PERMISSION_DENIED with the reason API_KEY_SERVICE_BLOCKED.',
          expectedResult: 'Returns GEMINI_AUTH_ERROR (3402).',
        },
        permissionDenied: {
          label: '403 without a reason',
          condition:
            'The server returns HTTP 403 with the code permission_denied and no details, as Gemini did for members-only and upcoming videos.',
          expectedResult: 'Returns GEMINI_VIDEO_REJECTED (3405).',
        },
        notFound: {
          label: '404',
          condition: 'The server returns HTTP 404 NOT_FOUND.',
          expectedResult: 'Returns GEMINI_REQUEST_REJECTED (3406).',
        },
        rateLimited: {
          label: '429',
          condition: 'The server returns HTTP 429 RESOURCE_EXHAUSTED.',
          expectedResult: 'Returns GEMINI_RATE_LIMITED (3404).',
        },
        htmlServerError: {
          label: '502 with an HTML body',
          condition: 'The server returns HTTP 502 with an HTML body.',
          expectedResult: 'Returns GEMINI_API_ERROR (3409).',
        },
        emptyServerError: {
          label: '503 with an empty body',
          condition: 'The server returns HTTP 503 without a body.',
          expectedResult: 'Returns GEMINI_API_ERROR (3409).',
        },
      },
    },
    invalidJson: {
      id: 'integration.classifyGeminiError.invalidJson',
      title: 'classifies a response body that the SDK cannot parse as an invalid response',
      condition: 'The server returns HTTP 200 with JSON cut off in the middle.',
      expectedResult: 'Returns GEMINI_RESPONSE_INVALID (3410) with the SyntaxError as its cause.',
    },
    connectionFailure: {
      id: 'integration.classifyGeminiError.connectionFailure',
      title: 'classifies a request without a response as a network error',
      condition: 'The server closes the connection without responding.',
      expectedResult:
        'Returns GEMINI_NETWORK_ERROR (3408) with the SDK APIConnectionError as its cause.',
    },
    aborted: {
      id: 'integration.classifyGeminiError.aborted',
      title: 'rethrows the abort reason instead of classifying the error',
      condition: 'The signal passed to interactions.create has aborted.',
      expectedResult: 'Throws the signal reason itself and returns no analysis error.',
      patterns: {
        duringRequest: {
          label: 'abort while waiting for the response',
          condition:
            'The signal aborts while the server holds the request, and the SDK rejects with APIConnectionError.',
        },
        afterHttpFailure: {
          label: 'abort after an HTTP failure',
          condition:
            'The SDK rejects with the HTTP error for an invalid key, and the signal aborts before classification.',
        },
      },
    },
    loggedCause: {
      id: 'integration.classifyGeminiError.loggedCause',
      title: 'keeps the response body and the key out of the logged cause',
      condition:
        'The server returns HTTP 502 with an HTML body that contains a marker, and the cause is summarized as the logger does.',
      expectedResult:
        'The SDK error kept as the cause holds the marker, but the summary contains neither the marker nor the key.',
    },
  },
} as const satisfies CaseSuite

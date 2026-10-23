import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const fetchVideoResponseBodySuite = {
  testFile: 'test/unit/youtube/fetchVideoResponseBody.test.ts',
  cases: {
    success: {
      id: 'unit.fetchVideoInfo.success',
      title: 'returns a success result containing the response JSON',
      condition: 'fetch resolves to a successful JSON response and the elapsed time is 12.5 ms.',
      expectedResult:
        'Returns the response JSON, calls fetch once, and logs request start and successful completion with 12.5 ms.',
    },
    requestParameters: {
      id: 'unit.fetchVideoInfo.requestParameters',
      title: 'sends a GET request with the expected endpoint and parameters',
      condition: 'A video ID and API key are supplied.',
      expectedResult:
        'Uses GET on the YouTube videos endpoint with id, key, snippet/contentDetails, and an AbortSignal.',
    },
    httpFailure: {
      id: 'unit.fetchVideoInfo.httpFailure',
      title: 'cancels the response body and returns HTTP failures',
      condition: 'The API responds with a non-success HTTP status.',
      expectedResult:
        'Returns YOUTUBE_HTTP_ERROR (3003) with the status, calls fetch once, cancels the body without parsing it, and excludes private response text and a cause.',
      patterns: {
        badRequest: {
          label: '400 Bad Request',
          condition: 'The response status is 400 Bad Request.',
        },
        forbidden: {
          label: '403 Forbidden',
          condition: 'The response status is 403 Forbidden.',
        },
        notFound: {
          label: '404 Not Found',
          condition: 'The response status is 404 Not Found.',
        },
        tooManyRequests: {
          label: '429 Too Many Requests',
          condition: 'The response status is 429 Too Many Requests.',
        },
        internalServerError: {
          label: '500 Internal Server Error',
          condition: 'The response status is 500 Internal Server Error.',
        },
        serviceUnavailable: {
          label: '503 Service Unavailable',
          condition: 'The response status is 503 Service Unavailable.',
        },
      },
    },
    httpFailureWithoutBody: {
      id: 'unit.fetchVideoInfo.httpFailureWithoutBody',
      title: 'returns an HTTP failure when the response has no body',
      condition: 'The API responds with HTTP 503 and a null body.',
      expectedResult:
        'Returns YOUTUBE_HTTP_ERROR (3003) with status 503, calls fetch once, and does not attach a cause.',
    },
    httpFailureCancellationRejected: {
      id: 'unit.fetchVideoInfo.httpFailureCancellationRejected',
      title: 'preserves the HTTP failure when body cancellation is rejected',
      condition: 'The API responds with HTTP 503 and the response stream rejects cancellation.',
      expectedResult:
        'Attempts cancellation once, preserves YOUTUBE_HTTP_ERROR (3003) and status 503 without a cause or private cleanup text, and logs start and failed completion once each.',
    },
    networkFailure: {
      id: 'unit.fetchVideoInfo.networkFailure',
      title: 'returns a failure result for network errors',
      condition: 'fetch rejects with a TypeError.',
      expectedResult:
        'Returns YOUTUBE_NETWORK_ERROR (3002), preserves the cause, and logs failed completion.',
    },
    invalidJson: {
      id: 'unit.fetchVideoInfo.invalidJson',
      title: 'returns a failure result when the response body is not valid JSON',
      condition: 'The successful response body is not valid JSON.',
      expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004), empty params, and a SyntaxError cause.',
    },
    requestTimeout: {
      id: 'unit.fetchVideoInfo.requestTimeout',
      title: 'sets a 10-second timeout and returns a failure result on cancellation',
      condition: 'The shared request signal is aborted with TimeoutError while fetch is pending.',
      expectedResult:
        'Creates one 10000 ms timeout, passes its signal to fetch, and returns YOUTUBE_TIMEOUT (3001) with the timeout value and original cause.',
    },
    bodyDecodeFailure: {
      id: 'unit.fetchVideoInfo.bodyDecodeFailure',
      title: 'returns a failure result when the response body cannot be decoded',
      condition: 'Response.json rejects with a decoding TypeError.',
      expectedResult: 'Returns YOUTUBE_BODY_ERROR and preserves the original cause.',
    },
    bodyTimeout: {
      id: 'unit.fetchVideoInfo.bodyTimeout',
      title: 'returns a failure result when the timeout occurs while reading the response body',
      condition: 'The request signal times out while Response.json rejects with AbortError.',
      expectedResult:
        'Reuses the one 10000 ms signal and returns YOUTUBE_TIMEOUT with timeoutMs and the body error as its cause.',
    },
    rejectionReason: {
      id: 'unit.fetchVideoInfo.rejectionReason',
      title: 'returns a network failure for rejected fetch promises',
      condition: 'fetch rejects with different kinds of rejection reasons.',
      expectedResult:
        'Returns YOUTUBE_NETWORK_ERROR and preserves the exact rejection reason as its cause.',
      patterns: {
        error: {
          label: 'an Error',
          condition: 'The rejection reason is an Error.',
        },
        string: {
          label: 'a string',
          condition: 'The rejection reason is a string.',
        },
        null: {
          label: 'null',
          condition: 'The rejection reason is null.',
        },
        undefined: {
          label: 'undefined',
          condition: 'The rejection reason is undefined.',
        },
        number: {
          label: 'a number',
          condition: 'The rejection reason is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The rejection reason is a boolean.',
        },
      },
    },
    privateJsonError: {
      id: 'unit.fetchVideoInfo.privateJsonError',
      title: 'preserves the original JSON error without copying it into the public message',
      condition: 'JSON decoding throws a SyntaxError containing private text.',
      expectedResult:
        'Keeps the original cause, message, and stack unchanged, exposes no private text or params, and retains fetchVideoResponseBody in the application error stack.',
    },
    unvalidatedJson: {
      id: 'unit.fetchVideoInfo.unvalidatedJson',
      title: 'returns unvalidated JSON unchanged',
      condition: 'The HTTP response succeeds with arbitrary valid JSON.',
      expectedResult:
        'Returns success with the JSON value unchanged without validating video structure.',
      patterns: {
        null: {
          label: 'null',
          condition: 'The response JSON is null.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The response JSON is a boolean.',
        },
        number: {
          label: 'a number',
          condition: 'The response JSON is a number.',
        },
        string: {
          label: 'a string',
          condition: 'The response JSON is a string.',
        },
        array: {
          label: 'an array',
          condition: 'The response JSON is an array.',
        },
        object: {
          label: 'an unrelated object',
          condition: 'The response JSON is an unrelated object.',
        },
      },
    },
    apiKeyEncoding: {
      id: 'unit.fetchVideoInfo.apiKeyEncoding',
      title: 'encodes API key characters without adding unintended query parameters',
      condition: 'The API key contains query and fragment punctuation.',
      expectedResult:
        'Preserves the complete key, includes exactly id/key/part query keys and snippet/contentDetails, and adds no URL fragment.',
    },
    unabortedTimeout: {
      id: 'unit.fetchVideoInfo.unabortedTimeout',
      title: 'does not classify an un-aborted operation as a timeout',
      condition:
        'An operation rejects with TimeoutError while the actual signal remains un-aborted.',
      expectedResult:
        'Preserves the cause and classifies by the failing operation instead of the exception name.',
      patterns: {
        request: {
          label: 'request rejection',
          condition: 'fetch rejects before a response body is available.',
          expectedResult: 'Returns YOUTUBE_NETWORK_ERROR with the original cause.',
        },
        body: {
          label: 'body rejection',
          condition: 'Reading Response.json rejects after fetch resolves.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR with the original cause.',
        },
      },
    },
    setupException: {
      id: 'unit.fetchVideoInfo.setupException',
      title: 'returns an unexpected failure if request setup throws before fetch',
      condition: 'Creating the timeout signal throws before fetch is called.',
      expectedResult:
        'Returns UNEXPECTED_ERROR (9001) with empty params and the cause, skips fetch, and logs exactly one start and one failed completion with 7 ms.',
    },
    privateCommunicationLogs: {
      id: 'unit.fetchVideoInfo.privateCommunicationLogs',
      title: 'logs only the outcome and duration without the request or external cause',
      condition: 'fetch rejects with private text while a private API key is used.',
      expectedResult:
        'Logs only start and failed completion with 5.5 ms, excluding the request, API key, and external cause.',
    },
  },
} as const satisfies CaseSuite

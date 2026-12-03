import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const requestYoutubeApiSuite = {
  testFile: 'test/unit/youtubeDataApi/requestYoutubeApi.test.ts',
  cases: {
    success: {
      id: 'unit.fetchVideoInfo.success',
      title: 'returns a success result containing the response JSON',
      condition: 'The SDK returns a successful JSON body stream and the elapsed time is 12.5 ms.',
      expectedResult:
        'Returns the response JSON, calls the API once, and logs request start and successful completion with 12.5 ms.',
    },
    callOptions: {
      id: 'unit.requestYoutubeApi.callOptions',
      title: 'calls the API once with the shared stream options',
      condition: 'The API call resolves with a successful JSON body.',
      expectedResult:
        'Calls the API once with one AbortSignal, retry false, stream mode, and a status validator that accepts non-success responses.',
    },
    httpFailure: {
      id: 'unit.fetchVideoInfo.httpFailure',
      title: 'classifies HTTP failures even when the body is not JSON',
      condition:
        'The SDK returns a non-success HTTP status and an HTML body containing private text.',
      expectedResult:
        'Uses the status fallback: 400/404/304 become 3003, 403 becomes 3009, 429 becomes 3011, and 5xx become 3010; closes the body, calls the API once, and excludes private text and a cause.',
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
        notModified: {
          label: '304 Not Modified',
          condition: 'The response status is 304 and must not be treated as success.',
        },
      },
    },
    httpFailureWithoutBody: {
      id: 'unit.fetchVideoInfo.httpFailureWithoutBody',
      title: 'returns an HTTP failure when the response has no body',
      condition: 'The SDK responds with HTTP 503 and an empty body stream.',
      expectedResult:
        'Returns YOUTUBE_API_ERROR (3010) with status 503, calls the API once, and does not attach a cause.',
    },
    httpFailureCancellationRejected: {
      id: 'unit.fetchVideoInfo.httpFailureCancellationRejected',
      title: 'preserves the HTTP failure when body cleanup throws',
      condition:
        'The SDK responds with HTTP 503; the body remains open after reading and destroy throws during cleanup.',
      expectedResult:
        'Attempts cleanup once, preserves YOUTUBE_API_ERROR (3010) and status 503 without a cause or private cleanup text, and logs start and failed completion once each.',
    },
    networkFailure: {
      id: 'unit.fetchVideoInfo.networkFailure',
      title: 'returns a failure result for network errors',
      condition: 'The API call rejects with a TypeError.',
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
      condition:
        'The shared request signal is aborted with TimeoutError while the API call is pending.',
      expectedResult:
        'Creates one 10000 ms timeout, passes its signal to the API call, and returns YOUTUBE_TIMEOUT (3001) with the timeout value and original cause.',
    },
    bodyDecodeFailure: {
      id: 'unit.fetchVideoInfo.bodyDecodeFailure',
      title: 'returns a failure result when the successful body stream cannot be read',
      condition: 'The successful Node.js body stream fails with a TypeError when reading starts.',
      expectedResult: 'Returns YOUTUBE_BODY_ERROR and preserves the original cause.',
    },
    bodyTimeout: {
      id: 'unit.fetchVideoInfo.bodyTimeout',
      title: 'returns a failure result when the timeout occurs while reading the response body',
      condition:
        'The shared timeout signal aborts when body reading starts, and the body stream fails with AbortError.',
      expectedResult:
        'Reuses the one 10000 ms signal and returns YOUTUBE_TIMEOUT with timeoutMs and the body error as its cause.',
    },
    rejectionReason: {
      id: 'unit.fetchVideoInfo.rejectionReason',
      title: 'returns a network failure for rejected SDK promises',
      condition: 'The API call rejects with different kinds of rejection reasons.',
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
      condition:
        'JSON.parse throws a SyntaxError containing private text after the body stream has been read.',
      expectedResult:
        'Keeps the original cause, message, and stack unchanged, exposes no private text or params, and retains requestYoutubeApi in the application error stack.',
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
          condition: 'The API call rejects before a response body is available.',
          expectedResult: 'Returns YOUTUBE_NETWORK_ERROR with the original cause.',
        },
        body: {
          label: 'body rejection',
          condition: 'The Node.js body stream fails after the API call resolves.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR with the original cause.',
        },
      },
    },
    channelLoginHttp: {
      id: 'unit.requestYoutubeApi.channelLoginHttp',
      title:
        'classifies HTTP errors for channel login using the actual status and provider reasons',
      condition:
        'A channel login request receives a non-successful response with private provider text.',
      expectedResult:
        'The response is closed. The error exposes the expected code and only the HTTP status in params, without a cause or private text.',
      patterns: {
        authReason: {
          label: 'authentication reason',
          condition: 'HTTP 400 reports keyInvalid.',
          expectedResult: 'The code is 3229.',
        },
        permissionReason: {
          label: 'permission reason',
          condition: 'HTTP 400 reports forbidden.',
          expectedResult: 'The code is 3229.',
        },
        unauthorized: {
          label: 'unauthorized fallback',
          condition: 'HTTP 401 has no reasons.',
          expectedResult: 'The code is 3229.',
        },
        forbidden: {
          label: 'forbidden fallback',
          condition: 'HTTP 403 has no reasons.',
          expectedResult: 'The code is 3229.',
        },
        quota: {
          label: 'quota before permissions',
          condition: 'HTTP 403 reports forbidden and quotaExceeded.',
          expectedResult: 'The code is 3007.',
        },
        rate: {
          label: 'rate before permissions',
          condition: 'HTTP 403 reports forbidden and rateLimitExceeded.',
          expectedResult: 'The code is 3011.',
        },
        tooManyRequests: {
          label: 'rate limit fallback',
          condition: 'HTTP 429 has no reasons.',
          expectedResult: 'The code is 3011.',
        },
        server: {
          label: 'server before permissions and quota',
          condition: 'HTTP 503 reports forbidden and quotaExceeded.',
          expectedResult: 'The code is 3010.',
        },
      },
    },
    channelLoginPrivateCause: {
      id: 'unit.requestYoutubeApi.channelLoginPrivateCause',
      title: 'omits private causes from channel login failures',
      condition: 'A channel login request encounters a failure with private diagnostic details.',
      expectedResult:
        'The error retains its classification with empty params and no cause property. Its public message and debug logs exclude private text.',
      patterns: {
        network: {
          label: 'network failure',
          condition: 'The SDK rejects the call.',
          expectedResult: 'The code is 3002.',
        },
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The successful body contains malformed JSON.',
          expectedResult: 'The code is 3004.',
        },
        bodyStream: {
          label: 'unreadable stream',
          condition: 'The successful body stream fails while being read.',
          expectedResult: 'The code is 3004.',
        },
        unexpected: {
          label: 'unexpected failure',
          condition: 'Creating the timeout signal throws.',
          expectedResult: 'The code is 9001.',
        },
      },
    },
    channelLoginTimeout: {
      id: 'unit.requestYoutubeApi.channelLoginTimeout',
      title: 'retains the timeout duration and omits the cause during channel login',
      condition: 'A channel login operation fails after its timeout signal aborts.',
      expectedResult:
        'Returns code 3001 with timeoutMs set to 10000 and no cause property. Its public message and debug logs exclude private text.',
      patterns: {
        request: {
          label: 'request timeout',
          condition: 'The deadline expires during the SDK call.',
        },
        body: {
          label: 'body timeout',
          condition: 'The deadline expires while reading the successful body stream.',
        },
      },
    },
    channelLoginCancelled: {
      id: 'unit.requestYoutubeApi.channelLoginCancelled',
      title: 'propagates the caller interruption during channel login',
      condition: 'The caller aborts during the SDK call, which then rejects with another error.',
      expectedResult:
        'The promise rejects with the original caller reason by identity. Debug logs report cancellation and exclude private text.',
    },
    playlistHttp: {
      id: 'unit.requestYoutubeApi.playlistHttp',
      title: 'classifies listing responses by method, authentication, and page token presence',
      condition: 'The SDK returns an HTTP error stream containing a reason and private text.',
      expectedResult:
        'Calls the SDK once, closes the body, and excludes the cause and private text from the error and debug logs.',
      patterns: {
        nextPage: {
          label: 'continuation with an invalid page token',
          condition:
            'playlists.list sends a page token and receives HTTP 400 with invalidPageToken.',
          expectedResult: 'Returns 2008 with empty params.',
        },
        firstPage: {
          label: 'first page with the same response',
          condition:
            'playlists.list sends no page token and receives HTTP 400 with invalidPageToken.',
          expectedResult: 'Returns 3003 with only httpStatus 400 in params.',
        },
        playlistItems: {
          label: 'requested playlist unavailable',
          condition: 'playlistItems.list receives HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3206 with httpStatus 404 and the not-found reason in params.',
        },
        myPlaylists: {
          label: 'owned playlists with the same response',
          condition: 'playlists.list receives HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3003 with only httpStatus 404 in params.',
        },
        apiKeyInvalid: {
          label: 'invalid API key',
          condition: 'An API-key playlistItems.list request receives HTTP 400 with keyInvalid.',
          expectedResult: 'Returns 3008 with only httpStatus 400 in params.',
        },
        oauthKeyReason: {
          label: 'key error reason on an OAuth request',
          condition:
            'An OAuth playlistItems.list request receives the same HTTP 400 with keyInvalid.',
          expectedResult: 'Returns 3003 with only httpStatus 400 in params.',
        },
        apiKeyPlaylistUnavailable: {
          label: 'API-key access denied for the requested playlist',
          condition:
            'An API-key playlistItems.list request receives HTTP 403 with playlistItemsNotAccessible.',
          expectedResult:
            'Returns 3206 with httpStatus 403 and the access-denied reason in params.',
        },
        apiKeyNextPage: {
          label: 'invalid continuation token on an API-key request',
          condition:
            'An API-key playlistItems.list request with a token receives HTTP 400 with invalidPageToken.',
          expectedResult: 'Returns 2008 with empty params.',
        },
      },
    },
    playlistPrivateCause: {
      id: 'unit.requestYoutubeApi.playlistPrivateCause',
      title: 'omits private causes from OAuth and API-key playlist requests',
      condition: 'The SDK or response stream fails with private diagnostic text.',
      expectedResult:
        'Calls the SDK once and returns empty params with no cause property. The public message and debug logs exclude the private text.',
      patterns: {
        network: {
          label: 'SDK rejection',
          condition: 'The SDK rejects the playlists.list request.',
          expectedResult: 'Returns YOUTUBE_NETWORK_ERROR (3002).',
        },
        bodyStream: {
          label: 'response body failure',
          condition: 'The OAuth playlistItems.list response stream fails during reading.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004).',
        },
        apiKeyNetwork: {
          label: 'API-key SDK rejection',
          condition: 'The SDK rejects a playlistItems.list request using an API key.',
          expectedResult: 'Returns YOUTUBE_NETWORK_ERROR (3002).',
        },
        apiKeyBodyStream: {
          label: 'API-key response body failure',
          condition: 'The API-key playlistItems.list response stream fails during reading.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004).',
        },
      },
    },
    setupException: {
      id: 'unit.fetchVideoInfo.setupException',
      title: 'returns an unexpected failure if request setup throws before the SDK call',
      condition: 'Creating the timeout signal throws before the API is called.',
      expectedResult:
        'Returns UNEXPECTED_ERROR (9001) with empty params and the cause, skips the API call, and logs exactly one start and one failed completion with 7 ms.',
    },
    privateCommunicationLogs: {
      id: 'unit.fetchVideoInfo.privateCommunicationLogs',
      title: 'logs only the outcome and duration without the request or external cause',
      condition:
        'videos.list rejects with private text while the client is configured with a private API key.',
      expectedResult:
        'Logs only start and failed completion with 5.5 ms, excluding the request, API key, and external cause.',
    },
    httpReasonClassification: {
      id: 'unit.fetchVideoInfo.httpReasonClassification',
      title: 'reads error JSON and passes both formats to the HTTP error mapper',
      condition: 'A non-success body contains a recognized reason and private message fields.',
      expectedResult:
        'Returns the reason-based classification with only the actual HTTP status in params, no cause, no private text in errors or logs, and one SDK call.',
      patterns: {
        quota: {
          label: 'legacy quota reason',
          condition: 'HTTP 403 error.errors contains quotaExceeded.',
          expectedResult: 'Returns YOUTUBE_QUOTA_EXCEEDED (3007) without copying private fields.',
        },
        authentication: {
          label: 'Google ErrorInfo authentication reason',
          condition: 'HTTP 400 error.details contains a valid ErrorInfo with API_KEY_INVALID.',
          expectedResult: 'Returns YOUTUBE_AUTH_ERROR (3008) without copying private fields.',
        },
      },
    },
    httpBodyFailure: {
      id: 'unit.fetchVideoInfo.httpBodyFailure',
      title: 'preserves status classification when a non-success body cannot be read',
      condition:
        'HTTP 403 is available and part of a quota error JSON arrives before the body stream fails.',
      expectedResult:
        'Returns YOUTUBE_PERMISSION_ERROR (3009) with status 403 and no cause, closes the body, and uses one timeout and one SDK call.',
      patterns: {
        interrupted: {
          label: 'body read failure',
          condition: 'Reading the body throws while the timeout signal remains active.',
        },
        timeout: {
          label: 'body deadline',
          condition: 'The shared timeout expires during body reading; 3001 must not replace 3009.',
        },
      },
    },
    noContent: {
      id: 'unit.fetchVideoInfo.noContent',
      title: 'classifies HTTP 204 as a body error for a read in the default context',
      condition: 'The SDK returns HTTP 204 with an empty string for the default API-key request.',
      expectedResult:
        'Returns YOUTUBE_BODY_ERROR (3004) with empty params and a SyntaxError cause for the missing JSON body.',
    },
    noContentPrivateCause: {
      id: 'unit.requestYoutubeApi.noContentPrivateCause',
      title: 'reports a missing JSON response without a cause for login and playlist reads',
      condition: 'The SDK returns HTTP 204 with an empty string.',
      expectedResult:
        'Returns YOUTUBE_BODY_ERROR (3004) with empty params and no cause property after one SDK call.',
      patterns: {
        channelLogin: { label: 'channel verification', condition: 'The context is channel-login.' },
        oauthPlaylist: { label: 'OAuth playlist read', condition: 'OAuth lists owned playlists.' },
        apiKeyPlaylist: {
          label: 'API-key playlist read',
          condition: 'The API key lists playlist items.',
        },
      },
    },
    bodyCleanup: {
      id: 'unit.fetchVideoInfo.bodyCleanup',
      title: 'destroys a remaining body before recording completion',
      condition: 'The successful HTTP body has automatic destruction disabled.',
      expectedResult:
        'Calls destroy once before completion logging and preserves the successful or invalid-JSON result.',
      patterns: {
        success: {
          label: 'valid JSON',
          condition: 'The body contains an empty JSON object.',
        },
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The body is read fully but is not valid JSON.',
        },
      },
    },
    alreadyDestroyedBody: {
      id: 'unit.fetchVideoInfo.alreadyDestroyedBody',
      title: 'does not destroy an automatically closed body a second time',
      condition: 'The body stream automatically destroys itself after valid JSON is consumed.',
      expectedResult:
        'Returns success and observes exactly one destroy call from the stream lifecycle.',
    },
    cleanupFailure: {
      id: 'unit.fetchVideoInfo.cleanupFailure',
      title: 'preserves a successful-body result when cleanup throws',
      condition: 'The HTTP 200 body remains open after reading and destroy throws during cleanup.',
      expectedResult:
        'Attempts cleanup once, preserves the original result and parsing cause, and excludes private cleanup text from logs.',
      patterns: {
        success: {
          label: 'successful parse',
          condition: 'The body parses to an empty object.',
          expectedResult: 'Returns the original success despite the cleanup failure.',
        },
        invalidJson: {
          label: 'parsing failure',
          condition:
            'JSON.parse throws a specific SyntaxError before cleanup throws another error.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004) with the original SyntaxError cause.',
        },
      },
    },
  },
} as const satisfies CaseSuite

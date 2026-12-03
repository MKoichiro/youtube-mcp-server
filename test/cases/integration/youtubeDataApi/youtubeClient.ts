import type { CaseSuite } from '#test/cases/types'

/** Stable IDs, conditions and expected results for the SDK against a local HTTP server. */
export const youtubeClientSuite = {
  testFile: 'test/integration/youtubeDataApi/youtubeClient.test.ts',
  cases: {
    successfulRequest: {
      id: 'integration.youtubeClient.successfulRequest',
      title: 'sends video parameters and reads a native response stream',
      condition:
        'The real SDK requests video metadata with an API key containing reserved and Japanese characters.',
      expectedResult:
        'One GET request contains the exact ID, repeated part parameters, and decoded key; a Node.js Readable contains the unchanged JSON body.',
    },
    httpFailure: {
      id: 'integration.youtubeClient.httpFailure',
      title: 'preserves an unsuccessful HTTP response without another request',
      condition:
        'The SDK uses stream mode, retry false, and a validator accepting all HTTP statuses.',
      expectedResult:
        'Returns the original HTTP status and complete error body after exactly one request.',
      patterns: {
        forbidden: { label: '403 forbidden', condition: 'The server responds with HTTP 403.' },
        rateLimited: { label: '429 rate limit', condition: 'The server responds with HTTP 429.' },
        serverError: { label: '500 server error', condition: 'The server responds with HTTP 500.' },
        unavailable: { label: '503 unavailable', condition: 'The server responds with HTTP 503.' },
      },
    },
    networkRetry: {
      id: 'integration.youtubeClient.networkRetry',
      title: 'controls retries after a connection is closed before headers',
      condition:
        'The fixture closes the first request socket before sending headers and would answer the next request successfully.',
      expectedResult: 'The observed request count matches the configured retry policy.',
      patterns: {
        disabled: {
          label: 'retry disabled',
          condition: 'retry is false and no retryConfig is provided.',
          expectedResult: 'Rejects the SDK call after exactly one recorded request.',
        },
        enabled: {
          label: 'retry enabled control',
          condition: 'retry is true and no retryConfig is provided.',
          expectedResult:
            'The same fixture permits a second request, which returns the expected body successfully.',
        },
      },
    },
    rawBody: {
      id: 'integration.youtubeClient.rawBody',
      title: 'keeps the original body available for application JSON parsing',
      condition: 'HTTP 200 has application/json content type and the SDK uses stream mode.',
      expectedResult: 'Returns a Node.js Readable whose text exactly matches the original body.',
      patterns: {
        invalidJson: { label: 'invalid JSON', condition: 'The body is incomplete JSON text.' },
        jsonString: { label: 'JSON string', condition: 'The body is a valid JSON string value.' },
      },
    },
    emptyBody: {
      id: 'integration.youtubeClient.emptyBody',
      title: 'identifies the empty data returned for HTTP 204',
      condition: 'The SDK requests stream mode and the server responds with HTTP 204.',
      expectedResult:
        'Returns status 204 and an empty string as data after one request; no stream operation is attempted.',
    },
    readResult: {
      id: 'integration.youtubeClient.readResult',
      title: 'classifies the response to a video metadata read',
      condition: 'The application reads videos through the SDK from a local HTTP server.',
      expectedResult: 'Sends exactly one GET to the videos endpoint.',
      patterns: {
        json: {
          label: 'JSON body',
          condition: 'The server returns HTTP 200 with video metadata.',
          expectedResult: 'Returns the parsed metadata after one GET to the videos endpoint.',
        },
        noContent: {
          label: 'no content',
          condition: 'The server returns HTTP 204.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004) after one GET to the videos endpoint.',
        },
      },
    },
    splitUtf8Body: {
      id: 'integration.youtubeClient.splitUtf8Body',
      title: 'reads UTF-8 text split inside a multibyte character',
      condition:
        'The fixture sends a partial Japanese character, waits for the client to consume that chunk, and then sends the remainder.',
      expectedResult: 'The stream consumer reconstructs the exact original JSON text.',
    },
    interruptedBody: {
      id: 'integration.youtubeClient.interruptedBody',
      title: 'rejects body consumption after a response is interrupted',
      condition:
        'The SDK has received HTTP 200 and the consumer has received partial data when the fixture destroys the unfinished response.',
      expectedResult:
        'Body consumption rejects, the client stream is destroyed, and no second request occurs.',
    },
    abortedBeforeRequest: {
      id: 'integration.youtubeClient.abortedBeforeRequest',
      title: 'rejects an already cancelled request without sending it',
      condition: 'The SDK receives an AbortSignal that was aborted before videos.list is called.',
      expectedResult:
        'The call rejects, the signal retains its reason, and the fixture records no request.',
    },
    cancellation: {
      id: 'integration.youtubeClient.cancellation',
      title: 'propagates cancellation to pending network IO',
      condition:
        'The real SDK has reached the fixture, which keeps the request or response body unfinished.',
      expectedResult:
        'Aborting the caller signal rejects the pending IO and closes the server response before fixture cleanup; exactly one request was sent.',
      patterns: {
        headers: {
          label: 'waiting for headers',
          condition: 'Cancellation follows request arrival and precedes response headers.',
        },
        body: {
          label: 'reading the body',
          condition:
            'Cancellation follows SDK response delivery and consumption of the first body chunk.',
        },
      },
    },
    deadline: {
      id: 'integration.youtubeClient.deadline',
      title: 'propagates a native timeout signal to pending network IO',
      condition:
        'A single native ten-second deadline is combined with an unaborted caller signal and passed to the SDK without a separate SDK timeout.',
      expectedResult:
        'The deadline aborts, the caller signal stays active, the pending IO rejects, and the server response closes before fixture cleanup without a retry.',
      patterns: {
        headers: {
          label: 'waiting for headers',
          condition: 'The fixture records the request but does not send response headers.',
        },
        body: {
          label: 'reading the body',
          condition:
            'The fixture sends headers and a partial body; the consumer waits using the original deadline.',
        },
      },
    },
    concurrentCancellation: {
      id: 'integration.youtubeClient.concurrentCancellation',
      title: 'cancels one of two overlapping requests on a shared client',
      condition:
        'Two requests from one SDK client reach the fixture before either response finishes; only the first request signal is aborted.',
      expectedResult:
        'The first request rejects and its connection closes; the second remains active and returns its complete body after exactly two requests.',
    },
  },
} as const satisfies CaseSuite

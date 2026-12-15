import type { CaseSuite } from '#test/cases/types'

/** Look up current public titles for one batch of registered channels. */
export const fetchChannelTitlesSuite = {
  testFile: 'test/integration/youtubeDataApi/channels/fetchChannelTitles.test.ts',
  cases: {
    request: {
      id: 'integration.fetchChannelTitles.request',
      title: 'matches a full batch of public titles by channel ID',
      condition:
        'The server returns 50 channels in reverse order, including two with the same title and others with surrounding spaces.',
      expectedResult:
        'One GET requests all IDs, the snippet part, a limit of 50 and only IDs and titles with an API key and no authorization header. Every ID maps to its unmodified title.',
    },
    missing: {
      id: 'integration.fetchChannelTitles.missing',
      title: 'retains IDs whose public titles are unavailable',
      condition:
        'The response omits one requested channel and includes missing or null snippets and missing, null, empty and whitespace-only titles.',
      expectedResult:
        'Returns the available title and null for each unavailable title after one request.',
    },
    invalid: {
      id: 'integration.fetchChannelTitles.invalid',
      title: 'rejects a malformed batch of channel titles',
      condition: 'The title lookup returns HTTP 200.',
      expectedResult: 'Returns error 3006 with no partial data after one request.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The items array is absent.' },
        unknownId: { label: 'unexpected ID', condition: 'A channel was not in the request.' },
        duplicate: {
          label: 'duplicate ID',
          condition: 'An ID occurs twice, first without a title.',
        },
        missingId: { label: 'missing ID', condition: 'A row has a title but no ID.' },
        invalidId: { label: 'invalid ID', condition: 'A channel ID is a number.' },
        invalidSnippet: { label: 'invalid snippet', condition: 'The snippet is a string.' },
        invalidTitle: { label: 'invalid title', condition: 'The title is a number.' },
      },
    },
    http: {
      id: 'integration.fetchChannelTitles.http',
      title: 'reports a failed API-key lookup',
      condition: 'The HTTP error contains a private message.',
      expectedResult: 'Returns the public error and status without a cause or retry.',
      patterns: {
        unauthorized: {
          label: 'invalid API key',
          condition: 'The endpoint returns HTTP 401.',
          expectedResult:
            'Returns error 3008 for status 401 without a private message, cause or retry.',
        },
        unavailable: {
          label: 'service unavailable',
          condition: 'The endpoint returns HTTP 503.',
          expectedResult:
            'Returns error 3010 for status 503 without a private message, cause or retry.',
        },
      },
    },
    network: {
      id: 'integration.fetchChannelTitles.network',
      title: 'omits the transport exception on a connection failure',
      condition: 'The server closes the socket before sending a response.',
      expectedResult: 'Returns error 3002 without a cause or retry.',
    },
    batchSize: {
      id: 'integration.fetchChannelTitles.batchSize',
      title: 'rejects an invalid internal batch size',
      condition: 'The caller supplies a batch outside the supported range.',
      expectedResult: 'Rejects with a RangeError before sending any request.',
      patterns: {
        empty: { label: 'empty batch', condition: 'The batch contains no ID.' },
        tooMany: { label: 'oversized batch', condition: 'The batch contains 51 IDs.' },
      },
    },
    aborted: {
      id: 'integration.fetchChannelTitles.aborted',
      title: 'propagates cancellation during a title lookup',
      condition: 'The caller cancels when the server receives the request.',
      expectedResult: 'Rejects with the original abort reason after one request.',
    },
  },
} as const satisfies CaseSuite

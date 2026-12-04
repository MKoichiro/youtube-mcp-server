import type { CaseSuite } from '#test/cases/types'

/** Verify which playlist values the SDK requests and the outcome of the lookup. */
export const fetchPlaylistForUpdateSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/fetchPlaylistForUpdate.test.ts',
  cases: {
    request: {
      id: 'integration.fetchPlaylistForUpdate.request',
      title: 'fetches the original values selected for an update',
      condition: 'A single owned playlist has different list and resource tags.',
      expectedResult:
        'One authenticated GET requests the snippet and all localizations by ID without a display language. It returns the quoted resource tag and the translations present in the response.',
      patterns: {
        snippet: {
          label: 'translations without status',
          condition:
            'Visibility is unchanged. One translation omits its description and another has an empty description.',
        },
        visibilityOnly: {
          label: 'status without a podcast setting',
          condition:
            'Visibility will change. The response omits localizations and contains only privacyStatus in the status part.',
        },
        podcast: {
          label: 'status with a podcast setting',
          condition:
            'Visibility will change. The response includes translations and an enabled podcast setting.',
        },
      },
    },
    responseFailure: {
      id: 'integration.fetchPlaylistForUpdate.responseFailure',
      title: 'classifies the result of a single playlist lookup',
      condition: 'The server receives the lookup and returns a response.',
      expectedResult:
        'The error identifies the observed lookup outcome and the transport sees exactly one request.',
      patterns: {
        empty: {
          label: 'empty list',
          condition: 'A successful lookup returns zero items.',
          expectedResult: 'Returns the management target error (3305) after one request.',
        },
        notFound: {
          label: 'HTTP 404',
          condition: 'The lookup is rejected with playlistNotFound.',
          expectedResult: 'Returns the HTTP lookup error (3003) after one request.',
        },
        malformed: {
          label: 'invalid JSON',
          condition: 'The successful HTTP response body contains incomplete JSON.',
          expectedResult: 'Returns the body error (3004) after one request.',
        },
        invalidTranslation: {
          label: 'invalid translated description',
          condition:
            'The successful lookup contains a null description in one of several translations.',
          expectedResult: 'Returns the invalid response error (3006) after one request.',
        },
        quota: {
          label: 'exhausted quota',
          condition: 'The API returns HTTP 403 with quotaExceeded.',
          expectedResult: 'Returns the quota error (3007) after one request.',
        },
      },
    },
    cancelDuringLookup: {
      id: 'integration.fetchPlaylistForUpdate.cancelDuringLookup',
      title: 'propagates cancellation after the SDK dispatches the lookup',
      condition: 'The request is cancelled while the transport handles the lookup.',
      expectedResult: 'Rejects with the original reason and sends only the original lookup.',
    },
  },
} as const satisfies CaseSuite

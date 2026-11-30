import type { CaseSuite } from '#test/cases/types'

/** Look up the selected channel's Liked videos playlist through an OAuth client. */
export const fetchLikedPlaylistIdSuite = {
  testFile: 'test/integration/youtubeDataApi/channels/fetchLikedPlaylistId.test.ts',
  cases: {
    request: {
      id: 'integration.fetchLikedPlaylistId.request',
      title: 'reads the Liked videos playlist ID with the selected OAuth client',
      condition: 'One channel with the expected ID has a Liked videos playlist.',
      expectedResult:
        'Sends one authenticated GET for the first page of channels, requesting the ID, likes and pagination fields, and returns the playlist ID.',
    },
    channel: {
      id: 'integration.fetchLikedPlaylistId.channel',
      title: 'propagates channel lookup failures from successful HTTP responses',
      condition: 'The server returns HTTP 200.',
      expectedResult: 'Returns the parser failure after one request.',
      patterns: {
        nextPage: {
          label: 'incomplete channel page',
          condition: 'The first page contains a matching channel and a next page token.',
          expectedResult: 'Returns AUTH_CHANNEL_UNCONFIRMED (3205).',
        },
        different: {
          label: 'unexpected channel',
          condition: 'The only channel has a different ID.',
          expectedResult: 'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211).',
        },
        missing: {
          label: 'missing playlist',
          condition: 'The matching channel omits its Liked videos playlist.',
          expectedResult: 'Returns LIKED_PLAYLIST_ID_UNAVAILABLE (3234).',
        },
      },
    },
    http: {
      id: 'integration.fetchLikedPlaylistId.http',
      title: 'classifies HTTP failures as a channel lookup during a tool read',
      condition: 'The request receives an HTTP error with a Google reason.',
      expectedResult: 'Returns the public HTTP failure for a first-page OAuth channel lookup.',
      patterns: {
        unauthorized: {
          label: 'unauthorized',
          condition: 'HTTP 401 includes keyInvalid.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003) with status 401.',
        },
        invalidPageToken: {
          label: 'unexpected token error',
          condition: 'HTTP 400 reports invalidPageToken on this first-page request.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003) with status 400.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 reports quotaExceeded.',
          expectedResult: 'Returns YOUTUBE_QUOTA_EXCEEDED (3007) with status 403.',
        },
      },
    },
    alreadyAborted: {
      id: 'integration.fetchLikedPlaylistId.alreadyAborted',
      title: 'stops before sending a cancelled channel lookup',
      condition: 'The caller cancels before the lookup starts.',
      expectedResult: 'Rejects with the original reason and never calls the transport.',
    },
    abortedDuringRequest: {
      id: 'integration.fetchLikedPlaylistId.abortedDuringRequest',
      title: 'propagates cancellation during the channel lookup',
      condition: 'The caller cancels as the transport returns a successful response.',
      expectedResult: 'Rejects with the original reason after one request.',
    },
  },
} as const satisfies CaseSuite

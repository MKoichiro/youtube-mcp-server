import type { CaseSuite } from '#test/cases/types'

/** Check local results, authentication failures and cancellation during candidate collection. */
export const listMatchingPlaylistItemsSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/listMatchingPlaylistItems.test.ts',
  cases: {
    noValidVideos: {
      id: 'unit.listMatchingPlaylistItems.noValidVideos',
      title: 'returns the input errors immediately when there are no valid videos',
      condition: 'The normalized request contains only invalid references.',
      expectedResult:
        'Returns the playlist ID, empty items, a null cursor and the input errors. No page, authorization, collection or channel check is requested.',
    },
    noMatches: {
      id: 'unit.listMatchingPlaylistItems.noMatches',
      title: 'returns a complete empty result for a valid video without matches',
      condition: 'The API-key client retrieves an empty final page.',
      expectedResult:
        'Gives that same page to collection and returns empty items and inputErrors with a null cursor. No authorization or final channel check occurs.',
    },
    authorizationFailure: {
      id: 'unit.listMatchingPlaylistItems.authorizationFailure',
      title: 'preserves failure to obtain read authorization',
      condition: 'The first key request is denied and the selected client cannot be acquired.',
      expectedResult:
        'Returns the original authorization failure after one read authorization request. No OAuth fetch, collection or confirmation occurs.',
    },
    retryFailure: {
      id: 'unit.listMatchingPlaylistItems.retryFailure',
      title: 'returns the original OAuth failure without a second retry',
      condition: 'The API key is denied and the selected channel cannot find the same playlist.',
      expectedResult:
        'Returns the OAuth failure object after two first-page requests and one authorization lookup. Collection and confirmation are skipped.',
    },
    laterFailure: {
      id: 'unit.listMatchingPlaylistItems.laterFailure',
      title: 'returns the original failure after the first key page succeeded',
      condition:
        'An API-key search encounters access denial after the first video page has succeeded.',
      expectedResult:
        'Returns the same access failure without partial results or switching authentication.',
      patterns: {
        collection: {
          label: 'continuation',
          condition: 'Fetching the remaining pages of the first video fails.',
        },
        nextVideo: {
          label: 'second video',
          condition: 'The first video yields a candidate and the next video is denied.',
        },
      },
    },
    confirmationFailure: {
      id: 'unit.listMatchingPlaylistItems.confirmationFailure',
      title: 'withholds collected OAuth candidates after a failed channel check',
      condition: 'OAuth collection succeeds with one candidate but the active channel has changed.',
      expectedResult:
        'Returns the same channel-change failure after exactly one final confirmation, without candidate rows or input errors.',
    },
    alreadyAborted: {
      id: 'unit.listMatchingPlaylistItems.alreadyAborted',
      title: 'honors cancellation even when the request has no valid videos',
      condition: 'The caller has already aborted before entry.',
      expectedResult:
        'Rejects with the caller reason before returning the empty result or calling a dependency.',
    },
    cancelled: {
      id: 'unit.listMatchingPlaylistItems.cancelled',
      title: 'prioritizes the caller cancellation over a failed dependency',
      condition: 'A dependency aborts the signal before resolving with a failure.',
      expectedResult:
        'Rejects with the same reason after the current call and skips every later dependency.',
      patterns: {
        first: {
          label: 'first key page',
          condition: 'Cancellation occurs during the initial API-key request.',
        },
        authorize: {
          label: 'read authorization',
          condition: 'Cancellation occurs while obtaining read access.',
        },
        retry: {
          label: 'OAuth first page',
          condition: 'Cancellation occurs while retrying the first video page.',
        },
        collect: {
          label: 'candidate collection',
          condition: 'Cancellation occurs while collecting the video pages.',
        },
        confirm: {
          label: 'final confirmation',
          condition: 'Cancellation occurs while checking the selected channel.',
        },
      },
    },
  },
} as const satisfies CaseSuite

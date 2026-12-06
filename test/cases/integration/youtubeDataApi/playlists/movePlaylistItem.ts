import type { CaseSuite } from '#test/cases/types'

/** Observe individual item moves sent through the real YouTube and OAuth SDKs. */
export const movePlaylistItemSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/movePlaylistItem.test.ts',
  cases: {
    samePosition: {
      id: 'integration.movePlaylistItem.samePosition',
      title: 'sends one update even when the requested position was just confirmed',
      condition:
        'Two consecutive moves request the second position for the same verified item. Each response confirms its ID, playlist and zero-based position one.',
      expectedResult:
        'Each call returns moved at position two and sends one OAuth PUT for snippet only. The body contains the exact item ID, playlist ID, video reference and zero-based position. The response fields are limited to the item ID, playlist ID and position.',
    },
    changedSelection: {
      id: 'integration.movePlaylistItem.changedSelection',
      title: 'sends no update when the channel selection check fails',
      condition: 'The final channel check reports that the selected channel has changed.',
      expectedResult: 'Returns notExecuted with error 3210. The endpoint receives no requests.',
    },
    http: {
      id: 'integration.movePlaylistItem.http',
      title: 'reports the move outcome after a single update at the first position',
      condition:
        'The endpoint receives the verified item with zero-based position zero and responds with an HTTP error.',
      expectedResult: 'Returns the corresponding status and error after exactly one OAuth PUT.',
      patterns: {
        refused: {
          label: 'HTTP 400',
          condition: 'YouTube requires manual ordering.',
          expectedResult: 'Returns failed with error 3310 after one PUT.',
        },
        unavailable: {
          label: 'HTTP 503',
          condition: 'The endpoint reports a server failure.',
          expectedResult: 'Returns unconfirmed with error 3304 after one PUT.',
        },
      },
    },
    redirect: {
      id: 'integration.movePlaylistItem.redirect',
      title: 'does not forward the update to a redirect destination',
      condition:
        'The endpoint receives the entire move and returns HTTP 307 with a second loopback endpoint as the destination.',
      expectedResult:
        'Returns unconfirmed with error 3304. The origin receives exactly one OAuth PUT and the destination receives no requests.',
    },
    abortAfterDispatch: {
      id: 'integration.movePlaylistItem.abortAfterDispatch',
      title: 'propagates the caller cancellation after the move reaches the endpoint',
      condition:
        'The endpoint receives the entire update and aborts the request signal before sending response headers.',
      expectedResult:
        'Rejects with the original abort reason. The endpoint receives exactly one OAuth PUT.',
    },
  },
} as const satisfies CaseSuite

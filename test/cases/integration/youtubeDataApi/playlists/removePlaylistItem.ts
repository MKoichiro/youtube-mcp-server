import type { CaseSuite } from '#test/cases/types'

/** Check deletion requests from the real YouTube and OAuth SDKs at loopback endpoints. */
export const removePlaylistItemSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/removePlaylistItem.test.ts',
  cases: {
    selection: {
      id: 'integration.removePlaylistItem.selection',
      title: 'checks the selected channel before each deletion',
      condition: 'The first deletion returns HTTP 204. The store then selects channel B.',
      expectedResult:
        'Each confirmed deletion sends exactly one DELETE with an empty body, the original item ID and channel A authorization.',
      patterns: {
        changed: {
          label: 'B is still selected',
          condition: 'B remains selected at the second check.',
          expectedResult:
            'The first item is removed. The second is notExecuted (3210) and only the first request is received.',
        },
        restored: {
          label: 'A is selected again',
          condition: 'The store selects A again before the second check.',
          expectedResult: 'Both items are removed. Both requests use the original client for A.',
        },
      },
    },
    changedAfterCheck: {
      id: 'integration.removePlaylistItem.changedAfterCheck',
      title: 'uses A for a confirmed deletion and detects B at the following check',
      condition:
        'The store changes from A to B immediately after the first successful selection check and before dispatch.',
      expectedResult:
        'Sends the first DELETE with an empty body, the original ID and A authorization. The next item is notExecuted (3210) with no second request.',
    },
    http: {
      id: 'integration.removePlaylistItem.http',
      title:
        'reports the outcome of a single DELETE without replaying it or refreshing credentials',
      condition: 'The loopback endpoint returns an HTTP error after receiving the exact item ID.',
      expectedResult:
        'Sends one OAuth DELETE, issues no token refresh and returns the error with its expected scope.',
      patterns: {
        unauthorized: {
          label: 'HTTP 401',
          condition: 'The endpoint rejects the supplied token.',
          expectedResult: 'Returns failed (3003) with operation scope after one request.',
        },
        forbidden: {
          label: 'HTTP 403',
          condition: 'YouTube reports playlistItemsNotAccessible.',
          expectedResult: 'Returns failed (3305) with operation scope after one request.',
        },
        missing: {
          label: 'HTTP 404',
          condition: 'The only reason is playlistItemNotFound.',
          expectedResult: 'Returns failed (3306) with item scope after one request.',
        },
        unavailable: {
          label: 'HTTP 503',
          condition: 'The server reports a backend error.',
          expectedResult: 'Returns unconfirmed (3304) with operation scope after one request.',
        },
      },
    },
    disconnected: {
      id: 'integration.removePlaylistItem.disconnected',
      title: 'does not resend when the receiving endpoint disconnects before sending headers',
      condition: 'The local endpoint receives the entire request and closes its socket.',
      expectedResult: 'Returns unconfirmed (3304) with operation scope after exactly one DELETE.',
    },
    redirect: {
      id: 'integration.removePlaylistItem.redirect',
      title: 'does not forward the deletion or its authorization to a redirect destination',
      condition:
        'The origin redirects to a second loopback server that would otherwise confirm the deletion.',
      expectedResult:
        'The origin receives one DELETE. The destination receives no requests. Returns unconfirmed (3304) with operation scope.',
      patterns: {
        temporary: { label: 'HTTP 307', condition: 'The redirect is temporary.' },
        permanent: { label: 'HTTP 308', condition: 'The redirect is permanent.' },
      },
    },
  },
} as const satisfies CaseSuite

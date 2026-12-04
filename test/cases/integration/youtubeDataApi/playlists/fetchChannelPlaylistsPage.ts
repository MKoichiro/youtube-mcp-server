import type { CaseSuite } from '#test/cases/types'

/** Exercise one public channel playlist page per SDK call through a local HTTP endpoint. */
export const fetchChannelPlaylistsPageSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/fetchChannelPlaylistsPage.test.ts',
  cases: {
    pages: {
      id: 'integration.fetchChannelPlaylistsPage.pages',
      title: 'reads the first and next channel playlist pages with the server API key',
      condition:
        'The first page contains only private and unlisted rows and a continuation token. The next contains public and private rows.',
      expectedResult:
        'Each call sends exactly one GET with the resolved channel, requested size, parts and fields, and no authorization header. Only the second sends the upstream token. The first returns an empty page with that token and the second returns the ordered public rows and a null token.',
    },
    empty: {
      id: 'integration.fetchChannelPlaylistsPage.empty',
      title: 'returns a successful final page for an empty channel playlist listing',
      condition: 'The endpoint returns an empty items array and omits the next token.',
      expectedResult: 'Returns an empty list with a null token after one request.',
    },
    unknownPrivacy: {
      id: 'integration.fetchChannelPlaylistsPage.unknownPrivacy',
      title: 'rejects the whole requested page when any playlist has unverified privacy',
      condition: 'A row with a missing status follows a public row and the page has a next token.',
      expectedResult:
        'Returns the fixed privacy message and error 3006 without page data or a second request.',
    },
    unavailable: {
      id: 'integration.fetchChannelPlaylistsPage.unavailable',
      title: 'reports why the specified channel is unavailable',
      condition: 'The endpoint rejects a playlist listing with a recognized status and reason.',
      expectedResult: 'Returns 3235 with only the corresponding public reason and no retry.',
      patterns: {
        missing: { label: 'missing channel', condition: 'HTTP 404 includes channelNotFound.' },
        closed: { label: 'closed channel', condition: 'HTTP 403 includes channelClosed.' },
        suspended: { label: 'suspended channel', condition: 'HTTP 403 includes channelSuspended.' },
      },
    },
    rejection: {
      id: 'integration.fetchChannelPlaylistsPage.rejection',
      title: 'preserves request context when classifying a failed playlist listing',
      condition: 'YouTube rejects the request with an upstream reason.',
      expectedResult:
        'Returns the appropriate public error once without retaining the upstream body.',
      patterns: {
        first: {
          label: 'invalid token reason on first page',
          condition: 'HTTP 400 reports invalidPageToken on a request without a token.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        continuation: {
          label: 'rejected continuation token',
          condition: 'HTTP 400 reports invalidPageToken on a request with a token.',
          expectedResult: 'Returns cursor error 2008.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 reports quotaExceeded.',
          expectedResult: 'Returns quota error 3007.',
        },
      },
    },
    invalidJson: {
      id: 'integration.fetchChannelPlaylistsPage.invalidJson',
      title: 'reports a playlist listing with an unreadable response body',
      condition: 'The endpoint returns HTTP 200 with incomplete JSON.',
      expectedResult: 'Returns body error 3004 without the parser exception or a retry.',
    },
    network: {
      id: 'integration.fetchChannelPlaylistsPage.network',
      title: 'reports a network failure while listing public playlists',
      condition: 'The endpoint closes its socket before sending the headers.',
      expectedResult: 'Returns network error 3002 without a transport cause or a retry.',
    },
    redirect: {
      id: 'integration.fetchChannelPlaylistsPage.redirect',
      title: 'refuses to follow a redirect from the playlist listing endpoint',
      condition: 'The endpoint redirects to another path.',
      expectedResult: 'Returns network error 3002 and contacts only the original path.',
    },
    beforeAbort: {
      id: 'integration.fetchChannelPlaylistsPage.beforeAbort',
      title: 'propagates cancellation before listing public playlists',
      condition: 'The signal has already been aborted.',
      expectedResult: 'Rejects with the original reason and sends zero requests.',
    },
    duringAbort: {
      id: 'integration.fetchChannelPlaylistsPage.duringAbort',
      title: 'propagates cancellation during a public playlist request',
      condition: 'The signal aborts when the endpoint receives the request.',
      expectedResult: 'Rejects with the original reason after exactly one request.',
    },
  },
} as const satisfies CaseSuite

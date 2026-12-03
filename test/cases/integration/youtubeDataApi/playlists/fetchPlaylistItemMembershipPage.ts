import type { CaseSuite } from '#test/cases/types'

/** Send a page of membership lookups through the selected channel's OAuth client. */
export const fetchPlaylistItemMembershipPageSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage.test.ts',
  cases: {
    request: {
      id: 'integration.fetchPlaylistItemMembershipPage.request',
      title: 'sends each item ID intact and returns its containing playlist',
      condition:
        'The first page returns two item IDs from different playlists in reverse request order and includes a continuation token.',
      expectedResult:
        'Sends one OAuth GET with a separate id parameter for each item, requests the membership fields, and returns both memberships in response order with the token.',
    },
    rejectedToken: {
      id: 'integration.fetchPlaylistItemMembershipPage.rejectedToken',
      title: 'classifies a rejected upstream continuation token as an invalid YouTube response',
      condition: 'YouTube replies with HTTP 400 and invalidPageToken for the next page of a batch.',
      expectedResult:
        'Sends the same item IDs and the original page token once and returns YOUTUBE_RESPONSE_INVALID (3006).',
    },
  },
} as const satisfies CaseSuite

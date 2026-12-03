import type { CaseSuite } from '#test/cases/types'

/** Check membership across multiple pages and ID batches using the YouTube SDK. */
export const findPlaylistItemIdsInPlaylistSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist.test.ts',
  cases: {
    completeBatches: {
      id: 'integration.findPlaylistItemIdsInPlaylist.completeBatches',
      title: 'reads every page of each batch and returns only items in the requested playlist',
      condition:
        'Of 51 IDs, the first batch spans two pages with matching, missing and other-playlist items; the last ID belongs to the requested playlist.',
      expectedResult:
        'Sends three OAuth GETs with the first 50 IDs, the same 50 and their token, then the last ID without a token. Returns the matches from all three pages.',
    },
    failedBatch: {
      id: 'integration.findPlaylistItemIdsInPlaylist.failedBatch',
      title: 'returns the later batch failure without previously matched IDs',
      condition:
        'The first 50 IDs include a match, then YouTube rejects the request for the last ID with HTTP 403 and quotaExceeded.',
      expectedResult:
        'Sends exactly two OAuth GETs, returns YOUTUBE_QUOTA_EXCEEDED (3007) without partial data, and sends no delete request.',
    },
  },
} as const satisfies CaseSuite

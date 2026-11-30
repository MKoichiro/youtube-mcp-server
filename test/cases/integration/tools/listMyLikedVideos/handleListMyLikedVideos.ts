import type { CaseSuite } from '#test/cases/types'

/** Exercise the Liked videos handler through the SDK's HTTP transport. */
export const handleListMyLikedVideosSuite = {
  testFile: 'test/integration/tools/listMyLikedVideos/handleListMyLikedVideos.test.ts',
  cases: {
    pagination: {
      id: 'integration.handleListMyLikedVideos.pagination',
      title: 'looks up the Liked videos playlist before each page and reaches the API end',
      condition:
        'The first page contains a repeated video, an item without metadata, and a next token. The same channel and playlist return an empty final page.',
      expectedResult:
        'Both calls use read authorization and confirm the selection. Each sends a channel lookup followed by an OAuth request for the verified playlist and original page size. Only the continuation sends the saved token. Items keep their order, duplicates and nulls, and the final cursor is null.',
    },
    changedPlaylist: {
      id: 'integration.handleListMyLikedVideos.changedPlaylist',
      title: 'stops after the channel lookup when the Liked videos playlist changes',
      condition:
        'A successful first page supplies a cursor, but the next channel lookup returns a different playlist ID for the same channel.',
      expectedResult:
        'Returns INPUT_INVALID_PLAYLIST_CURSOR (2008) without a second item request or another selection confirmation.',
    },
    continuationFailure: {
      id: 'integration.handleListMyLikedVideos.continuationFailure',
      title: 'propagates the API failure on the next page',
      condition:
        'The second channel lookup returns the original playlist, but the item request for its saved token receives HTTP 403 with quotaExceeded.',
      expectedResult:
        'Returns YOUTUBE_QUOTA_EXCEEDED (3007) and does not confirm a successful second page.',
    },
  },
} as const satisfies CaseSuite

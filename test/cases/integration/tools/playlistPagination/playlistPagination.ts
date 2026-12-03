import type { CaseSuite } from '#test/cases/types'

/** Retrieve three pages with public cursors through the SDK and list operation. */
export const playlistPaginationSuite = {
  testFile: 'test/integration/tools/playlistPagination/playlistPagination.test.ts',
  cases: {
    myPlaylists: {
      id: 'integration.playlistPagination.myPlaylists',
      title: 'reads all owned playlists and reuses the first continuation cursor',
      condition:
        'The authenticated client receives 120 ordered playlists, including a zero and a missing item count, across three pages. The reported total is zero.',
      expectedResult:
        'The cursors retrieve 50, 50, and 20 playlists in order before a null cursor. The first cursor matches the fixed v1.0.0 cursor, which retrieves the same second page and next cursor. The other tool and another channel reject it with 2008. Each read sends one playlists.list request for the active channel.',
    },
    playlistItems: {
      id: 'integration.playlistPagination.playlistItems',
      title: 'preserves all playlist items across page boundaries and replays a continuation',
      condition:
        'A playlist URL and the active channel’s OAuth client select 120 items, including the same video under distinct entry IDs at the first page boundary and missing entry IDs, positions, video IDs or titles at the second. The reported total is zero.',
      expectedResult:
        'The three pages contain 50, 50, and 20 ordered items with four keys per row, one-based positions across pages, distinct IDs for repeated videos, and nulls for unavailable fields. Every page carries the same playlist ID. The last cursor is null. The first cursor matches the fixed v1.0.0 cursor, which retrieves the same second page and next cursor. The cursor identifies the original OAuth channel. The other tool rejects the cursor, and the playlist item handler rejects another active channel before making an HTTP request. Both failures return 2008. Each successful read sends one playlistItems.list request.',
    },
  },
} satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

const pageShapes = {
  continued: {
    label: 'nonempty continuation',
    condition: 'Rows with duplicates and nulls form a short page with a new token.',
  },
  emptyContinued: {
    label: 'empty continuation',
    condition: 'The upstream page contains no rows and supplies a new token.',
  },
  fullFinal: {
    label: 'full final page',
    condition: 'There are exactly as many rows as requested but no next token.',
  },
  emptyFinal: { label: 'empty final page', condition: 'There are no rows or next token.' },
} as const

/** Convert internal API pages into public tool pages with continuation cursors. */
export const buildPlaylistPagesSuite = {
  testFile: 'test/unit/tools/playlistPagination/buildPlaylistPages.test.ts',
  cases: {
    playlists: {
      id: 'unit.buildPlaylistPages.playlists',
      title: 'builds a public page of owned playlists',
      condition: 'The request carries a previous page token.',
      expectedResult:
        'The output schema accepts exactly the playlists and nextCursor keys. Rows retain order, duplicates, zero and unknown counts. The cursor is null on a final page or decodes to the tool, channel, original size and new token.',
      patterns: pageShapes,
    },
    items: {
      id: 'unit.buildPlaylistPages.items',
      title: 'builds a public page of playlist items',
      condition: 'The request carries a normalized playlist ID and a previous page token.',
      expectedResult:
        'Rows keep the entry ID, position in the full playlist, video ID and title, including repeated videos and nulls. The page retains the requested playlist ID. A continuation encodes that ID, the tool, channel, original size and new token.',
      patterns: {
        ...pageShapes,
        apiKeyContinued: {
          label: 'API key continuation',
          condition: 'An API key retrieves playlist items and the response has a next page token.',
          expectedResult:
            'The public page preserves the playlist ID and ordered items. Its cursor contains an explicit null channel ID, the playlist ID, tool, original size and new token.',
        },
        apiKeyFinal: {
          label: 'API key final page',
          condition: 'An API key retrieves the final page with items and no next page token.',
          expectedResult:
            'The public page preserves the playlist ID and items and has a null nextCursor.',
        },
      },
    },
    likedVideos: {
      id: 'unit.buildPlaylistPages.likedVideos',
      title: 'builds a public page of Liked videos',
      condition: 'An OAuth channel retrieves a page from its verified Liked videos playlist.',
      expectedResult:
        'Rows contain only the video ID and title, preserving duplicates, nulls and order. A next token produces a Liked videos cursor that restores the page size, new token and playlist ID for the same channel. A final page has a null cursor.',
      patterns: pageShapes,
    },
    nullLikedChannel: {
      id: 'unit.buildPlaylistPages.nullLikedChannel',
      title: 'requires an OAuth channel to issue a Liked videos cursor',
      condition: 'The item page has a next token and the supplied channel ID is null.',
      expectedResult:
        'The typed call rejects null, and encoding the next cursor with null throws ZodError at runtime.',
    },
    invalidCursor: {
      id: 'unit.buildPlaylistPages.invalidCursor',
      title: 'propagates cursor validation failures for all three tools',
      condition: 'All three builders receive an empty page with a non-null next token.',
      expectedResult: 'All three throw ZodError while encoding the next cursor.',
      patterns: {
        channel: { label: 'invalid channel', condition: 'The channel ID contains whitespace.' },
        size: { label: 'invalid page size', condition: 'The page size is zero.' },
        token: { label: 'invalid page token', condition: 'The next token is an empty string.' },
      },
    },
    invalidPlaylist: {
      id: 'unit.buildPlaylistPages.invalidPlaylist',
      title: 'rejects an invalid playlist ID during cursor construction',
      condition: 'The item page has a next token and the request playlist ID contains a slash.',
      expectedResult: 'Both item page builders propagate ZodError from cursor validation.',
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** Read items and page tokens from list API responses and diagnose invalid values. */
export const parsePlaylistResponsesSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/parsePlaylistResponses.test.ts',
  cases: {
    playlists: {
      id: 'unit.parsePlaylistResponses.playlists',
      title: 'keeps playlist order, repeated IDs and missing values',
      condition: 'The response mixes complete and incomplete playlists and supplies a next token.',
      expectedResult:
        'Returns every row in order, preserves zero, positive counts and empty titles, fills missing fields with null and keeps the token.',
    },
    items: {
      id: 'unit.parsePlaylistResponses.items',
      title: 'keeps ordered playlist items with distinct item and video IDs',
      condition:
        'Repeated rows include opaque item IDs, nested video IDs, zero-based positions, and omitted or null values.',
      expectedResult:
        'Returns four keys per row, maps item and video IDs independently, adds one to each known position, preserves duplicates and empty titles, and returns null for missing fields and the final token.',
    },
    largestPosition: {
      id: 'unit.parsePlaylistResponses.largestPosition',
      title: 'converts the largest supported zero-based position',
      condition:
        'The position is one less than the largest safe integer, the item ID is missing, and there is a next page token.',
      expectedResult:
        'Returns the largest safe integer as the one-based position, a null item ID, and the original token.',
    },
    invalidPlaylist: {
      id: 'unit.parsePlaylistResponses.invalidPlaylist',
      title: 'reports an invalid field in a playlist',
      condition: 'A valid first row precedes a second playlist with an invalid field.',
      expectedResult: 'Fails the page with code 3006 and reports the field path in the second row.',
      patterns: {
        idCharacters: {
          label: 'invalid ID characters',
          condition: 'The playlist ID starts with a space.',
        },
        idType: { label: 'numeric ID', condition: 'The playlist ID is a number.' },
        title: { label: 'numeric title', condition: 'The playlist title is a number.' },
        countString: { label: 'string count', condition: 'The item count is a numeric string.' },
        countNegative: { label: 'negative count', condition: 'The item count is negative.' },
        countFraction: { label: 'fractional count', condition: 'The item count is fractional.' },
        details: {
          label: 'invalid content details',
          condition: 'The content details are a string.',
        },
      },
    },
    invalidItem: {
      id: 'unit.parsePlaylistResponses.invalidItem',
      title: 'reports an invalid field in a playlist item',
      condition: 'A valid first row precedes a second item with an invalid field.',
      expectedResult: 'Fails the page with code 3006 and reports the field path in the second row.',
      patterns: {
        idLength: { label: 'short video ID', condition: 'The video ID is too short.' },
        idCharacters: {
          label: 'invalid ID characters',
          condition: 'The video ID has eleven characters but includes a slash.',
        },
        idType: { label: 'numeric video ID', condition: 'The video ID is a number.' },
        title: { label: 'boolean title', condition: 'The item title is a boolean.' },
        resource: { label: 'invalid resource', condition: 'The resource ID object is a number.' },
        itemIdEmpty: { label: 'empty item ID', condition: 'The playlist item ID is empty.' },
        itemIdType: { label: 'numeric item ID', condition: 'The playlist item ID is a number.' },
        positionNegative: {
          label: 'negative position',
          condition: 'The raw position is negative.',
        },
        positionFraction: {
          label: 'fractional position',
          condition: 'The raw position is fractional.',
        },
        positionString: {
          label: 'string position',
          condition: 'The raw position is a numeric string.',
        },
        positionOverflow: {
          label: 'unsafe one-based position',
          condition: 'Adding one to the raw position would exceed the largest safe integer.',
        },
      },
    },
    emptyPage: {
      id: 'unit.parsePlaylistResponses.emptyPage',
      title: 'uses the upstream token to determine whether an empty page can continue',
      condition: 'Both parsers receive an empty array and a positive total result count.',
      expectedResult: 'Returns an empty array and a null next page token.',
      patterns: {
        absent: { label: 'token absent', condition: 'The token field is missing.' },
        undefined: { label: 'undefined token', condition: 'The token is explicitly undefined.' },
        null: { label: 'null token', condition: 'The token is explicitly null.' },
        continued: {
          label: 'continued page',
          condition: 'The token contains whitespace and punctuation.',
          expectedResult: 'Returns the empty array with the unchanged token.',
        },
      },
    },
    invalidPage: {
      id: 'unit.parsePlaylistResponses.invalidPage',
      title: 'reports the location of malformed page data',
      condition: 'Both parsers receive the same malformed response.',
      expectedResult: 'Returns code 3006 with the exact path and a diagnostic message.',
      patterns: {
        root: { label: 'null response', condition: 'The response is null.' },
        absentItems: { label: 'missing items', condition: 'The items field is missing.' },
        nullItems: { label: 'null items', condition: 'The items field is null.' },
        objectItems: { label: 'items object', condition: 'The items field is an object.' },
        nullItem: { label: 'null row', condition: 'The second row is null.' },
        emptyToken: { label: 'empty token', condition: 'The next token is an empty string.' },
        tokenType: { label: 'numeric token', condition: 'The next token is a number.' },
      },
    },
    getter: {
      id: 'unit.parsePlaylistResponses.getter',
      title: 'propagates the same exception thrown by the items getter',
      condition: 'Reading the items field throws an unexpected exception.',
      expectedResult: 'The original exception escapes by identity.',
      patterns: {
        playlists: { label: 'playlists', condition: 'The response lists playlists.' },
        items: { label: 'playlist items', condition: 'The response lists playlist items.' },
      },
    },
  },
} as const satisfies CaseSuite

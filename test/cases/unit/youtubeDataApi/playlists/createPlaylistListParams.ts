import type { CaseSuite } from '#test/cases/types'

const pageSizes = {
  minimum: { label: 'minimum size', condition: 'The requested size is 1.' },
  middle: { label: 'custom size', condition: 'The requested size is 3.' },
  maximum: { label: 'maximum size', condition: 'The requested size is 50.' },
} as const

/** Verify SDK arguments for initial and continuation requests for each list type. */
export const createPlaylistListParamsSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/createPlaylistListParams.test.ts',
  cases: {
    firstPlaylists: {
      id: 'unit.createPlaylistListParams.firstPlaylists',
      title: 'builds the first request for the active channel playlists',
      condition: 'The page token is omitted.',
      expectedResult:
        'Sets mine and maxResults, requests the ID, title, item count and next token, and omits the pageToken key.',
      patterns: pageSizes,
    },
    nextPlaylists: {
      id: 'unit.createPlaylistListParams.nextPlaylists',
      title: 'continues listing the active channel playlists',
      condition: 'The caller supplies an upstream page token.',
      expectedResult:
        'Keeps the ownership filter, fields and requested size, and passes the token unchanged.',
      patterns: pageSizes,
    },
    firstChannelPlaylists: {
      id: 'unit.createPlaylistListParams.firstChannelPlaylists',
      title: 'builds the first playlist request for the specified channel',
      condition: 'The caller supplies a resolved channel ID, a size of 1 and no page token.',
      expectedResult:
        'Sets channelId and maxResults, requests the ID, title, privacy status, item count and next token, and omits both mine and pageToken.',
    },
    nextChannelPlaylists: {
      id: 'unit.createPlaylistListParams.nextChannelPlaylists',
      title: 'continues listing playlists for the specified channel',
      condition: 'The caller supplies a resolved channel ID, a size of 50 and an upstream token.',
      expectedResult:
        'Keeps the channel filter and fields, sets maxResults to 50, and passes the exact token including whitespace and punctuation.',
    },
    firstItems: {
      id: 'unit.createPlaylistListParams.firstItems',
      title: 'builds the first request for items in the specified playlist',
      condition: 'The caller supplies a playlist ID and omits the page token.',
      expectedResult:
        'Sets playlistId and maxResults, requests the playlist item ID, position, video ID, title and next token, and omits the pageToken key.',
      patterns: pageSizes,
    },
    nextItems: {
      id: 'unit.createPlaylistListParams.nextItems',
      title: 'continues listing items in the specified playlist',
      condition: 'The caller supplies the playlist ID and an upstream page token.',
      expectedResult:
        'Keeps the playlist ID, fields and requested size, and passes the token unchanged.',
      patterns: pageSizes,
    },
  },
} as const satisfies CaseSuite

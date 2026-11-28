import type { CaseSuite } from '#test/cases/types'

/** Resolve request conditions from initial playlist or item inputs and from continuation cursors. */
export const resolvePlaylistPageRequestSuite = {
  testFile: 'test/unit/tools/playlistPagination/resolvePlaylistPageRequest.test.ts',
  cases: {
    firstPlaylists: {
      id: 'unit.resolvePlaylistPageRequest.firstPlaylists',
      title: 'resolves the first page of playlists',
      condition: 'The caller starts a playlist listing without a cursor.',
      expectedResult: 'Returns only the page size, using 50 when the caller omits it.',
      patterns: {
        defaultSize: { label: 'default', condition: 'The input object is empty.' },
        minimum: { label: 'minimum', condition: 'The requested page size is 1.' },
        maximum: { label: 'maximum', condition: 'The requested page size is 50.' },
      },
    },
    firstItems: {
      id: 'unit.resolvePlaylistPageRequest.firstItems',
      title: 'resolves the first page of playlist items',
      condition: 'The caller provides a playlist without a cursor.',
      expectedResult: 'Returns the normalized playlist ID and page size, omitting the page token.',
      patterns: {
        direct: {
          label: 'direct ID',
          condition: 'The caller supplies a raw ID and omits the page size.',
        },
        url: {
          label: 'shared URL',
          condition:
            'The URL has an encoded list ID and a share parameter. The caller requests three items.',
        },
      },
    },
    invalidPlaylist: {
      id: 'unit.resolvePlaylistPageRequest.invalidPlaylist',
      title: 'preserves the invalid playlist failure',
      condition: 'The first page request has a playlist string that cannot be normalized.',
      expectedResult: 'Returns INPUT_INVALID_PLAYLIST with public code 2007.',
      patterns: {
        empty: { label: 'empty', condition: 'The playlist string is empty.' },
        unsupported: { label: 'unsupported URL', condition: 'The URL names an unsupported host.' },
      },
    },
    continuation: {
      id: 'unit.resolvePlaylistPageRequest.continuation',
      title: 'restores the original page conditions',
      condition: 'The cursor belongs to the current tool and channel. The stored page size is 7.',
      expectedResult:
        'Returns the stored size and the exact upstream token, including its whitespace and punctuation.',
      patterns: {
        playlists: { label: 'playlists', condition: 'The tool lists playlists.' },
        items: {
          label: 'playlist items',
          condition: 'The tool lists playlist items.',
          expectedResult:
            'Returns the original playlist ID, page size, and unmodified upstream token.',
        },
      },
    },
    invalidCursor: {
      id: 'unit.resolvePlaylistPageRequest.invalidCursor',
      title: 'rejects a cursor that cannot be decoded',
      condition: 'Each tool receives a cursor string without any first page fields.',
      expectedResult: 'Both tools return INPUT_INVALID_PLAYLIST_CURSOR with public code 2008.',
      patterns: {
        empty: { label: 'empty', condition: 'The cursor is an empty string.' },
        malformed: { label: 'malformed', condition: 'The cursor does not encode a valid payload.' },
      },
    },
    mismatch: {
      id: 'unit.resolvePlaylistPageRequest.mismatch',
      title: 'rejects a cursor belonging to another tool or channel',
      condition:
        'The cursor decodes successfully, but the current request differs from its origin.',
      expectedResult: 'Returns INPUT_INVALID_PLAYLIST_CURSOR with public code 2008.',
      patterns: {
        itemsToPlaylists: {
          label: 'items cursor for playlists',
          condition: 'The channel matches, but a playlists request receives an items cursor.',
        },
        playlistsToItems: {
          label: 'playlists cursor for items',
          condition: 'The channel matches, but an items request receives a playlists cursor.',
        },
        playlistsChannel: {
          label: 'other channel for playlists',
          condition: 'The tool matches, but the active channel ID differs in case.',
        },
        itemsChannel: {
          label: 'other channel for items',
          condition: 'The tool matches, but the active channel ID differs in case.',
        },
      },
    },
  },
} as const satisfies CaseSuite

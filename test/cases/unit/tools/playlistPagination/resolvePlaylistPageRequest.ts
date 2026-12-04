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
    firstLikedVideos: {
      id: 'unit.resolvePlaylistPageRequest.firstLikedVideos',
      title: 'resolves the first page of Liked videos',
      condition: 'The caller starts a Liked videos listing without a cursor.',
      expectedResult:
        'Returns only request.pageSize. The first page has no page token or playlist ID to verify.',
      patterns: {
        defaultSize: { label: 'default', condition: 'The input is empty. The page size is 50.' },
        minimum: { label: 'minimum', condition: 'The caller requests one item.' },
        maximum: { label: 'maximum', condition: 'The caller requests fifty items.' },
      },
    },
    firstItems: {
      id: 'unit.resolvePlaylistPageRequest.firstItems',
      title: 'resolves the first page of playlist items',
      condition: 'The caller provides a playlist without a cursor.',
      expectedResult:
        'The request contains the normalized playlist ID and page size. Both the page token and the outer cursorChannelId field are absent.',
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
      condition: 'The cursor belongs to the requested tool. The stored page size is 7.',
      expectedResult:
        'Returns the stored size and the exact upstream token, including its whitespace and punctuation.',
      patterns: {
        playlists: {
          label: 'playlists',
          condition: 'The tool lists playlists for the channel in the cursor.',
        },
        likedVideos: {
          label: 'Liked videos',
          condition:
            'The cursor identifies the selected channel and its previous Liked videos playlist.',
          expectedResult:
            'Returns the size and exact page token inside request, and the stored ID in cursorPlaylistId for a separate comparison.',
        },
        items: {
          label: 'OAuth playlist items',
          condition: 'The playlist item cursor carries the original OAuth channel ID.',
          expectedResult:
            'Returns the playlist ID, page size, and unmodified page token inside request, with the original channel ID in cursorChannelId.',
        },
        apiKeyItems: {
          label: 'API-key playlist items',
          condition: 'The playlist item cursor has an explicit null channel ID.',
          expectedResult:
            'Returns the playlist ID, page size, and unmodified page token inside request, with an explicit null cursorChannelId.',
        },
      },
    },
    channelPlaylistsContinuation: {
      id: 'unit.resolvePlaylistPageRequest.channelPlaylistsContinuation',
      title: 'restores the next page of public channel playlists',
      condition: 'The cursor stores a target channel ID, a page size, and an opaque YouTube token.',
      expectedResult:
        'Returns the target ID as channelId, the stored page size, and the exact token including whitespace and punctuation.',
      patterns: {
        minimum: { label: 'minimum', condition: 'The stored page size is 1.' },
        maximum: { label: 'maximum', condition: 'The stored page size is 50.' },
      },
    },
    invalidCursor: {
      id: 'unit.resolvePlaylistPageRequest.invalidCursor',
      title: 'rejects a cursor that cannot be decoded',
      condition: 'Each tool receives a cursor string without any first page fields.',
      expectedResult:
        'All four resolvers return INPUT_INVALID_PLAYLIST_CURSOR with public code 2008.',
      patterns: {
        empty: { label: 'empty', condition: 'The cursor is an empty string.' },
        malformed: { label: 'malformed', condition: 'The cursor does not encode a valid payload.' },
        missingTargetChannel: {
          label: 'missing public channel playlists target',
          condition: 'The public channel playlists payload omits targetChannelId.',
        },
        nullLikedChannel: {
          label: 'null channel for Liked videos',
          condition: 'The Liked videos cursor contains an explicit null channel ID.',
        },
        missingLikedPlaylist: {
          label: 'missing Liked videos playlist ID',
          condition: 'The Liked videos cursor omits the playlist ID used for comparison.',
        },
        missingChannel: {
          label: 'missing channel ID',
          condition: 'The serialized playlist item cursor omits the channelId key.',
        },
      },
    },
    mismatch: {
      id: 'unit.resolvePlaylistPageRequest.mismatch',
      title: 'rejects a cursor from a different tool or channel',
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
          condition: 'An items request receives a playlists cursor.',
        },
        likedToPlaylists: {
          label: 'liked videos cursor for owned playlists',
          condition:
            'The channel matches, but the owned playlists request receives a liked videos cursor.',
        },
        likedToItems: {
          label: 'liked videos cursor for playlist items',
          condition:
            'A playlist items request receives a liked videos cursor with a valid playlist ID.',
        },
        playlistsToLiked: {
          label: 'owned playlists cursor for Liked videos',
          condition: 'The channel matches, but the cursor belongs to the owned playlists tool.',
        },
        itemsToLiked: {
          label: 'OAuth playlist items cursor for Liked videos',
          condition: 'The channel matches, but the cursor belongs to the playlist items tool.',
        },
        apiKeyItemsToLiked: {
          label: 'API-key playlist items cursor for Liked videos',
          condition: 'A Liked videos request receives an API-key cursor for playlist items.',
        },
        playlistsToChannelPlaylists: {
          label: 'owned playlists cursor for public channel playlists',
          condition: 'The public listing receives an owned playlists cursor.',
        },
        likedToChannelPlaylists: {
          label: 'Liked videos cursor for public channel playlists',
          condition: 'The public listing receives a Liked videos cursor.',
        },
        itemsToChannelPlaylists: {
          label: 'OAuth playlist items cursor for public channel playlists',
          condition:
            'The public listing receives a playlist items cursor bound to an OAuth channel.',
        },
        apiKeyItemsToChannelPlaylists: {
          label: 'API-key playlist items cursor for public channel playlists',
          condition: 'The public listing receives a playlist items cursor with a null channel ID.',
        },
        channelPlaylistsToPlaylists: {
          label: 'public channel playlists cursor for owned playlists',
          condition:
            'The active channel owns the public listing, but the cursor belongs to the public channel playlists tool.',
        },
        channelPlaylistsToItems: {
          label: 'public channel playlists cursor for playlist items',
          condition:
            'A playlist items request receives an API-key cursor for public channel playlists.',
        },
        channelPlaylistsToLiked: {
          label: 'public channel playlists cursor for Liked videos',
          condition:
            'The public listing targets the active channel, but the cursor does not belong to the Liked videos tool.',
        },
        likedChannel: {
          label: 'other channel for Liked videos',
          condition: 'The cursor belongs to Liked videos, but the channel ID differs in case.',
        },
        playlistsChannel: {
          label: 'other channel for playlists',
          condition: 'The tool matches, but the active channel ID differs in case.',
        },
      },
    },
  },
} as const satisfies CaseSuite

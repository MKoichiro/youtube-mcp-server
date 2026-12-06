import type { CaseSuite } from '#test/cases/types'

/** Check the single-entry lookup that supplies a verified video reference for a move. */
export const fetchPlaylistItemForMoveSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistItemForMove.test.ts',
  cases: {
    lookup: {
      id: 'unit.fetchPlaylistItemForMove.lookup',
      title: 'looks up the selected entry with the active OAuth client',
      condition: 'The tool supplies a playlist ID and one entry ID.',
      expectedResult:
        'Sends one GET filtered by the exact entry ID, requesting only the continuation token, item ID, playlist ID and video reference.',
      patterns: {
        found: {
          label: 'matching entry',
          condition: 'The matching entry includes extra metadata.',
          expectedResult:
            'Returns found with only the verified item ID, containing playlist ID and video reference after one OAuth GET by item ID.',
        },
        empty: {
          label: 'missing entry',
          condition: 'The complete response has no entries and a null continuation token.',
          expectedResult: 'Returns notFound without an item after one OAuth GET by item ID.',
        },
        different: {
          label: 'different playlist',
          condition: 'The requested entry belongs to another playlist.',
          expectedResult:
            'Returns differentPlaylist without an item after one OAuth GET by item ID.',
        },
      },
    },
    invalidPage: {
      id: 'unit.fetchPlaylistItemForMove.invalidPage',
      title: 'rejects a page that does not resolve the single entry',
      condition: 'YouTube returns an unusable or incomplete page for the requested entry.',
      expectedResult:
        'Returns error 3006 with the affected field path and no lookup result after one request.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The items array is absent.' },
        multiple: {
          label: 'multiple entries',
          condition: 'Two entries containing the same video include the requested entry.',
        },
        wrongOccurrence: {
          label: 'another occurrence',
          condition:
            'The returned entry is in the correct playlist and contains the same video but has a different entry ID.',
        },
        continuedMatch: {
          label: 'continuation with a match',
          condition: 'The page has the requested entry and a continuation token.',
        },
        continuedEmpty: {
          label: 'continuation with no rows',
          condition: 'An empty page has a continuation token.',
        },
      },
    },
    invalidItem: {
      id: 'unit.fetchPlaylistItemForMove.invalidItem',
      title: 'rejects malformed fields required for a move',
      condition: 'The lookup returns one row.',
      expectedResult:
        'Returns error 3006 with the field path of the malformed item and no lookup result after one request.',
      patterns: {
        missingId: { label: 'missing item ID', condition: 'The row omits its item ID.' },
        missingSnippet: { label: 'missing snippet', condition: 'The row omits its snippet.' },
        missingPlaylist: {
          label: 'missing playlist ID',
          condition: 'The snippet omits the playlist ID.',
        },
        invalidPlaylist: {
          label: 'malformed playlist ID',
          condition: 'The playlist ID contains a slash.',
        },
        missingReference: {
          label: 'missing resource',
          condition: 'The snippet omits the resource ID object.',
        },
        missingKind: {
          label: 'missing resource kind',
          condition: 'The video reference omits its kind.',
        },
        wrongKind: {
          label: 'wrong resource kind',
          condition: 'The reference identifies a channel.',
        },
        missingVideo: {
          label: 'missing video ID',
          condition: 'The video reference omits the video ID.',
        },
        invalidVideo: { label: 'malformed video ID', condition: 'The video ID is too short.' },
      },
    },
    requestFailure: {
      id: 'unit.fetchPlaylistItemForMove.requestFailure',
      title: 'preserves the upstream request failure',
      condition: 'The OAuth request receives a quota rejection from YouTube.',
      expectedResult: 'Returns the original quota failure object after one request.',
    },
    alreadyAborted: {
      id: 'unit.fetchPlaylistItemForMove.alreadyAborted',
      title: 'honors cancellation before dispatch',
      condition: 'The signal is already aborted.',
      expectedResult: 'Rejects with the original reason and makes no request.',
    },
    cancelled: {
      id: 'unit.fetchPlaylistItemForMove.cancelled',
      title: 'gives cancellation precedence after the request',
      condition: 'The caller aborts just as the shared request finishes.',
      expectedResult:
        'Rejects with the original cancellation reason after one call to the shared request.',
      patterns: {
        success: {
          label: 'matching row',
          condition: 'The shared request resolves with the selected entry.',
        },
        failure: {
          label: 'failed request',
          condition: 'The shared request resolves with a network failure.',
        },
      },
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** Check selected entry removal from the tool handlers through the YouTube SDK. */
export const handleRemoveVideosFromPlaylistSuite = {
  testFile:
    'test/integration/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.test.ts',
  cases: {
    searchThenRemove: {
      id: 'integration.handleRemoveVideosFromPlaylist.searchThenRemove',
      title: 'removes the chosen occurrences after the playlist has been reordered',
      condition:
        'A search finds two occurrences of one video and another video. The user chooses the later occurrence and the other video, repeats an ID, and the playlist order changes.',
      expectedResult:
        'The same two entry IDs are checked and deleted once in selection order. The earlier occurrence and an unselected video remain.',
    },
    deletionRace: {
      id: 'integration.handleRemoveVideosFromPlaylist.deletionRace',
      title: 'continues after a missing entry is rejected at deletion time',
      condition:
        'The lookup returns two members in reverse order, omits one ID and assigns another to a different playlist. The first deletion returns 404 playlistItemNotFound.',
      expectedResult:
        'Only members receive DELETE, in input order. The first yields failed/3306, the last is removed, absent entries are notFound and the MCP result is successful.',
    },
    disconnectedAfterFirst: {
      id: 'integration.handleRemoveVideosFromPlaylist.disconnectedAfterFirst',
      title: 'preserves the first removal when the second DELETE loses its connection',
      condition:
        'The loopback server confirms all three entries, answers the first DELETE with 204, and closes the socket upon receiving the second DELETE.',
      expectedResult:
        'Returns removed, unconfirmed (3304), and notExecuted in order. The receiving server records only the first two DELETE requests, once each.',
    },
    stopped: {
      id: 'integration.handleRemoveVideosFromPlaylist.stopped',
      title: 'returns a partial result after stopping at the second deletion',
      condition:
        'The first deletion succeeds and the second fails. One absent entry and one verified member follow.',
      expectedResult:
        'The error result retains the first success and the known absence. The stopping row has the same error as stopReason. The last entry remains unsent.',
      patterns: {
        forbidden: {
          label: 'access rejected',
          condition: 'YouTube returns 403 playlistItemsNotAccessible.',
        },
        unknownRejection: {
          label: '404 without a reason',
          condition: 'YouTube returns 404 without playlistItemNotFound.',
        },
        uncertain: {
          label: 'outcome unconfirmed',
          condition: 'YouTube returns HTTP 503 after dispatch.',
        },
      },
    },
    batches: {
      id: 'integration.handleRemoveVideosFromPlaylist.batches',
      title: 'resolves both membership batches before sending any deletion',
      condition:
        'The input selects 51 different entries. YouTube confirms the first 50 in reverse order.',
      expectedResult:
        'The handler sends two membership requests before making any deletion decision, and returns one result per ID in input order.',
      patterns: {
        complete: {
          label: 'both batches complete',
          condition: 'The last ID also belongs to the playlist.',
          expectedResult:
            'All 51 deletions follow the second lookup, in input order. The result is successful.',
        },
        failed: {
          label: 'last batch rejected',
          condition: 'The final lookup returns a quota error.',
          expectedResult:
            'The result carries error 3007 and all 51 entries are notExecuted. No deletion or pre-dispatch check runs.',
        },
      },
    },
  },
} as const satisfies CaseSuite

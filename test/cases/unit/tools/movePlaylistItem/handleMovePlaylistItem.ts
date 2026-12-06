import type { CaseSuite } from '#test/cases/types'

/** Verify how a playlist move is prepared and how its result is reported. */
export const handleMovePlaylistItemSuite = {
  testFile: 'test/unit/tools/movePlaylistItem/handleMovePlaylistItem.test.ts',
  cases: {
    moved: {
      id: 'unit.handleMovePlaylistItem.moved',
      title: 'moves the selected occurrence on the original channel',
      condition:
        'The playlist contains two entries for one video. The caller selects the later entry by its ID.',
      expectedResult:
        'Checks write access, ownership with the item count, then membership. Passes the verified entry, one-based position and original channel to one move. Returns the normalized playlist ID, entry ID, confirmed position and a null error.',
      patterns: {
        same: {
          label: 'unchanged position',
          condition:
            'The playlist URL identifies the entry at position two and the caller requests position two again.',
        },
        first: {
          label: 'first position',
          condition: 'The playlist URL and position one are supplied.',
        },
        last: {
          label: 'last position',
          condition: 'The raw playlist ID and the last valid position of five are supplied.',
        },
      },
    },
    invalidReference: {
      id: 'unit.handleMovePlaylistItem.invalidReference',
      title: 'rejects an invalid playlist reference before requesting access',
      condition: 'The reference cannot be normalized to a playlist ID.',
      expectedResult: 'Returns error 2007 without a result body and calls no dependency.',
    },
    preparationFailure: {
      id: 'unit.handleMovePlaylistItem.preparationFailure',
      title: 'preserves an error during move preparation',
      condition: 'A preparation step returns an application error.',
      expectedResult:
        'Stops at the failed step and returns the original error with a notExecuted result identifying the target and its public error.',
      patterns: {
        authorization: { label: 'authorization', condition: 'Write authorization fails.' },
        ownership: { label: 'ownership', condition: 'The ownership check fails.' },
        lookup: { label: 'lookup', condition: 'The entry lookup returns an error.' },
      },
    },
    outOfRange: {
      id: 'unit.handleMovePlaylistItem.outOfRange',
      title: 'stops at the ownership check when the destination is outside the playlist',
      condition: 'The requested position exceeds the item count returned with the owned playlist.',
      expectedResult:
        'Returns notExecuted with code 3311 and the applicable destination guidance. Skips the entry lookup and the move.',
      patterns: {
        empty: { label: 'empty playlist', condition: 'The owned playlist has no entries.' },
        beyondEnd: {
          label: 'past the last position',
          condition: 'Position six is requested in a playlist with five entries.',
        },
      },
    },
    missingEntry: {
      id: 'unit.handleMovePlaylistItem.missingEntry',
      title: 'reports why the selected entry cannot be moved',
      condition: 'The lookup completes without finding the entry in the owned playlist.',
      expectedResult:
        'Returns notExecuted with code 3311 and guidance specific to the lookup outcome, and skips the move.',
      patterns: {
        notFound: { label: 'absent entry', condition: 'The lookup found no matching item ID.' },
        differentPlaylist: {
          label: 'different playlist',
          condition: 'The entry belongs to another playlist.',
        },
      },
    },
    moveFailure: {
      id: 'unit.handleMovePlaylistItem.moveFailure',
      title: 'returns the reported move outcome with the original error',
      condition: 'The move dependency reports an unsuccessful outcome for the verified entry.',
      expectedResult:
        'Preserves the status and error instance. Returns the target IDs and public code and message, omits the position and makes no second move call.',
      patterns: {
        notExecuted: {
          label: 'stopped before dispatch',
          condition: 'The selected channel changes before the write.',
        },
        failed: { label: 'move rejected', condition: 'YouTube rejects the dispatched move.' },
        unconfirmed: {
          label: 'unknown effect',
          condition: 'The result of the dispatched move cannot be confirmed.',
        },
      },
    },
    cancelled: {
      id: 'unit.handleMovePlaylistItem.cancelled',
      title: 'propagates cancellation before starting another operation',
      condition: 'The request signal is aborted before entry or as a dependency returns.',
      expectedResult: 'Rejects with the original cancellation reason and makes no further calls.',
      patterns: {
        before: { label: 'before authorization', condition: 'The signal is already aborted.' },
        authorization: {
          label: 'at authorization',
          condition: 'The signal is aborted during authorization.',
        },
        ownership: {
          label: 'at ownership',
          condition: 'The signal is aborted during the ownership check.',
        },
        lookup: { label: 'at lookup', condition: 'The signal is aborted during the entry lookup.' },
        move: { label: 'at move', condition: 'The signal is aborted during the move.' },
      },
    },
    unexpected: {
      id: 'unit.handleMovePlaylistItem.unexpected',
      title: 'propagates an unexpected dependency exception',
      condition: 'A dependency rejects its promise with an unexpected exception.',
      expectedResult: 'Rejects with that same exception and starts no further move.',
      patterns: {
        authorization: { label: 'authorization', condition: 'The provider throws.' },
        ownership: { label: 'ownership', condition: 'The ownership check throws.' },
        lookup: { label: 'lookup', condition: 'The entry lookup throws.' },
        move: { label: 'move', condition: 'The move throws.' },
      },
    },
  },
} as const satisfies CaseSuite

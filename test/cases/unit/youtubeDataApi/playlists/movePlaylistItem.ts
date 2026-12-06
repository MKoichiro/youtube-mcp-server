import type { CaseSuite } from '#test/cases/types'

/** Verify how a single item move is dispatched and how it handles selection, outcomes and cancellation. */
export const movePlaylistItemSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/movePlaylistItem.test.ts',
  cases: {
    dispatch: {
      id: 'unit.movePlaylistItem.dispatch',
      title: 'moves the verified occurrence after the selected channel is confirmed',
      condition:
        'The channel check remains pending and then succeeds. YouTube confirms a move to the first position.',
      expectedResult:
        'Waits for confirmation, passes the original signal to the transport, and sends one snippet update with the exact item ID, playlist ID, video reference and zero-based position. Only the fields needed for confirmation are requested. Returns moved with position one.',
    },
    notExecuted: {
      id: 'unit.movePlaylistItem.notExecuted',
      title: 'returns the channel check error before dispatch',
      condition: 'The channel selected at the start cannot be confirmed.',
      expectedResult:
        'Returns notExecuted with the original error. Neither the transport nor the SDK is called.',
      patterns: {
        changed: { label: 'changed channel', condition: 'The selected channel has changed.' },
        locked: { label: 'locked store', condition: 'The credential store is locked.' },
      },
    },
    rejected: {
      id: 'unit.movePlaylistItem.rejected',
      title: 'returns a move rejection with its public reason',
      condition: 'YouTube responds with HTTP 400 and manualSortRequired.',
      expectedResult:
        'Returns failed and error 3310 carrying the manual ordering reason after one update.',
    },
    unconfirmed: {
      id: 'unit.movePlaylistItem.unconfirmed',
      title: 'preserves uncertainty when the connection fails',
      condition: 'The SDK update rejects without an HTTP response.',
      expectedResult:
        'Returns unconfirmed and error 3304 identifying the moved item. Drops the private cause and sends no second update.',
    },
    preAborted: {
      id: 'unit.movePlaylistItem.preAborted',
      title: 'honors cancellation before checking the channel',
      condition: 'The request signal is already aborted.',
      expectedResult:
        'Rejects with the same reason without checking the selection or sending an update.',
    },
    cancelledAtCheck: {
      id: 'unit.movePlaylistItem.cancelledAtCheck',
      title: 'honors cancellation as the channel check settles',
      condition: 'The caller aborts before the move processes the result of the check.',
      expectedResult:
        'Rejects with the original cancellation reason and never calls the transport or the SDK.',
      patterns: {
        confirmed: {
          label: 'successful check',
          condition: 'The check confirms the selected channel.',
        },
        refused: { label: 'failed check', condition: 'The check reports a channel change.' },
      },
    },
    cancelledAfterSend: {
      id: 'unit.movePlaylistItem.cancelledAfterSend',
      title: 'honors cancellation as the transport returns',
      condition:
        'The signal is aborted after the transport reads a matching HTTP 200 response and before the move consumes it.',
      expectedResult: 'Rejects with the original reason after exactly one update.',
    },
    setupFailure: {
      id: 'unit.movePlaylistItem.setupFailure',
      title: 'propagates an unexpected setup exception',
      condition: 'An unexpected exception occurs before the SDK receives an update.',
      expectedResult: 'Propagates the same exception with no SDK update or retry.',
      patterns: {
        check: { label: 'selection check', condition: 'The selection check throws unexpectedly.' },
        transport: {
          label: 'transport setup',
          condition: 'The transport throws after a successful check.',
        },
      },
    },
  },
} as const satisfies CaseSuite

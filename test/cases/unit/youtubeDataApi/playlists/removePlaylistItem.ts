import type { CaseSuite } from '#test/cases/types'

/** Verify channel confirmation, one-item dispatch, result classification and cancellation. */
export const removePlaylistItemSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/removePlaylistItem.test.ts',
  cases: {
    removed: {
      id: 'unit.removePlaylistItem.removed',
      title: 'removes exactly the confirmed item',
      condition:
        'The selected channel confirmation remains pending before it succeeds. The SDK then returns HTTP 204.',
      expectedResult:
        'Waits for confirmation before dispatch, forwards the original signal to the transport, sends the exact opaque item ID once on that channel with redirects and retries disabled, and returns removed.',
    },
    notExecuted: {
      id: 'unit.removePlaylistItem.notExecuted',
      title: 'stops before dispatch when the channel check fails',
      condition: 'The channel selected at the start cannot be confirmed.',
      expectedResult:
        'Returns notExecuted with operation scope and the exact error from confirmation. Neither the transport nor the SDK is called.',
      patterns: {
        changed: { label: 'changed channel', condition: 'The selected channel has changed.' },
        locked: { label: 'locked store', condition: 'The credential store cannot be accessed.' },
      },
    },
    rejected: {
      id: 'unit.removePlaylistItem.rejected',
      title: 'returns the mapped error and continuation scope for a rejection',
      condition: 'YouTube returns an explicit HTTP rejection with private diagnostics.',
      expectedResult:
        'Calls the SDK once, returns failed with the mapped public code and scope, and excludes the private provider message.',
      patterns: {
        missing: {
          label: 'missing item',
          condition: 'HTTP 404 with playlistItemNotFound maps to 3306 with item scope.',
        },
        otherNotFound: {
          label: '404 without the reason',
          condition:
            'HTTP 404 without a recognized Google reason maps to 3003 with operation scope.',
        },
        denied: {
          label: 'access denied',
          condition: 'HTTP 403 with playlistItemsNotAccessible maps to 3305 with operation scope.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.removePlaylistItem.unconfirmed',
      title: 'stops after an uncertain removal',
      condition: 'The SDK request rejects without a usable response after dispatch.',
      expectedResult:
        'Returns unconfirmed with operation scope and 3304 pointing to the target playlist, drops the internal cause and does not resend.',
    },
    preAborted: {
      id: 'unit.removePlaylistItem.preAborted',
      title: 'honors cancellation before the channel check',
      condition: 'The caller supplies an already aborted signal.',
      expectedResult:
        'Rejects with the original cancellation reason without a channel check or an SDK request.',
    },
    cancelledAtCheck: {
      id: 'unit.removePlaylistItem.cancelledAtCheck',
      title: 'honors cancellation as the channel check resolves',
      condition: 'The caller aborts before processing the check result.',
      expectedResult: 'Rejects with the same reason without an SDK request.',
      patterns: {
        confirmed: {
          label: 'successful check',
          condition: 'The check confirms the selected channel.',
        },
        refused: { label: 'failed check', condition: 'The check reports a channel change.' },
      },
    },
    cancelledAfterSend: {
      id: 'unit.removePlaylistItem.cancelledAfterSend',
      title: 'honors cancellation after dispatch but before classification',
      condition: 'The caller aborts after the transport obtains the SDK response.',
      expectedResult:
        'Rejects with the same reason, skips response classification, and makes no second request.',
      patterns: {
        confirmed: { label: 'no content', condition: 'YouTube returns HTTP 204.' },
        rejected: { label: 'explicit refusal', condition: 'YouTube returns HTTP 403.' },
        uncertain: { label: 'service unavailable', condition: 'YouTube returns HTTP 503.' },
      },
    },
    setupFailure: {
      id: 'unit.removePlaylistItem.setupFailure',
      title: 'propagates an unexpected setup exception',
      condition: 'The operation raises an unexpected exception before an SDK request is made.',
      expectedResult: 'Rejects with the same error without dispatch or another attempt.',
      patterns: {
        check: {
          label: 'channel check exception',
          condition: 'The channel check rejects unexpectedly.',
        },
        transport: {
          label: 'transport setup exception',
          condition: 'The transport fails during setup after the check succeeds.',
        },
      },
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** Verify selection, dispatch and cancellation for deleting a whole playlist. */
export const deletePlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/deletePlaylist.test.ts',
  cases: {
    dispatch: {
      id: 'unit.deletePlaylist.dispatch',
      title: 'waits for channel confirmation before deleting the playlist',
      condition: 'The selection check completes later and the transport reports HTTP 204.',
      expectedResult:
        'Waits for the check, passes the original signal to the transport, and invokes playlists.delete once on the selected client with only the ID and the supplied options plus redirect protection. Classifies the response for that method and returns deleted.',
    },
    notExecuted: {
      id: 'unit.deletePlaylist.notExecuted',
      title: 'preserves the selection error without dispatching',
      condition: 'The selected channel cannot be confirmed.',
      expectedResult: 'Returns notExecuted with the same error instance and sends no request.',
      patterns: {
        changed: { label: 'changed channel', condition: 'Another channel was selected.' },
        locked: { label: 'locked store', condition: 'The credential store is locked.' },
      },
    },
    preAborted: {
      id: 'unit.deletePlaylist.preAborted',
      title: 'honors cancellation before checking the channel',
      condition: 'The caller supplies an already aborted signal.',
      expectedResult: 'Rejects with the original reason without checking selection or dispatching.',
    },
    cancelledAtCheck: {
      id: 'unit.deletePlaylist.cancelledAtCheck',
      title: 'checks cancellation before processing the selection result',
      condition: 'The caller aborts as selection confirmation completes.',
      expectedResult: 'Propagates the original cancellation reason without dispatching.',
      patterns: {
        confirmed: { label: 'selected channel confirmed', condition: 'The check succeeds.' },
        refused: { label: 'selected channel changed', condition: 'The check returns a failure.' },
      },
    },
    cancelledAfterSend: {
      id: 'unit.deletePlaylist.cancelledAfterSend',
      title: 'checks cancellation before classifying the transport result',
      condition: 'The caller aborts before the transport result can be processed.',
      expectedResult:
        'Rejects with the same reason after a single dispatch and skips classification.',
      patterns: {
        deleted: { label: 'no content', condition: 'The transport reports HTTP 204.' },
        rejected: { label: 'rejected request', condition: 'The transport reports HTTP 404.' },
        unknown: {
          label: 'unreadable response',
          condition: 'Reading the HTTP 503 response fails.',
        },
      },
    },
    setupFailure: {
      id: 'unit.deletePlaylist.setupFailure',
      title: 'propagates an unexpected setup exception',
      condition: 'A dependency rejects unexpectedly before an SDK request is made.',
      expectedResult: 'Propagates the original error without classifying a response or retrying.',
      patterns: {
        check: { label: 'selection failure', condition: 'The channel check throws.' },
        transport: {
          label: 'transport failure',
          condition: 'Transport setup throws after selection succeeds.',
        },
      },
    },
  },
} as const satisfies CaseSuite

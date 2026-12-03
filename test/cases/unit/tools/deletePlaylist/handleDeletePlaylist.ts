import type { CaseSuite } from '#test/cases/types'

/** Verify the ordering of playlist deletion operations and their public results. */
export const handleDeletePlaylistSuite = {
  testFile: 'test/unit/tools/deletePlaylist/handleDeletePlaylist.test.ts',
  cases: {
    deleted: {
      id: 'unit.handleDeletePlaylist.deleted',
      title: 'deletes the normalized playlist using the authorized channel',
      condition: 'Write authorization, the ownership check and deletion all succeed.',
      expectedResult:
        'Requests write access once, confirms ownership and submits one deletion with the same channel and signal. Returns the normalized ID, status deleted and a null error.',
      patterns: {
        id: { label: 'raw ID', condition: 'The reference is a playlist ID.' },
        url: { label: 'playlist URL', condition: 'The playlist URL identifies the same target.' },
      },
    },
    invalidReference: {
      id: 'unit.handleDeletePlaylist.invalidReference',
      title: 'returns an input error before requesting access',
      condition: 'The supplied reference cannot be normalized to a playlist ID.',
      expectedResult: 'Returns error 2007 without a result body or any dependency call.',
    },
    preparationFailure: {
      id: 'unit.handleDeletePlaylist.preparationFailure',
      title: 'preserves the original error when deletion cannot start',
      condition: 'Authorization or the ownership check returns an application error.',
      expectedResult:
        'Stops at that dependency without calling deletion. Retains the original error and reports the normalized ID, status notExecuted and only the public code and message.',
      patterns: {
        authorization: { label: 'authorization denied', condition: 'Write access is unavailable.' },
        ownership: {
          label: 'ownership not confirmed',
          condition: 'The target is absent from the owned playlists.',
        },
      },
    },
    deletionFailure: {
      id: 'unit.handleDeletePlaylist.deletionFailure',
      title: 'forwards the deletion outcome and the original application error',
      condition: 'The deletion dependency returns an unsuccessful outcome.',
      expectedResult:
        'Returns the same error instance and the normalized ID with the reported status and public error details. Calls deletion only once.',
      patterns: {
        notExecuted: {
          label: 'channel changed',
          condition: 'The selection changes before dispatch.',
        },
        failed: { label: 'missing at deletion', condition: 'YouTube rejects the sent deletion.' },
        unconfirmed: { label: 'unknown effect', condition: 'The deletion cannot be confirmed.' },
      },
    },
    cancelled: {
      id: 'unit.handleDeletePlaylist.cancelled',
      title: 'gives cancellation precedence at every asynchronous boundary',
      condition: 'The request signal is aborted before entry or while waiting for a dependency.',
      expectedResult:
        'Rejects with the original cancellation reason and starts no further operation.',
      patterns: {
        before: { label: 'before authorization', condition: 'The signal is already aborted.' },
        authorization: {
          label: 'after authorization',
          condition: 'Authorization returns a failure.',
        },
        ownership: {
          label: 'after ownership',
          condition: 'The ownership check returns a failure.',
        },
        deletion: { label: 'after deletion', condition: 'The deletion reports success.' },
      },
    },
    unexpected: {
      id: 'unit.handleDeletePlaylist.unexpected',
      title: 'propagates an unexpected dependency exception',
      condition: 'A dependency unexpectedly rejects its promise.',
      expectedResult: 'Rejects with the original exception and starts no further operation.',
      patterns: {
        authorization: { label: 'authorization', condition: 'The provider throws.' },
        ownership: { label: 'ownership', condition: 'The ownership check throws.' },
        deletion: { label: 'deletion', condition: 'The deletion throws.' },
      },
    },
  },
} as const satisfies CaseSuite

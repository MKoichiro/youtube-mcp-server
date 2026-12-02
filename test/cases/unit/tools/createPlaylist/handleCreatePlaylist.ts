import type { CaseSuite } from '#test/cases/types'

/** Exercise write authorization and the public result returned for each creation outcome. */
export const handleCreatePlaylistSuite = {
  testFile: 'test/unit/tools/createPlaylist/handleCreatePlaylist.test.ts',
  cases: {
    created: {
      id: 'unit.handleCreatePlaylist.created',
      title: 'requests write access and returns the canonical URL of the created playlist',
      condition: 'The selected channel authorizes writing and creation returns a playlist ID.',
      expectedResult:
        'Passes the validated input, original client and signal to creation once. Returns ok: true with status created, the playlist ID, its canonical URL and a null error.',
    },
    authorizationFailure: {
      id: 'unit.handleCreatePlaylist.authorizationFailure',
      title: 'returns a notExecuted result when the channel lacks write access',
      condition:
        'The authorization provider returns a write permission error with a private diagnostic.',
      expectedResult:
        'Skips creation and returns ok: false with the original AppError. The data object contains status notExecuted, null playlistId and playlistUrl, and an error containing only the public code and message.',
    },
    unsuccessful: {
      id: 'unit.handleCreatePlaylist.unsuccessful',
      title: 'returns the unsuccessful creation status and public error fields',
      condition: 'Authorization succeeds and the creation API reports an unsuccessful outcome.',
      expectedResult:
        'Returns ok: false with the original AppError. The data object contains the original status, null playlistId and playlistUrl, and an error containing only the public code and message.',
      patterns: {
        notExecuted: {
          label: 'channel changed before sending',
          condition: 'The pre-dispatch check detects a change.',
        },
        failed: { label: 'creation rejected', condition: 'YouTube rejects the playlist details.' },
        unconfirmed: {
          label: 'outcome unknown',
          condition: 'The effect of the write cannot be confirmed.',
        },
      },
    },
    runnerRejection: {
      id: 'unit.handleCreatePlaylist.runnerRejection',
      title: 'returns a rejected creation through runTool and logs the original error',
      condition:
        'The creation API rejects the write with error 3303 and a private cause while runTool executes handleCreatePlaylist.',
      expectedResult:
        'Returns isError: true with status failed, null playlistId and playlistUrl, and the public error code and message in both structuredContent and JSON text. The private cause is absent from the response. Logs one completion at info level with outcome failure and the original AppError.',
    },
    preCancelled: {
      id: 'unit.handleCreatePlaylist.preCancelled',
      title: 'propagates cancellation before starting authorization',
      condition: 'The request signal is already aborted.',
      expectedResult: 'Rejects with the original reason and skips authorization and creation.',
    },
    cancelledDuringAuthorization: {
      id: 'unit.handleCreatePlaylist.cancelledDuringAuthorization',
      title: 'stops before creation when cancelled while obtaining write access',
      condition: 'The signal is aborted while the provider resolves a valid channel.',
      expectedResult: 'Rejects with the same reason before calling the creation API.',
    },
    cancelledDuringCreation: {
      id: 'unit.handleCreatePlaylist.cancelledDuringCreation',
      title: 'propagates cancellation while waiting for the playlist ID',
      condition: 'The signal is aborted while the creation API resolves a successful result.',
      expectedResult: 'Rejects with the original reason after one call to creation.',
    },
    unexpected: {
      id: 'unit.handleCreatePlaylist.unexpected',
      title: 'propagates an unexpected dependency exception',
      condition: 'A dependency rejects with an unexpected exception.',
      expectedResult: 'Rejects with the original exception and does not start another write.',
      patterns: {
        authorization: {
          label: 'authorization failure',
          condition: 'The provider throws before a channel is obtained.',
        },
        creation: {
          label: 'creation failure',
          condition: 'The creation API throws after authorization.',
        },
      },
    },
  },
} as const satisfies CaseSuite

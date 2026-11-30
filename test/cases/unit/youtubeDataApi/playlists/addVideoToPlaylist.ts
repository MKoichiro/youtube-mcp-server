import type { CaseSuite } from '#test/cases/types'

/** Exercise a single insertion of a video into a verified playlist. */
export const addVideoToPlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/addVideoToPlaylist.test.ts',
  cases: {
    added: {
      id: 'unit.addVideoToPlaylist.added',
      title: 'inserts a single video and returns its playlist item ID',
      condition:
        'The destination has been verified and the insert returns an ID distinct from the video and playlist IDs.',
      expectedResult:
        'Sends only the destination and video resource in the snippet once, passes the original channel and signal, and returns the inserted item ID.',
      patterns: {
        owned: {
          label: 'user-created playlist',
          condition: 'The destination is a playlist created by the selected channel.',
        },
        liked: {
          label: 'Liked videos',
          condition: "The destination is the selected channel's Liked videos playlist.",
        },
      },
    },
    rejected: {
      id: 'unit.addVideoToPlaylist.rejected',
      title: 'reports the scope and error of a confirmed rejection',
      condition: 'YouTube rejects the insert with HTTP 404 and includes private diagnostics.',
      expectedResult:
        'Returns a failed outcome with the mapped scope and public error, exposes no upstream details, and does not resend.',
      patterns: {
        video: {
          label: 'video not found',
          condition: 'YouTube rejects only the specified video.',
          expectedResult:
            'Returns video scope and error 3301 with the reason for the video rejection.',
        },
        operation: {
          label: 'playlist not found',
          condition: 'YouTube rejects the destination playlist.',
          expectedResult: 'Returns operation scope and error 3302.',
        },
      },
    },
    notExecuted: {
      id: 'unit.addVideoToPlaylist.notExecuted',
      title: 'preserves the channel check failure before dispatch',
      condition: 'The insert stops because the selected channel registration changed.',
      expectedResult:
        'Returns notExecuted with operation scope and the original error, without another attempt.',
    },
    unconfirmed: {
      id: 'unit.addVideoToPlaylist.unconfirmed',
      title: 'reports an insert with an unconfirmed result',
      condition: 'The send operation cannot confirm whether YouTube added the item.',
      expectedResult:
        'Returns unconfirmed with operation scope and error 3304 directing the user to the target playlist. Does not resend.',
    },
    cancelled: {
      id: 'unit.addVideoToPlaylist.cancelled',
      title: 'propagates cancellation before processing the insert response',
      condition: 'The send promise resolves but the caller aborts before the result is processed.',
      expectedResult: 'Rejects with the original cancellation reason and does not resend.',
    },
    exception: {
      id: 'unit.addVideoToPlaylist.exception',
      title: 'propagates an unexpected insert exception',
      condition: 'The send operation rejects its promise with an unexpected error.',
      expectedResult: 'Rejects with the same error and does not resend.',
    },
  },
} as const satisfies CaseSuite

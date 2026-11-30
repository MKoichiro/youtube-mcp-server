import type { CaseSuite } from '#test/cases/types'

/** Verify how creation requests and insert outcomes cross the playlist API boundary. */
export const createPlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/createPlaylist.test.ts',
  cases: {
    created: {
      id: 'unit.createPlaylist.created',
      title: 'sends the validated playlist details and returns the ID from the insert',
      condition: 'The title includes spaces and the selected channel accepts the insert.',
      expectedResult:
        'Passes the original channel and signal once, preserves the title and visibility, and returns the created playlist ID.',
      patterns: {
        private: {
          label: 'omitted description',
          condition: 'Private visibility and no description.',
        },
        unlisted: {
          label: 'empty description',
          condition: 'Unlisted visibility and an empty description.',
        },
        public: {
          label: 'explicit description',
          condition: 'Public visibility and a nonempty description.',
        },
      },
    },
    notExecuted: {
      id: 'unit.createPlaylist.notExecuted',
      title: 'retains the error returned before dispatch',
      condition: 'The insert stops before dispatch because the selected channel changed.',
      expectedResult: 'Returns notExecuted with the original error and makes no further attempt.',
    },
    rejected: {
      id: 'unit.createPlaylist.rejected',
      title: 'maps an upstream rejection to the creation error',
      condition: 'The service refuses the playlist details and includes private diagnostics.',
      expectedResult: 'Returns failed with error 3303 and no upstream body or cause.',
    },
    unconfirmed: {
      id: 'unit.createPlaylist.unconfirmed',
      title: 'reports a write with no confirmed effect',
      condition: 'The insert returns an unconfirmed outcome.',
      expectedResult:
        'Returns unconfirmed with error 3304 for the playlist list and does not resend.',
    },
    cancelled: {
      id: 'unit.createPlaylist.cancelled',
      title: 'propagates cancellation while awaiting the insert result',
      condition: 'The insert promise resolves, then the caller aborts before result processing.',
      expectedResult: 'Rejects with the original abort reason and does not resend.',
    },
    exception: {
      id: 'unit.createPlaylist.exception',
      title: 'propagates an unexpected exception from the send operation',
      condition: 'The insert rejects its promise with an unexpected error.',
      expectedResult: 'Rejects with the original error and does not resend.',
    },
  },
} as const satisfies CaseSuite

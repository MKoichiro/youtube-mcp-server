import type { CaseSuite } from '#test/cases/types'

/** Confirm eligible write destinations for the selected channel. */
export const confirmPlaylistWriteTargetSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/confirmPlaylistWriteTarget.test.ts',
  cases: {
    reserved: {
      id: 'unit.confirmPlaylistWriteTarget.reserved',
      title: 'rejects a reserved destination without requesting any data',
      condition: 'The input is a reserved playlist ID.',
      expectedResult: 'Returns error 3302 before reading owned playlists or Liked videos.',
      patterns: {
        later: {
          label: 'Watch later',
          condition: 'The input is WL.',
        },
        history: {
          label: 'watch history',
          condition: 'The input is HL.',
        },
      },
    },
    firstPage: {
      id: 'unit.confirmPlaylistWriteTarget.firstPage',
      title: 'accepts an owned ID from the first page',
      condition: 'The target is present and the page has a continuation token.',
      expectedResult: 'Returns success without reading the next page or Liked videos.',
    },
    laterPage: {
      id: 'unit.confirmPlaylistWriteTarget.laterPage',
      title: 'follows page tokens until it finds the exact owned ID',
      condition:
        'The first page contains another playlist, the second is empty, and the third contains the target.',
      expectedResult:
        'Uses each token with the original client and signal, then stops before the next page or Liked videos.',
    },
    cycle: {
      id: 'unit.confirmPlaylistWriteTarget.cycle',
      title: 'rejects an ownership search that repeats a page token',
      condition: 'The target has not been found and the current page returns a token already seen.',
      expectedResult:
        'Returns error 3006 before requesting the repeated page or the Liked videos ID.',
      patterns: {
        same: {
          label: 'immediate repetition',
          condition: 'The second page returns the first continuation token.',
        },
        previous: {
          label: 'nonconsecutive repetition',
          condition: 'The third page returns the first continuation token.',
        },
      },
    },
    liked: {
      id: 'unit.confirmPlaylistWriteTarget.liked',
      title: "accepts the selected channel's Liked videos after the final owned page",
      condition:
        'Neither owned page contains the target. The second page has a null continuation token.',
      expectedResult:
        'Reads both pages before looking up Liked videos once with the same channel, client, and signal. Returns success on an exact match.',
    },
    unavailable: {
      id: 'unit.confirmPlaylistWriteTarget.unavailable',
      title: 'reports an unavailable destination after the owned list ends',
      condition: 'The target is absent from an owned list with no continuation token.',
      expectedResult: 'Returns error 3302 after one Liked videos lookup.',
      patterns: {
        mismatch: {
          label: 'different ID',
          condition: "The selected channel's Liked videos ID differs from the target.",
        },
        missing: {
          label: 'ID unavailable',
          condition: 'The lookup reports error 3234 because YouTube omitted the Liked videos ID.',
        },
      },
    },
    pageError: {
      id: 'unit.confirmPlaylistWriteTarget.pageError',
      title: 'preserves an ownership page failure',
      condition: 'Reading the second owned page returns a validation failure.',
      expectedResult: 'Returns the original failure without requesting Liked videos.',
    },
    likedError: {
      id: 'unit.confirmPlaylistWriteTarget.likedError',
      title: 'preserves another Liked videos lookup failure',
      condition: 'The ownership search reaches its end and the Liked videos lookup fails.',
      expectedResult: 'Returns the same failure from the lookup.',
      patterns: {
        channel: {
          label: 'channel mismatch',
          condition: 'The lookup identifies a different channel.',
        },
        malformed: {
          label: 'invalid response',
          condition: 'The channel response is malformed.',
        },
      },
    },
    preCancelled: {
      id: 'unit.confirmPlaylistWriteTarget.preCancelled',
      title: 'honors cancellation before reserved ID handling',
      condition: 'The signal was already aborted and the target is a reserved ID.',
      expectedResult: 'Rejects with the original reason without requesting any data.',
    },
    cancelledPage: {
      id: 'unit.confirmPlaylistWriteTarget.cancelledPage',
      title: 'honors cancellation before accepting an owned match',
      condition: 'The page lookup aborts the signal before resolving with a matching ID.',
      expectedResult: 'Rejects with the original reason without requesting Liked videos.',
    },
    cancelledOwnership: {
      id: 'unit.confirmPlaylistWriteTarget.cancelledOwnership',
      title: 'honors cancellation when the ownership search returns',
      condition: 'The ownership search aborts the signal just before returning its result.',
      expectedResult:
        'Calls the search once with the original arguments, rejects with the abort reason, and skips the Liked videos lookup.',
      patterns: {
        match: { label: 'owned target', condition: 'The search finds the playlist.' },
        missing: { label: 'unmatched target', condition: 'The search ends without a match.' },
        failure: { label: 'search failed', condition: 'The search returns a network failure.' },
      },
    },
    cancelledLiked: {
      id: 'unit.confirmPlaylistWriteTarget.cancelledLiked',
      title: 'honors cancellation before converting a missing Liked videos ID',
      condition: 'The Liked videos lookup aborts the signal before resolving with error 3234.',
      expectedResult: 'Rejects with the original reason after one request of each kind.',
    },
  },
} as const satisfies CaseSuite

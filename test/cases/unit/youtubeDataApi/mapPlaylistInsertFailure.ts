import type { CaseSuite } from '#test/cases/types'

/** Case definitions for mapping unsuccessful playlist inserts. */
export const mapPlaylistInsertFailureSuite = {
  testFile: 'test/unit/youtubeDataApi/mapPlaylistInsertFailure.test.ts',
  cases: {
    creation: {
      id: 'unit.mapPlaylistInsertFailure.creation',
      title: 'identifies creation rejections',
      condition: 'An OAuth playlists.insert request receives HTTP 400.',
      expectedResult: 'Stops with 3303 and a public reason describing the rejected playlist.',
      patterns: {
        limit: {
          label: 'playlist limit',
          condition: 'The channel has reached its playlist limit.',
        },
        title: {
          label: 'missing title',
          condition: 'The request omitted a required title.',
        },
        snippet: {
          label: 'invalid snippet',
          condition: 'YouTube refuses the supplied playlist details.',
        },
      },
    },
    target: {
      id: 'unit.mapPlaylistInsertFailure.target',
      title: 'identifies a playlist that cannot accept further videos',
      condition: 'An OAuth playlistItems.insert request receives a rejection.',
      expectedResult: 'Stops with 3302 and no public parameters.',
      patterns: {
        full: {
          label: 'full playlist',
          condition:
            'The response indicates that adding more videos exceeds the playlist capacity.',
        },
        access: {
          label: 'inaccessible playlist',
          condition: 'The authorized channel cannot access the target.',
        },
        missing: {
          label: 'missing playlist',
          condition: 'The target playlist cannot be found.',
        },
        unsupported: {
          label: 'unsupported playlist',
          condition: 'The playlist does not support insertion.',
        },
        mixed: {
          label: 'video and playlist both missing',
          condition: 'The same response indicates a missing video and playlist.',
        },
      },
    },
    video: {
      id: 'unit.mapPlaylistInsertFailure.video',
      title: 'isolates a rejection to the current video',
      condition:
        'An OAuth playlistItems.insert rejection has exactly one distinct, recognized video reason.',
      expectedResult:
        'Returns 3301 with a fixed public description and allows the next video to proceed.',
      patterns: {
        missing: {
          label: 'missing video',
          condition: 'The video cannot be found.',
        },
        duplicate: {
          label: 'already in the playlist',
          condition: 'YouTube reports a video already in the target playlist.',
        },
        series: {
          label: 'already in another series',
          condition: 'The video belongs to another series playlist.',
        },
      },
    },
    common: {
      id: 'unit.mapPlaylistInsertFailure.common',
      title: 'stops on global or ambiguous HTTP rejections',
      condition: 'An insert returns a quota, rate, permission, or otherwise unclassified response.',
      expectedResult:
        'Returns a common YouTube API error with operation scope and only the actual HTTP status in params.',
      patterns: {
        quota: {
          label: 'quota before target refusal',
          condition: 'A forbidden response identifies both exhausted quota and a full playlist.',
        },
        rate: {
          label: 'rate limit before target refusal',
          condition: 'A forbidden response identifies both a rate limit and unavailable items.',
        },
        tooManyRequests: {
          label: 'rate limit by status',
          condition: 'The server reports HTTP 429 with no reasons.',
        },
        unauthorized: {
          label: 'OAuth authorization',
          condition: 'The server reports HTTP 401 with no reasons.',
        },
        forbidden: {
          label: 'generic permission failure',
          condition: 'The server reports HTTP 403 with an unknown reason.',
        },
        wrongStatus: {
          label: 'mismatched video status',
          condition: 'The video reason arrives with a different HTTP status.',
        },
        mixed: {
          label: 'video and unknown reasons',
          condition:
            'The response supplies a recognized video reason and a distinct unknown reason.',
        },
        wrongMethod: {
          label: 'video reason during creation',
          condition: 'Video absence is reported during playlist creation.',
        },
        creationReasonOnAddition: {
          label: 'creation reason during addition',
          condition: 'An invalid playlist snippet is reported during an item insertion.',
        },
        targetWrongStatus: {
          label: 'mismatched target status',
          condition: 'A missing playlist is reported with a different HTTP status.',
        },
        createWrongStatus: {
          label: 'mismatched creation status',
          condition: 'An invalid title is reported with a different HTTP status.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.mapPlaylistInsertFailure.unconfirmed',
      title: 'identifies where to check an unconfirmed write',
      condition: 'The insert outcome cannot confirm success or failure.',
      expectedResult:
        'Stops with warning 3304 and advises checking the affected resource before another attempt.',
      patterns: {
        creation: {
          label: 'playlist creation',
          condition: 'The affected method creates a playlist.',
        },
        addition: {
          label: 'video addition',
          condition: 'The affected method adds a video to an existing playlist.',
        },
      },
    },
    formats: {
      id: 'unit.mapPlaylistInsertFailure.formats',
      title: 'checks both Google error formats before continuing',
      condition:
        'The reason is supplied in the legacy error array, a valid Google ErrorInfo, both, or an ErrorInfo with another domain.',
      expectedResult:
        'Accepts one distinct video reason from the recognized formats and ignores a reason from another domain.',
    },
    notExecuted: {
      id: 'unit.mapPlaylistInsertFailure.notExecuted',
      title: 'preserves the exact pre-dispatch error',
      condition: 'The active channel check returns a local application error.',
      expectedResult: 'Stops with the same error instance.',
    },
  },
} as const satisfies CaseSuite

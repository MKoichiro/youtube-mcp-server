import type { CaseSuite } from '#test/cases/types'

/** Check complete listing, failure priority, cancellation and cleanup without network access. */
export const handleListVideoSubtitlesSuite = {
  testFile: 'test/unit/tools/listVideoSubtitles/handleListVideoSubtitles.test.ts',
  cases: {
    complete: {
      id: 'unit.handleListVideoSubtitles.complete',
      title: 'lists one normalized video and tracks cleanup immediately',
      condition:
        'A short URL resolves to a video with two English kinds, a duplicate, a translation, an unavailable track and an unknown language. Cleanup remains pending.',
      expectedResult:
        'Lists once, tracks cleanup before awaiting the result, returns only public rows in order and leaves audio lookup, download and storage unused.',
    },
    success: {
      id: 'unit.handleListVideoSubtitles.success',
      title: 'returns the complete public list even without downloadable tracks',
      condition: 'Both kinds were checked successfully.',
      expectedResult: 'Returns the expected rows with no audio lookup, text download or storage.',
      patterns: {
        empty: {
          label: 'empty dictionaries',
          condition: 'A normal video has no eligible tracks.',
          expectedResult: 'Returns an empty list.',
        },
        unavailable: {
          label: 'all unavailable',
          condition: 'Only a French uploader track without WebVTT exists.',
          expectedResult: 'Includes the track and its reason.',
        },
        recording: {
          label: 'recent recording',
          condition: 'A recent broadcast has one track with no download URL.',
          expectedResult: 'Includes the track instead of reporting archive processing.',
        },
      },
    },
    failed: {
      id: 'unit.handleListVideoSubtitles.failed',
      title: 'does not expose partial subtitle rows',
      condition: 'A condition prevents a complete listing.',
      expectedResult: 'Reports the first relevant error without listing any alternatives.',
      patterns: {
        processing: {
          label: 'recent broadcast',
          condition: 'A post-live recording has no eligible tracks.',
          expectedResult: 'Reports 3106.',
        },
        missing: {
          label: 'missing dictionary',
          condition: 'There are uploader captions but no automatic dictionary.',
          expectedResult: 'Reports 3107 for automatic captions.',
        },
        unresolved: {
          label: 'ambiguous uploader track',
          condition: 'One uploader tag cannot be classified even though other tracks exist.',
          expectedResult: 'Reports 3108 for uploader captions.',
        },
        automatic: {
          label: 'automatic gap',
          condition: 'A final warning names an automatic gap while tracks exist.',
          expectedResult: 'Reports 3120.',
        },
        manual: {
          label: 'uploader gap',
          condition: 'An uploader gap was reported and the automatic dictionary is missing.',
          expectedResult: 'Reports 3120 before the missing dictionary.',
        },
        unknown: {
          label: 'unknown gap',
          condition: 'A post-live recording has empty lists and an unidentified gap.',
          expectedResult: 'Reports 3120 before archive processing.',
        },
      },
    },
    invalid: {
      id: 'unit.handleListVideoSubtitles.invalid',
      title: 'validates video references before starting an inventory',
      condition: 'The request includes a string with an unsupported video reference.',
      expectedResult: 'Propagates the input error without starting a list or registering cleanup.',
      patterns: {
        empty: {
          label: 'empty string',
          condition: 'The value is empty.',
          expectedResult: 'Reports 2001.',
        },
        protocol: {
          label: 'protocol',
          condition: 'The scheme is FTP.',
          expectedResult: 'Reports 2002.',
        },
        host: {
          label: 'host',
          condition: 'The domain is unsupported.',
          expectedResult: 'Reports 2003.',
        },
        path: {
          label: 'path',
          condition: 'The URL identifies no video.',
          expectedResult: 'Reports 2004.',
        },
        id: {
          label: 'ID',
          condition: 'The video ID has the wrong length.',
          expectedResult: 'Reports 2005.',
        },
      },
    },
    acquisition: {
      id: 'unit.handleListVideoSubtitles.acquisition',
      title: 'propagates acquisition failure unchanged',
      condition: 'Listing fails after acquisition has started.',
      expectedResult:
        'Forwards the original failure, registers cleanup and does not project any rows.',
    },
    preAbort: {
      id: 'unit.handleListVideoSubtitles.preAbort',
      title: 'does not start after cancellation',
      condition: 'The client cancels before the handler starts.',
      expectedResult:
        'Rejects with the original reason without starting the acquisition or registering cleanup.',
    },
    abort: {
      id: 'unit.handleListVideoSubtitles.abort',
      title: 'stops waiting on cancellation',
      condition: 'The client cancels after the list started but before the result is available.',
      expectedResult:
        'Preserves the reason and the cleanup registration and ignores the late result.',
    },
    timeout: {
      id: 'unit.handleListVideoSubtitles.timeout',
      title: 'enforces a single list deadline',
      condition: 'The inventory is pending for the entire request budget.',
      expectedResult:
        'Returns error 3118 without a body, aborts the acquisition and retains its cleanup.',
    },
  },
} as const satisfies CaseSuite

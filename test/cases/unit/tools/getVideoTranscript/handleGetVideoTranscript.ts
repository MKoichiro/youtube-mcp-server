import type { CaseSuite } from '#test/cases/types'

/** Cover initial and continuation requests, retrieval failures, timeouts and cancellation. */
export const handleGetVideoTranscriptSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/handleGetVideoTranscript.test.ts',
  cases: {
    happyPages: {
      id: 'unit.handleGetVideoTranscript.happyPages',
      title: 'serves saved pages and reports affected segments once',
      condition:
        'A supported URL yields one long cue followed by two cues with timing errors. The continuation cursor is read twice.',
      expectedResult:
        'Fetches once by normalized video ID, tracks cleanup, and serves repeatable pages from the same store. Logs the two affected segments once on the first request.',
    },
    emptyTranscript: {
      id: 'unit.handleGetVideoTranscript.emptyTranscript',
      title: 'saves a valid transcript with no cues',
      condition: 'The retrieved WebVTT contains only a header.',
      expectedResult: 'Returns a final page with no segments and emits no segment warning.',
    },
    invalidVideo: {
      id: 'unit.handleGetVideoTranscript.invalidVideo',
      title: 'rejects an empty video input',
      condition: 'The first page request supplies an empty video string.',
      expectedResult: 'Returns the video input error before starting subtitle acquisition.',
    },
    invalidCursor: {
      id: 'unit.handleGetVideoTranscript.invalidCursor',
      title: 'routes an empty cursor to the continuation reader',
      condition: 'The continuation request supplies an empty cursor string.',
      expectedResult: 'Returns the invalid cursor error without starting subtitle acquisition.',
    },
    unavailableCursor: {
      id: 'unit.handleGetVideoTranscript.unavailableCursor',
      title: 'reports an unavailable saved transcript',
      condition: 'A valid continuation cursor identifies a transcript absent from the store.',
      expectedResult: 'Returns the unavailable result error without starting subtitle acquisition.',
    },
    acquisitionFailure: {
      id: 'unit.handleGetVideoTranscript.acquisitionFailure',
      title: 'preserves a YouTube API timeout result',
      condition: 'Subtitle acquisition returns the failure for the ten-second YouTube API timeout.',
      expectedResult: 'Returns the same failure result and does not save a transcript.',
    },
    conversionFailure: {
      id: 'unit.handleGetVideoTranscript.conversionFailure',
      title: 'returns a conversion failure for an invalid WebVTT block',
      condition:
        'Subtitle acquisition succeeds with a WebVTT document containing an invalid block.',
      expectedResult: 'Returns the invalid WebVTT error without saving a transcript.',
    },
    unexpectedFailure: {
      id: 'unit.handleGetVideoTranscript.unexpectedFailure',
      title: 'propagates an unexpected acquisition rejection',
      condition: 'The acquisition result promise rejects with an unexpected error.',
      expectedResult: 'The handler rejects with the original error.',
    },
    deadline: {
      id: 'unit.handleGetVideoTranscript.deadline',
      title: 'ends a pending acquisition at the request deadline',
      condition:
        'The acquisition result remains pending until after the fifty-second request deadline.',
      expectedResult:
        'Returns timeout code 3118 and leaves the store untouched even when acquisition later succeeds.',
    },
    cancelled: {
      id: 'unit.handleGetVideoTranscript.cancelled',
      title: 'propagates client cancellation during acquisition',
      condition: 'The client cancels while the acquisition result is pending.',
      expectedResult:
        'Rejects with the original cancellation reason and leaves the store untouched even when acquisition later succeeds.',
    },
  },
} satisfies CaseSuite

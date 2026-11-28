import type { CaseSuite } from '#test/cases/types'

/** Connect the initial and continuation requests through the real store and check the transcript page contract. */
export const transcriptPaginationSuite = {
  testFile: 'test/integration/tools/getVideoTranscript/transcriptPagination.test.ts',
  cases: {
    traversal: {
      id: 'integration.transcriptPagination.traversal',
      title: 'reconstructs mixed cues by following the returned cursors',
      condition:
        'Two identical normal cues surround an oversized cue with a missing end time, an error, combining marks, and escaped text.',
      expectedResult:
        'Every serialized page fits 50,000 graphemes. Fragments preserve their time and error and start at grapheme boundaries. All cues and text are recovered in order and the final cursor is null.',
    },
    replay: {
      id: 'integration.transcriptPagination.replay',
      title: 'rereads the same saved result until its updated deadline',
      condition:
        'After a second retrieval of the same video, the original cursor is read just before and at the original deadline, then again after 30 minutes of inactivity.',
      expectedResult:
        'Both reads return the original final page, then the expired cursor returns TRANSCRIPT_RESULT_UNAVAILABLE (3117) with empty params and no cause.',
    },
  },
} satisfies CaseSuite

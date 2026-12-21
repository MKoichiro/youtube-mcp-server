import type { CaseSuite } from '#test/cases/types'

/** Check the stream state independently of track completeness and selection. */
export const checkSubtitleStreamSuite = {
  testFile: 'test/unit/ytDlp/subtitles/checkSubtitleStream.test.ts',
  cases: {
    liveState: {
      id: 'unit.assessSubtitleAvailability.liveState',
      title: 'rejects an unavailable or inconsistent stream before subtitle classification',
      condition: 'Manual subtitles are present.',
      expectedResult: 'Returns error 3105 with the stream state or 3104 when the state is unknown.',
      patterns: {
        live: {
          label: 'live',
          condition: 'Both live indicators are positive.',
        },
        flagOnly: {
          label: 'live flag alone',
          condition: 'The positive flag is the only live indicator.',
        },
        statusOnly: {
          label: 'live status alone',
          condition: 'Only the live status string is provided.',
        },
        upcoming: {
          label: 'upcoming',
          condition: 'The video has yet to start.',
        },
        conflictingLive: {
          label: 'contradictory live status',
          condition: 'The live status string conflicts with a false flag.',
        },
        conflictingArchive: {
          label: 'contradictory archive status',
          condition: 'The archive status conflicts with a true flag.',
        },
        missing: {
          label: 'missing status',
          condition: 'Only the false flag is available.',
        },
        unrecognized: {
          label: 'unknown status',
          condition: 'The value is not a recognized live status.',
        },
      },
    },
    supported: {
      id: 'unit.checkSubtitleStream.supported',
      title: 'allows subtitle classification for recordings and regular videos',
      condition: 'Both dictionaries are empty.',
      expectedResult: 'Leaves the decision about subtitle absence to the caller.',
      patterns: {
        normal: { label: 'normal', condition: 'The video is not a stream.' },
        archived: { label: 'archive', condition: 'The stream is archived.' },
        processing: { label: 'processing', condition: 'The stream has just ended.' },
      },
    },
  },
} as const satisfies CaseSuite

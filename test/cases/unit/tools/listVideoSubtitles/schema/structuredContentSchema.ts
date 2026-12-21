import type { CaseSuite } from '#test/cases/types'

/** Validate complete listings without cursor, transcript, or download fields. */
export const listVideoSubtitlesOutputSchemaSuite = {
  testFile: 'test/unit/tools/listVideoSubtitles/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listVideoSubtitlesOutputSchema.accepted',
      title: 'accepts a complete subtitle list',
      condition: 'The listing includes a normalized video ID.',
      expectedResult: 'Allows every confirmed row or an empty list.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'There are no eligible subtitles.',
        },
        tracks: {
          label: 'mixed',
          condition: 'The video has one available and one unavailable track.',
        },
      },
    },
    rejected: {
      id: 'unit.listVideoSubtitlesOutputSchema.rejected',
      title: 'rejects malformed list bodies',
      condition: 'The listing is missing public fields or includes invalid data.',
      expectedResult: 'Rejects the entire body.',
      patterns: {
        id: {
          label: 'invalid ID',
          condition: 'The ID is a video URL.',
        },
        missing: {
          label: 'no rows field',
          condition: 'The subtitles field is missing.',
        },
        nullRows: {
          label: 'null rows',
          condition: 'The subtitles field is null.',
        },
        cursor: {
          label: 'cursor',
          condition: 'The result includes a next cursor.',
        },
        inconsistent: {
          label: 'missing reason',
          condition: 'An unavailable track has no reason.',
        },
        private: {
          label: 'internal source tag',
          condition: 'A row contains a private source tag.',
        },
        error: {
          label: 'failure data',
          condition: 'The result includes a transcript failure.',
        },
      },
    },
    json: {
      id: 'unit.listVideoSubtitlesOutputSchema.json',
      title: 'exports a complete listing as JSON Schema',
      condition: 'The schema is exported for a client.',
      expectedResult: 'Requires a video ID and an array with no positive minimum size.',
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** Keep the subtitle listing independent from transcript preferences and cursors. */
export const listVideoSubtitlesInputSchemaSuite = {
  testFile: 'test/unit/tools/listVideoSubtitles/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listVideoSubtitlesInputSchema.accepted',
      title: 'preserves the video string for the handler',
      condition: 'The request contains only a video reference.',
      expectedResult: 'Leaves ID and URL validation to normalizeVideoId.',
      patterns: {
        id: {
          label: 'ID',
          condition: 'The input contains a raw video ID.',
        },
        url: {
          label: 'URL',
          condition: 'The input contains a shortened URL.',
        },
        empty: {
          label: 'empty string',
          condition: 'The input is an empty string.',
        },
      },
    },
    rejected: {
      id: 'unit.listVideoSubtitlesInputSchema.rejected',
      title: 'rejects incomplete or extended listing requests',
      condition: 'The request differs from a single video string.',
      expectedResult: 'Rejects the request.',
      patterns: {
        missing: {
          label: 'missing',
          condition: 'There is no video reference.',
        },
        nullVideo: {
          label: 'null',
          condition: 'The reference is null.',
        },
        undefinedVideo: {
          label: 'undefined',
          condition: 'The reference is explicitly undefined.',
        },
        other: {
          label: 'number',
          condition: 'The reference is a number.',
        },
        languages: {
          label: 'language filter',
          condition: 'A language filter accompanies the reference.',
        },
        kind: {
          label: 'kind filter',
          condition: 'A kind filter accompanies the reference.',
        },
        cursor: {
          label: 'pagination',
          condition: 'A cursor accompanies the reference.',
        },
      },
    },
    publicSchema: {
      id: 'unit.listVideoSubtitlesInputSchema.publicSchema',
      title: 'requires exactly a video string in JSON Schema',
      condition: 'The listing input is exported for a client.',
      expectedResult: 'Only video is accepted and it is required.',
    },
  },
} as const satisfies CaseSuite

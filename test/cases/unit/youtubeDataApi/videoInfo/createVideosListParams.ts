import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createVideosListParamsSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/createVideosListParams.test.ts',
  cases: {
    language: {
      id: 'unit.createVideosListParams.language',
      title: 'adds the hl parameter only when a language is supplied',
      condition: 'The request has two video IDs and either omits or supplies a language.',
      expectedResult: 'Returns the IDs and fixed parts, with hl only for a supplied language.',
      patterns: {
        omitted: {
          label: 'language omitted',
          condition: 'The request has no language key.',
          expectedResult: 'The parameters have no hl key.',
        },
        supplied: {
          label: 'language supplied',
          condition: 'The request language is EN-us.',
          expectedResult: 'The parameters set hl to EN-us without rewriting it.',
        },
      },
    },
    emptyVideoIds: {
      id: 'unit.createVideosListParams.emptyVideoIds',
      title: 'rejects a request without video IDs',
      condition: 'The request has an empty video ID array.',
      expectedResult: 'Throws RangeError instead of building an unfiltered request.',
    },
  },
} as const satisfies CaseSuite

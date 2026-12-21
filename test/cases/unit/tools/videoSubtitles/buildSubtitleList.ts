import type { CaseSuite } from '#test/cases/types'

/** Project full subtitle groups into distinct public rows without losing internal tracks. */
export const buildSubtitleListSuite = {
  testFile: 'test/unit/tools/videoSubtitles/buildSubtitleList.test.ts',
  cases: {
    original: {
      id: 'unit.buildSubtitleList.original',
      title: 'collapses equivalent automatic tags and preserves an unavailable manual translation',
      condition:
        'Two original English tags, a machine translation and a French uploader track with only an unsupported format are present.',
      expectedResult:
        'Returns just the English candidate and the unavailable French row, with no internal data, while preserving both original tags.',
    },
    order: {
      id: 'unit.buildSubtitleList.order',
      title: 'sorts by full language, kind, status and reason without changing input order',
      condition:
        'Tracks differ in region, script, kind, availability or reason. Some with unknown language have identical public fields. The order of both groups is reversed on a second call.',
      expectedResult:
        'Keeps distinct rows in the same order, with unknown languages last. Leaves the original groups unchanged.',
    },
    empty: {
      id: 'unit.buildSubtitleList.empty',
      title: 'returns an empty array for two empty groups',
      condition: 'Both lists are present with no eligible tracks.',
      expectedResult: 'Returns no rows.',
    },
  },
} as const satisfies CaseSuite

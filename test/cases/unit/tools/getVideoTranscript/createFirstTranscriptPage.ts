import type { CaseSuite } from '#test/cases/types'

/** 字幕取得結果の保存と先頭ページを返す条件． */
export const createFirstTranscriptPageSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/createFirstTranscriptPage.test.ts',
  cases: {
    finalPage: {
      id: 'unit.createFirstTranscriptPage.finalPage',
      title: 'saves even when the first page is final',
      condition: 'All segments fit on one page.',
      expectedResult: 'Returns a final page and saves the complete input once.',
      patterns: {
        single: { label: 'one cue', condition: 'There is one short Japanese cue.' },
        empty: { label: 'empty', condition: 'There are no cues.' },
      },
    },
    distinctSnapshots: {
      id: 'unit.createFirstTranscriptPage.distinctSnapshots',
      title: 'keeps independent retrievals of the same video available by cursor',
      condition: 'Two retrievals of one video each have two pages and different second cues.',
      expectedResult:
        'Each first page contains only the first cue. Its cursor identifies its complete saved transcript, and both versions remain available.',
    },
    pageFailure: {
      id: 'unit.createFirstTranscriptPage.pageFailure',
      title: 'skips saving a transcript when the first page cannot be returned',
      condition: 'An error message alone fills the whole page budget.',
      expectedResult: 'Returns page-too-large without calling save.',
    },
    storeRefusal: {
      id: 'unit.createFirstTranscriptPage.storeRefusal',
      title: 'rejects a representable first page when the store refuses the input',
      condition: 'The store returns false for a short final page.',
      expectedResult: 'Returns transcript-too-large after one save attempt.',
    },
    storeException: {
      id: 'unit.createFirstTranscriptPage.storeException',
      title: 'propagates an unexpected exception during save',
      condition: 'The store throws an unexpected error.',
      expectedResult: 'The error reaches the caller.',
    },
  },
} satisfies CaseSuite

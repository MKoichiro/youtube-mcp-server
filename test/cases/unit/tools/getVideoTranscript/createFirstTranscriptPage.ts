import type { CaseSuite } from '#test/cases/types'

/** Cover storing a fetched transcript and returning its first page. */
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
    deadlineAtEntry: {
      id: 'unit.createFirstTranscriptPage.deadlineAtEntry',
      title: 'checks the deadline before starting the first page',
      condition: 'The request is already interrupted at entry.',
      expectedResult: 'Propagates the same reason before building or saving.',
    },
    sharedDeadline: {
      id: 'unit.createFirstTranscriptPage.sharedDeadline',
      title: 'shares the request check between the first page and its save',
      condition: 'The request stays active while building and saving a short page.',
      expectedResult:
        'Builds from the default position and saves under the same ID with the same check.',
    },
    deadlineDuringPage: {
      id: 'unit.createFirstTranscriptPage.deadlineDuringPage',
      title: 'stops before saving when the request is interrupted during page construction',
      condition: 'Reading the page language interrupts the request.',
      expectedResult: 'Propagates the original reason and skips saving.',
    },
    deadlineDuringSave: {
      id: 'unit.createFirstTranscriptPage.deadlineDuringSave',
      title: 'propagates interruption during the first page save',
      condition: 'The store clock interrupts the request after the page is ready.',
      expectedResult: 'Propagates the original reason and leaves the new ID absent.',
    },
    pageFailure: {
      id: 'unit.createFirstTranscriptPage.pageFailure',
      title: 'skips saving a transcript when the first page cannot be returned',
      condition: 'An error message alone fills the whole page budget.',
      expectedResult:
        'Returns TRANSCRIPT_PAGE_TOO_LARGE (3115) with limitCharacters set to 50,000 and no cause. The store never receives a save call.',
    },
    storeRefusal: {
      id: 'unit.createFirstTranscriptPage.storeRefusal',
      title: 'rejects a representable first page when the store refuses the input',
      condition: 'The store returns false for a short final page.',
      expectedResult:
        'Returns TRANSCRIPT_STORE_LIMIT_EXCEEDED (3116) with limitBytes set to 64 MiB and no cause after one save attempt.',
    },
    storeException: {
      id: 'unit.createFirstTranscriptPage.storeException',
      title: 'propagates an unexpected exception during save',
      condition: 'The store throws an unexpected error.',
      expectedResult: 'The original error reaches the caller by reference.',
    },
  },
} satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const handleGetVideoInfoCancellationSuite = {
  testFile: 'test/unit/tools/getVideoInfo/handleGetVideoInfoCancellation.test.ts',
  cases: {
    preCancelled: {
      id: 'unit.getVideoInfoCancellation.preCancelled',
      title: 'skips all processing for an already cancelled request',
      condition: 'The request signal is aborted before the tool starts.',
      expectedResult:
        'Skips normalization, fetching, and parsing; rejects and logs one cancelled completion.',
    },
    pendingFetch: {
      id: 'unit.getVideoInfoCancellation.pendingFetch',
      title: 'propagates cancellation without creating an unexpected error',
      condition: 'The request is cancelled while the fetch operation is pending.',
      expectedResult:
        'Passes the same YouTube client and request signal to fetching, skips parsing, and logs cancellation without the reason.',
    },
    completedFetch: {
      id: 'unit.getVideoInfoCancellation.completedFetch',
      title: 'discards fetched data when cancellation is observed before parsing',
      condition: 'Fetching provides data, but the request is aborted before the tool resumes.',
      expectedResult:
        'Passes the same YouTube client and request signal to fetching, then rejects with the request reason, skips parsing, and logs cancellation instead of success.',
    },
  },
} as const satisfies CaseSuite

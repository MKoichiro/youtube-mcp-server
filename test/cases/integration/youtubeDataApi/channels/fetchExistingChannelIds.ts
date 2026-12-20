import type { CaseSuite } from '#test/cases/types'

export const fetchExistingChannelIdsSuite = {
  testFile: 'test/integration/youtubeDataApi/channels/fetchExistingChannelIds.test.ts',
  cases: {
    request: {
      id: 'integration.fetchExistingChannelIds.request',
      title: 'verifies channel IDs without reading display fields',
      condition:
        'A single public batch requests 50 IDs and only two are returned in reverse order.',
      expectedResult:
        'One API-key request uses part id, all requested IDs and no pagination. Only the two returned IDs are confirmed.',
    },
    invalid: {
      id: 'integration.fetchExistingChannelIds.invalid',
      title: 'rejects invalid ID requests locally',
      condition: 'The destination array is not a valid public ID batch.',
      expectedResult: 'The function raises a range error before any request.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'No IDs are supplied.',
        },
        duplicate: {
          label: 'duplicate',
          condition: 'The same ID occurs twice.',
        },
        limit: {
          label: 'too many',
          condition: 'The input contains 51 distinct IDs.',
        },
        malformed: {
          label: 'invalid',
          condition: 'One value is a handle.',
        },
      },
    },
    response: {
      id: 'integration.fetchExistingChannelIds.response',
      title: 'validates the complete channel response',
      condition: 'The endpoint returns a partial selection or an ambiguous batch.',
      expectedResult:
        'Only an explicit empty result can establish a normal miss. Invalid batches fail with 3006 and no retry.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'The total is zero and items are omitted.',
        },
        missing: {
          label: 'missing items',
          condition: 'Neither items nor total is returned.',
        },
        extra: {
          label: 'foreign ID',
          condition: 'An unrelated ID occurs in the response.',
        },
        duplicate: {
          label: 'duplicate',
          condition: 'An ID is repeated.',
        },
        total: {
          label: 'mismatched total',
          condition: 'The reported total differs from the number of rows.',
        },
        continuation: {
          label: 'continuation',
          condition: 'The response has a next page token.',
        },
      },
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

/** Verify which resolved search criteria reach the SDK. */
export const createSearchListParamsSuite = {
  testFile: 'test/unit/youtubeDataApi/search/createSearchListParams.test.ts',
  cases: {
    filters: {
      id: 'unit.createSearchListParams.filters',
      title: 'passes the public filters to search.list without changing their values',
      condition: 'The resolved search includes the indicated filters and a page size of 10.',
      expectedResult:
        'Requests only snippet, keeps the target array and supplied criteria, sets maxResults and omits pageToken.',
      patterns: {
        common: {
          label: 'common filters',
          condition:
            'A query with operators, a region, a language, a topic, a safe search setting, an order and two dates with offsets are supplied.',
        },
        video: {
          label: 'video filters',
          condition:
            'A video search has all video-only fields including coordinates, a radius and string flags.',
        },
        channel: {
          label: 'channel filters',
          condition: 'A channel search specifies show and a resolved channel ID.',
        },
        order: {
          label: 'order only',
          condition: 'A search requests only newest results and omits the viewing region.',
        },
      },
    },
    next: {
      id: 'unit.createSearchListParams.next',
      title: 'includes the exact token for the next page',
      condition:
        'A one-result page follows a previous search with two targets and a token containing punctuation and whitespace.',
      expectedResult: 'Keeps the order of targets, the page size and the unmodified token.',
    },
    restricted: {
      id: 'unit.createSearchListParams.restricted',
      title: 'only sends the allowed public arguments',
      condition:
        'The object also has internal fields, overrides, private search switches and an API key.',
      expectedResult:
        'Omits unexpected fields and preserves the fixed part, resolved targets and page size.',
    },
  },
} satisfies CaseSuite

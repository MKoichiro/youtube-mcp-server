import type { CaseSuite } from '#test/cases/types'

/** Exercise search.list through the YouTube SDK and a local HTTP server. */
export const fetchSearchPageSuite = {
  testFile: 'test/integration/youtubeDataApi/search/fetchSearchPage.test.ts',
  cases: {
    pages: {
      id: 'integration.fetchSearchPage.pages',
      title:
        'fetches one public search page per call and sends the token only for the continuation',
      condition:
        'A search for three resource types with a query, date filter and ordering receives an empty first page with a token, then a final video result.',
      expectedResult:
        'The client sends two API-key GET requests with the same types, filters and size and no authorization header. It returns the original token, then the converted video, region, page counts and a null token.',
    },
    videoFilters: {
      id: 'integration.fetchSearchPage.videoFilters',
      title: 'sends video filters and a resolved channel without a search term',
      condition:
        'The request specifies a channel, location, radius, captions and region. The endpoint returns an empty page without a region.',
      expectedResult:
        'One request preserves the filters and omits the query. The empty final page has a null region.',
    },
    rejection: {
      id: 'integration.fetchSearchPage.rejection',
      title: 'classifies a rejected search using the request context',
      condition: 'The endpoint returns an HTTP error and a private message.',
      expectedResult: 'Returns the matching public error without a retry or the private message.',
      patterns: {
        filter: {
          label: 'invalid search filter',
          condition: 'HTTP 400 reports invalidSearchFilter.',
          expectedResult: 'Returns search conditions error 2014.',
        },
        first: {
          label: 'invalid token reason without a token',
          condition: 'HTTP 400 reports invalidPageToken on the first page.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        continuation: {
          label: 'rejected continuation token',
          condition: 'HTTP 400 reports invalidPageToken on a request carrying a page token.',
          expectedResult: 'Returns search cursor error 2015.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 reports quotaExceeded.',
          expectedResult: 'Returns quota error 3007.',
        },
        rate: {
          label: 'request rate exceeded',
          condition: 'HTTP 429 reports rateLimitExceeded.',
          expectedResult: 'Returns rate limit error 3011.',
        },
        permission: {
          label: 'access denied',
          condition: 'HTTP 403 reports forbidden.',
          expectedResult: 'Returns permission error 3009.',
        },
      },
    },
    invalidPage: {
      id: 'integration.fetchSearchPage.invalidPage',
      title: 'rejects the entire search page if one result lacks its ID',
      condition: 'HTTP 200 includes a valid video, a video without its ID and a next page token.',
      expectedResult: 'Returns error 3006 without partial results or an additional request.',
    },
    invalidJson: {
      id: 'integration.fetchSearchPage.invalidJson',
      title: 'distinguishes invalid search JSON from an invalid page',
      condition: 'The endpoint returns HTTP 200 with incomplete JSON.',
      expectedResult: 'Returns body error 3004 after one request without the parser exception.',
    },
    redirect: {
      id: 'integration.fetchSearchPage.redirect',
      title: 'rejects a redirect from the search endpoint',
      condition: 'The endpoint redirects to another path.',
      expectedResult: 'Returns network error 3002 and contacts only the original path.',
    },
    beforeAbort: {
      id: 'integration.fetchSearchPage.beforeAbort',
      title: 'propagates cancellation before sending the search',
      condition: 'The request signal is already aborted.',
      expectedResult: 'Rejects with the cancellation reason and sends no requests.',
    },
    duringAbort: {
      id: 'integration.fetchSearchPage.duringAbort',
      title: 'propagates cancellation during a search',
      condition: 'The signal aborts when the endpoint receives the request.',
      expectedResult: 'Rejects with the cancellation reason after one request.',
    },
  },
} as const satisfies CaseSuite

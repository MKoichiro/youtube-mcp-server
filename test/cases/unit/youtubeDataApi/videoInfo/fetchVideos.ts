import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const fetchVideosSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/fetchVideos.test.ts',
  cases: {
    success: {
      id: 'unit.fetchVideos.success',
      title: 'passes the fetched JSON to the parser and returns the parsed result unchanged',
      condition:
        'requestYoutubeApi returns response JSON and parsing succeeds with one valid video.',
      expectedResult:
        'requestYoutubeApi receives an API call function and the request signal once; parsing receives the response JSON and the same request once; the parsed result is returned as is and nothing is logged.',
    },
    requestParameters: {
      id: 'unit.fetchVideoInfo.requestParameters',
      title: 'calls videos.list with the expected parameters and the received options',
      condition:
        'A frozen array of two video IDs is requested, and the API call function passed to requestYoutubeApi is invoked with stream options.',
      expectedResult:
        'Calls videos.list once with a copied ID array, the snippet, contentDetails, statistics, and liveStreamingDetails parts, and the same options object, and returns the SDK response unchanged.',
    },
    emptyVideoIds: {
      id: 'unit.fetchVideoInfo.emptyVideoIds',
      title: 'rejects an empty ID list before requesting the API',
      condition: 'The video ID list is empty.',
      expectedResult:
        'Rejects with the RangeError from parameter creation, calls neither requestYoutubeApi, the SDK, nor the parser, and logs nothing.',
    },
    fetchFailure: {
      id: 'unit.fetchVideos.fetchFailure',
      title: 'returns a fetch failure without parsing',
      condition: 'Fetching returns YOUTUBE_NETWORK_ERROR.',
      expectedResult:
        'The same failure result is returned, parsing is skipped, and nothing is logged.',
    },
    parseFailure: {
      id: 'unit.getVideoInfo.parseFailure',
      title: 'returns a whole-response parse failure without logging it',
      condition: 'Parsing returns YOUTUBE_RESPONSE_INVALID with structured details.',
      expectedResult:
        'The same failure result with the detailed error is returned, and nothing is logged so that the caller logs it once.',
    },
    invalidItemLog: {
      id: 'unit.fetchVideos.invalidItemLog',
      title: 'logs each invalid video once and returns the parsed result',
      condition: 'Parsing succeeds with one valid video followed by two invalid videos.',
      expectedResult:
        'One warn record per invalid video carries its original error in response order, the valid video is not logged, and the parsed result is returned as is.',
    },
    parseException: {
      id: 'unit.getVideoInfo.parseException',
      title: 'propagates unexpected errors thrown during parsing',
      condition: 'Parsing throws an Error containing private parser details.',
      expectedResult: 'The call rejects with the same error, and nothing is logged.',
    },
    completedFetch: {
      id: 'unit.getVideoInfoCancellation.completedFetch',
      title: 'discards fetched data when cancellation is observed before parsing',
      condition: 'Fetching provides data, but the request is aborted before fetchVideos resumes.',
      expectedResult:
        'Passes the request signal to requestYoutubeApi, then rejects with the request reason, skips parsing, and logs nothing.',
    },
  },
} as const satisfies CaseSuite

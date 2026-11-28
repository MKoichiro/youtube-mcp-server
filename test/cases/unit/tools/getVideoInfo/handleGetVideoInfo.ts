import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const handleGetVideoInfoSuite = {
  testFile: 'test/unit/tools/getVideoInfo/handleGetVideoInfo.test.ts',
  cases: {
    successfulOutput: {
      id: 'unit.getVideoInfo.successfulOutput',
      title: 'returns the result items with a normalized publication date',
      condition:
        'Normalization and fetching succeed with complete video information and a UTC ISO 8601 publication string.',
      expectedResult:
        'The successful result contains one item with the input and video information; fetching receives the requested IDs and the same YouTube client with no request signal, each stage runs once, and fetched video information remains unchanged.',
    },
    nullPublicationDate: {
      id: 'unit.getVideoInfo.nullPublicationDate',
      title: 'preserves a null publication date',
      condition: 'Fetching succeeds with a null publication date.',
      expectedResult: 'The successful result retains null.',
    },
    normalizationFailure: {
      id: 'unit.getVideoInfo.normalizationFailure',
      title: 'returns input errors without fetching when every input is invalid',
      condition: 'Input normalization returns INPUT_INVALID_VIDEO for the only input.',
      expectedResult:
        'The item has a null result and the public code and message, the call completes successfully, and fetching is skipped.',
    },
    partialInputFailure: {
      id: 'unit.getVideoInfo.partialInputFailure',
      title: 'fetches valid inputs and keeps input order when some inputs are invalid',
      condition:
        'The middle of three inputs fails normalization and the fetched Map is in reverse order.',
      expectedResult:
        'Fetching receives only the two valid IDs, and the items follow the input order with one input error.',
    },
    duplicateInputs: {
      id: 'unit.getVideoInfo.duplicateInputs',
      title: 'fetches one ID for duplicate inputs and returns one item per input',
      condition: 'A URL and an ID normalize to the same video.',
      expectedResult:
        'Fetching receives one ID, and both inputs receive the same video information.',
    },
    perInputOptions: {
      id: 'unit.getVideoInfo.perInputOptions',
      title: 'applies local and global options to each input of the same video',
      condition:
        'Two inputs of the same video have different local description limits and tags under global tags true.',
      expectedResult:
        'The first result has three characters and inherited tags, the second has the full description without tags, and fetching runs once.',
    },
    fetchConditions: {
      id: 'unit.getVideoInfo.fetchConditions',
      title: 'builds fetch conditions from fetched inputs and the shared language',
      condition:
        'A fetched input omits its description, an invalid input requests a description and tags, and a shared language is set.',
      expectedResult:
        'Fetching receives the shared language with description and tags disabled, ignoring the invalid input.',
    },
    missingVideo: {
      id: 'unit.getVideoInfo.missingVideo',
      title: 'distinguishes a video missing from the API response from an input error',
      condition: 'Fetching succeeds with no entry for the requested ID.',
      expectedResult: 'The item has null result and error, and the call completes successfully.',
    },
    invalidVideoResponse: {
      id: 'unit.getVideoInfo.invalidVideoResponse',
      title: 'keeps other results when one returned video is invalid',
      condition:
        'Fetching returns a failure for one video that two inputs request and a success for another.',
      expectedResult:
        'Both inputs for the invalid video have error 3006, the other input succeeds, and the call completes successfully.',
    },
    fetchFailure: {
      id: 'unit.getVideoInfo.fetchFailure',
      title: 'returns an error when fetching fails',
      condition: 'Fetching returns YOUTUBE_NETWORK_ERROR after successful normalization.',
      expectedResult: 'The same failure result with the original error is returned.',
    },
    fetchFailureWithInvalidInput: {
      id: 'unit.getVideoInfo.fetchFailureWithInvalidInput',
      title: 'fails the whole request when fetching fails alongside an invalid input',
      condition: 'One input is valid, another is invalid, and fetching returns an error.',
      expectedResult:
        'The same failure result is returned without an item array after fetching only the valid ID.',
    },
    normalizationException: {
      id: 'unit.getVideoInfo.normalizationException',
      title: 'propagates unexpected errors thrown during normalization',
      condition: 'Normalization throws an Error containing a private API key.',
      expectedResult: 'The call rejects with the same error, and fetching is skipped.',
    },
    fetchRejection: {
      id: 'unit.getVideoInfo.fetchRejection',
      title: 'propagates unexpected rejections during fetching',
      condition: 'Fetching rejects with an Error containing a private API key.',
      expectedResult: 'The call rejects with the same error.',
    },
    requestSignal: {
      id: 'unit.getVideoInfo.requestSignal',
      title: 'passes the request signal to fetching',
      condition: 'The call receives a request signal and fetching succeeds.',
      expectedResult: 'Fetching receives the same request signal and YouTube client once.',
    },
    abortedAfterFetch: {
      id: 'unit.getVideoInfo.abortedAfterFetch',
      title: 'rejects with the cancellation reason when cancelled during fetching',
      condition: 'The request is cancelled while fetching, and fetching then completes.',
      expectedResult: 'The call rejects with the cancellation reason without returning a result.',
      patterns: {
        fetchSuccess: {
          label: 'a successful fetch',
          condition: 'Fetching then returns a successful result.',
        },
        fetchFailure: {
          label: 'a failed fetch',
          condition: 'Fetching then returns YOUTUBE_NETWORK_ERROR.',
        },
      },
    },
  },
} as const satisfies CaseSuite

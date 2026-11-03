import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const handleGetVideoInfoSuite = {
  testFile: 'test/unit/tools/getVideoInfo/handleGetVideoInfo.test.ts',
  cases: {
    successfulOutput: {
      id: 'unit.getVideoInfo.successfulOutput',
      title: 'returns matching structured and text output with a normalized publication date',
      condition:
        'Normalization, fetching, and parsing succeed with complete video information and a UTC ISO 8601 publication string.',
      expectedResult:
        'Structured and JSON text outputs contain one item with the input and video information; fetching receives the same YouTube client with no request signal, parsing receives the requested IDs, each stage runs once, success is logged once, and parsed video information remains unchanged.',
    },
    nullPublicationDate: {
      id: 'unit.getVideoInfo.nullPublicationDate',
      title: 'preserves a null publication date',
      condition: 'The parser succeeds with a null publication date.',
      expectedResult: 'Both MCP output forms retain null and one successful completion is logged.',
    },
    normalizationFailure: {
      id: 'unit.getVideoInfo.normalizationFailure',
      title: 'returns input errors without fetching or parsing when every input is invalid',
      condition: 'Input normalization returns INPUT_INVALID_VIDEO for the only input.',
      expectedResult:
        'The item has a null result and the public code and message, the call completes successfully, and fetching and parsing are skipped.',
    },
    partialInputFailure: {
      id: 'unit.getVideoInfo.partialInputFailure',
      title: 'fetches valid inputs and keeps input order when some inputs are invalid',
      condition:
        'The middle of three inputs fails normalization and the parsed Map is in reverse order.',
      expectedResult:
        'Fetching and parsing receive only the two valid IDs, and the items follow the input order with one input error.',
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
      condition: 'The parser succeeds with no entry for the requested ID.',
      expectedResult: 'The item has null result and error, and the call completes successfully.',
    },
    invalidVideoResponse: {
      id: 'unit.getVideoInfo.invalidVideoResponse',
      title: 'keeps other results when one returned video is invalid',
      condition: 'The parser fails one video that two inputs request and succeeds for another.',
      expectedResult:
        'Both inputs for the invalid video have error 3006, the other input succeeds, the call completes successfully, and the details are logged once.',
    },
    fetchFailure: {
      id: 'unit.getVideoInfo.fetchFailure',
      title: 'returns an error without parsing when fetching fails',
      condition: 'Fetching returns YOUTUBE_NETWORK_ERROR after successful normalization.',
      expectedResult:
        'The public network error is returned and logged using the original error; parsing is skipped.',
    },
    fetchFailureWithInvalidInput: {
      id: 'unit.getVideoInfo.fetchFailureWithInvalidInput',
      title: 'fails the whole request when fetching fails alongside an invalid input',
      condition: 'One input is valid, another is invalid, and fetching returns an error.',
      expectedResult:
        'The public network error is returned without an item array after fetching only the valid ID.',
    },
    parseFailure: {
      id: 'unit.getVideoInfo.parseFailure',
      title: 'returns an error when parsing fails',
      condition: 'Parsing returns YOUTUBE_RESPONSE_INVALID with structured details.',
      expectedResult:
        'The MCP response contains only the fixed public message and code, while the original detailed error is logged.',
    },
    normalizationException: {
      id: 'unit.getVideoInfo.normalizationException',
      title: 'hides unexpected errors thrown during normalization',
      condition: 'Normalization throws an Error containing a private API key.',
      expectedResult:
        'A fixed UNEXPECTED_ERROR response is returned once, the original cause is logged, and fetching and parsing are skipped.',
    },
    fetchRejection: {
      id: 'unit.getVideoInfo.fetchRejection',
      title: 'hides unexpected rejections during fetching',
      condition: 'Fetching rejects with an Error containing a private API key.',
      expectedResult:
        'A fixed UNEXPECTED_ERROR response is returned once, the original cause is logged, and parsing is skipped.',
    },
    parseException: {
      id: 'unit.getVideoInfo.parseException',
      title: 'hides unexpected errors thrown during parsing',
      condition: 'Parsing throws an Error containing private parser details.',
      expectedResult:
        'A fixed UNEXPECTED_ERROR response is returned, the original cause is logged, and no success log is emitted.',
    },
    jsonSerializationFailure: {
      id: 'unit.getVideoInfo.jsonSerializationFailure',
      title: 'reports a failure if output JSON serialization throws',
      condition: 'A parsed thumbnail has a toJSON method that throws.',
      expectedResult:
        'A fixed UNEXPECTED_ERROR response is returned; the logged error retains the original cause, and no success log is emitted.',
    },
    timingAndLifecycle: {
      id: 'unit.getVideoInfo.timingAndLifecycle',
      title: 'logs one start and one completion with the elapsed duration',
      condition: 'A successful call runs with mocked start and end times 25 ms apart.',
      expectedResult:
        'Exactly one start and one successful completion record are emitted, with durationMs 25 and no input or API key fields.',
    },
  },
} as const satisfies CaseSuite

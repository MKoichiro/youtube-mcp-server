import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const getVideoInfoSuite = {
  testFile: 'test/unit/tools/getVideoInfo.test.ts',
  cases: {
    successfulOutput: {
      id: 'unit.getVideoInfo.successfulOutput',
      title: 'returns matching structured and text output with a normalized publication date',
      condition:
        'Normalization, fetching, and parsing succeed with complete video information and a UTC ISO 8601 publication string.',
      expectedResult:
        'Structured and JSON text outputs match; fetching receives the same YouTube client with no request signal, each stage runs once, success is logged once, and parsed video information remains unchanged.',
    },
    nullPublicationDate: {
      id: 'unit.getVideoInfo.nullPublicationDate',
      title: 'preserves a null publication date',
      condition: 'The parser succeeds with a null publication date.',
      expectedResult: 'Both MCP output forms retain null and one successful completion is logged.',
    },
    normalizationFailure: {
      id: 'unit.getVideoInfo.normalizationFailure',
      title: 'returns an error without fetching or parsing when normalization fails',
      condition: 'Input normalization returns INPUT_INVALID_VIDEO.',
      expectedResult:
        'The public input error is returned and logged using the original error; fetching and parsing are skipped.',
    },
    fetchFailure: {
      id: 'unit.getVideoInfo.fetchFailure',
      title: 'returns an error without parsing when fetching fails',
      condition: 'Fetching returns YOUTUBE_NETWORK_ERROR after successful normalization.',
      expectedResult:
        'The public network error is returned and logged using the original error; parsing is skipped.',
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
      condition: 'The parsed thumbnails have a toJSON method that throws.',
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

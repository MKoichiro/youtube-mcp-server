import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const getVideoInfoSuite = {
  testFile: 'test/integration/tools/getVideoInfo.test.ts',
  cases: {
    successfulResponse: {
      id: 'integration.getVideoInfo.successfulResponse',
      title: 'converts a YouTube API response into an MCP result for a video URL',
      condition:
        'A shortened video URL with a start time is supplied and the real SDK receives complete valid metadata from the local HTTP fixture.',
      expectedResult:
        'The MCP result contains normalized video metadata and matching JSON text; one GET request uses the normalized ID, API key, and required parts, and a success completion is logged.',
    },
    invalidVideo: {
      id: 'integration.getVideoInfo.invalidVideo',
      title: 'returns an input error without an HTTP request for an invalid video',
      condition: 'The video string is neither a valid URL nor a valid video ID.',
      expectedResult:
        'One MCP error and one failure completion identify input error 2001, and no request reaches the local HTTP fixture.',
    },
    httpFailure: {
      id: 'integration.getVideoInfo.httpFailure',
      title: 'returns an MCP error for an unsuccessful HTTP response',
      condition: 'The real SDK receives HTTP 403 with an empty JSON object from the local fixture.',
      expectedResult:
        'One MCP error reports permission error 3009; one error-level completion retains status 403 without a cause, after exactly one HTTP request.',
    },
    noVideos: {
      id: 'integration.getVideoInfo.noVideos',
      title: 'returns an MCP error when the API response contains no videos',
      condition: 'The YouTube response contains an empty items array.',
      expectedResult:
        'One MCP error and one failure completion identify error 3005 after exactly one SDK request reaches the local HTTP fixture.',
    },
    absentMetadata: {
      id: 'integration.getVideoInfo.absentMetadata',
      title: 'returns all output fields when optional metadata is absent',
      condition: 'The API supplies only the required video ID and omits all optional metadata.',
      expectedResult:
        'All output keys are present, missing values become null or an empty thumbnail array, and the structured result matches its JSON text.',
    },
    invalidResponse: {
      id: 'integration.getVideoInfo.invalidResponse',
      title: 'distinguishes a successful API request from a failed response validation',
      condition:
        'The HTTP request and JSON decoding succeed, but the response contains a numeric video ID.',
      expectedResult:
        'Request completion is logged as successful, while one tool failure reports YOUTUBE_RESPONSE_INVALID with code 3006.',
    },
    allValidationDetails: {
      id: 'integration.getVideoInfo.allValidationDetails',
      title: 'logs all validation details while returning one fixed MCP error',
      condition:
        'One response contains an invalid title, a fractional negative thumbnail width, and an invalid duration.',
      expectedResult:
        'The MCP client receives one fixed error 3006; one completion log retains all four validation details without copying private input values.',
    },
    invalidJsonBody: {
      id: 'integration.getVideoInfo.invalidJsonBody',
      title: 'returns a body error without exposing an invalid JSON response',
      condition: 'An HTTP 200 response body contains private text that is not valid JSON.',
      expectedResult:
        'The MCP result identifies body error 3004 and excludes the response text; the completion retains a SyntaxError cause, records failure, and only one HTTP request is sent.',
    },
    networkFailure: {
      id: 'integration.getVideoInfo.networkFailure',
      title: 'returns a network error without exposing the external failure',
      condition:
        'The local HTTP fixture closes the socket before sending response headers, causing the real SDK request to reject.',
      expectedResult:
        'The fixed MCP error identifies 3002 without exposing the SDK message, API key, or request URL; the warning retains the exact SDK rejection object and the fixture receives one request.',
    },
  },
} as const satisfies CaseSuite

import type { CaseSuite } from '#test/cases/types'

const patterns = {
  stdio: {
    label: 'stdio',
    condition: 'The client starts the stdio fixture that runs the built startup function.',
  },
  legacy: {
    label: 'stateful HTTP',
    condition: 'The client negotiates the 2025-11-25 protocol and keeps a session.',
  },
  modern: {
    label: 'stateless HTTP',
    condition: 'The client pins the 2026-07-28 protocol and runs without a session.',
  },
} as const

/** Video analysis through the built server, against YouTube and Gemini fixtures owned by the test. */
export const analyzeVideoSuite = {
  testFile: 'test/e2e/analyzeVideo.test.ts',
  cases: {
    notConfigured: {
      id: 'e2e.analyzeVideo.notConfigured',
      title: 'lists analyze-video without a Gemini API key and rejects its calls with 3401',
      condition:
        'The server starts without a Gemini API key but with the Gemini fixture URL. The client lists the tools, calls analyze-video, then calls get-video-info.',
      expectedResult:
        'tools/list returns 15 tools including analyze-video. analyze-video returns error 3401 without a YouTube or Gemini request, and get-video-info still returns the video after one YouTube request.',
      patterns,
    },
    continuation: {
      id: 'e2e.analyzeVideo.continuation',
      title: 'analyzes a long video in two calls by continuing from the returned range',
      condition:
        'With a Gemini API key and model configured, the client asks about a one-hour video without a range, then repeats the call with startSeconds set to the first analyzedRange.endSeconds.',
      expectedResult:
        'The first analyzedRange starts at 0 and stops at the span limit before the video ends, and the second starts where the first ended. Each call sends one Gemini request with the key, the configured model and the analyzed range as offsets. Structured results match their JSON text, and the server logs omit the Gemini API key.',
      patterns,
    },
    rejectedBeforeAnalysis: {
      id: 'e2e.analyzeVideo.rejectedBeforeAnalysis',
      title: 'rejects a start at the video length and a missing video before calling Gemini',
      condition:
        'With a Gemini API key configured, the client asks about the one-hour video with startSeconds equal to its length, then about a video that the YouTube fixture omits.',
      expectedResult:
        'The calls return errors 2011 and 3005 after one YouTube request each, and no request reaches Gemini.',
      patterns,
    },
    geminiHttpErrors: {
      id: 'e2e.analyzeVideo.geminiHttpErrors',
      title: 'classifies Gemini HTTP 401, 429 and 500 responses without retrying',
      condition:
        'With a Gemini API key configured, the Gemini fixture answers three analyze-video calls with HTTP 401, 429 and 500 in turn.',
      expectedResult:
        'The calls return errors 3402, 3404 and 3409, each after exactly one Gemini request, and the server logs omit the Gemini API key.',
      patterns,
    },
    cancellation: {
      id: 'e2e.analyzeVideo.cancellation',
      title: 'aborts the Gemini request when the client cancels the call',
      condition:
        'With a Gemini API key configured, the Gemini fixture holds its response, and the client cancels analyze-video after the request arrives.',
      expectedResult:
        'The client call rejects, and the server closes its only Gemini request without waiting for the response. The logs record the analysis and the tool call as cancelled and omit the Gemini API key.',
      patterns,
    },
  },
} as const satisfies CaseSuite

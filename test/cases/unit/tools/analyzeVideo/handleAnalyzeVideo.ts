import type { CaseSuite } from '#test/cases/types'

/** Cover the order of the YouTube and Gemini calls, their failures, timeouts and cancellation. */
export const handleAnalyzeVideoSuite = {
  testFile: 'test/unit/tools/analyzeVideo/handleAnalyzeVideo.test.ts',
  cases: {
    analyzed: {
      id: 'unit.handleAnalyzeVideo.analyzed',
      title: 'analyzes the resolved range and returns the evidence unchanged',
      condition:
        'A video URL starting at 600 seconds of a 3,600-second video, with no fps or media resolution. The analyzer cites one scene inside the range and one after it.',
      expectedResult:
        'Reads the video once and analyzes 600 to 1,500 seconds once without fps or mediaResolution. Returns both scenes, the range, the length, null settings and the model.',
    },
    requestedSettings: {
      id: 'unit.handleAnalyzeVideo.requestedSettings',
      title: 'sends and reports the requested fps and media resolution',
      condition: 'The input asks for 2 frames per second at high resolution.',
      expectedResult:
        'The analyzer receives both values, the range ends at the 164 seconds that the limit allows, and the settings report both values.',
    },
    notConfigured: {
      id: 'unit.handleAnalyzeVideo.notConfigured',
      title: 'requires a Gemini API key before any request',
      condition: 'No analyzer is configured.',
      expectedResult: 'Returns error 3401 without reading the video or normalizing its reference.',
      patterns: {
        validVideo: { label: 'valid video', condition: 'The video reference is a valid ID.' },
        invalidVideo: {
          label: 'invalid video',
          condition: 'The video reference is empty, and the key check comes first.',
        },
      },
    },
    invalidVideo: {
      id: 'unit.handleAnalyzeVideo.invalidVideo',
      title: 'rejects an invalid video reference before reading the video',
      condition: 'An analyzer is configured and the video reference is empty.',
      expectedResult: 'Returns the video input error without calling YouTube or the analyzer.',
    },
    notAnalyzed: {
      id: 'unit.handleAnalyzeVideo.notAnalyzed',
      title: 'stops before analysis when the video or its range cannot be used',
      condition: 'Reading the video fails, or the video, its length or the range is unusable.',
      expectedResult:
        'Reads the video once, returns the failure for that stage, and does not call the analyzer.',
      patterns: {
        youtubeFailure: {
          label: 'YouTube failure',
          condition: 'The videos.list call fails with a quota error.',
        },
        missingVideo: {
          label: 'missing video',
          condition: 'The response has no entry for the video. Returns error 3005.',
        },
        invalidVideoData: {
          label: 'invalid video data',
          condition: 'The entry for the video failed validation.',
        },
        unknownDuration: {
          label: 'unknown length',
          condition: 'YouTube reports no length for the video. Returns error 3411.',
        },
        invalidRange: {
          label: 'invalid range',
          condition: 'The start is at the end of the video. Returns error 2011 with the length.',
        },
      },
    },
    analysisFailure: {
      id: 'unit.handleAnalyzeVideo.analysisFailure',
      title: 'returns the analyzer failure unchanged',
      condition: 'The analyzer returns a rate limit failure.',
      expectedResult: 'Returns the same error after one analysis request.',
    },
    timeout: {
      id: 'unit.handleAnalyzeVideo.timeout',
      title: 'times out a slow analysis without retrying it',
      condition: 'The analysis does not finish within 50 seconds.',
      expectedResult:
        'Returns error 3407 with the time limit and aborts the analysis signal. The analyzer is called once and the MCP request stays active.',
    },
    cancelled: {
      id: 'unit.handleAnalyzeVideo.cancelled',
      title: 'stops with the cancellation reason during analysis',
      condition: 'The MCP client cancels the request while the analysis is pending.',
      expectedResult:
        'Rejects with the cancellation reason, aborts the analysis signal, and calls the analyzer once.',
    },
  },
} satisfies CaseSuite

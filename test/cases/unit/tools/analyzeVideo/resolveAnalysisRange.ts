import type { CaseSuite } from '#test/cases/types'

/** Check how the analysis range is resolved from the input, the video length, and the token limit. */
export const resolveAnalysisRangeSuite = {
  testFile: 'test/unit/tools/analyzeVideo/resolveAnalysisRange.test.ts',
  cases: {
    resolvedRange: {
      id: 'unit.resolveAnalysisRange.resolvedRange',
      title: 'resolves the range from the requested positions and the video length',
      condition:
        'The default settings allow 900 seconds, and the start is before the end of the video.',
      expectedResult:
        'The start is the requested start or 0. The end is the smallest of the requested end, the video length, and the start plus 900 seconds.',
      patterns: {
        omitted: {
          label: 'omitted range on a long video',
          condition: 'A 3,600-second video with no start or end.',
        },
        omittedShortVideo: {
          label: 'omitted range on a short video',
          condition: 'A 300-second video with no start or end.',
        },
        startOnly: {
          label: 'start only',
          condition: 'A 3,600-second video starting at 600 seconds.',
        },
        endBeyondDuration: {
          label: 'end beyond the video length',
          condition: 'A 3,600-second video from 3,000 to 5,000 seconds.',
        },
        endWithinLimit: {
          label: 'end within the limit',
          condition: 'A 3,600-second video from 100 to 400 seconds.',
        },
        limitCutsEnd: {
          label: 'end cut by the limit',
          condition: 'A 3,600-second video from 0 to 2,000 seconds.',
        },
        fractionalSeconds: {
          label: 'fractional seconds',
          condition: 'A 3,600-second video from 12.5 to 47.25 seconds.',
        },
      },
    },
    tokenLimit: {
      id: 'unit.resolveAnalysisRange.tokenLimit',
      title: 'changes the longest range with fps and media resolution',
      condition: 'A 3,600-second video with no start or end and the given sampling settings.',
      expectedResult:
        'The range ends at the token limit divided by the estimated tokens per second, rounded down.',
      patterns: {
        low: {
          label: 'low resolution',
          condition: 'mediaResolution is low, estimated like no resolution: 105 tokens per second.',
        },
        high: {
          label: 'high resolution',
          condition:
            'mediaResolution is high: 303 tokens per second, rounding 311.9 seconds down to 311.',
        },
        threeFps: {
          label: 'three frames per second',
          condition: 'fps is 3: 251 tokens per second, rounding 376.5 seconds down to 376.',
        },
        halfFps: {
          label: 'half a frame per second',
          condition: 'fps is 0.5: 68.5 tokens per second, rounding 1,379.6 seconds down to 1,379.',
        },
        maximumSettings: {
          label: 'largest settings',
          condition:
            'fps is 24 and mediaResolution is high: 6,536 tokens per second, rounding 14.5 seconds down to 14.',
        },
      },
    },
    shortRemainder: {
      id: 'unit.resolveAnalysisRange.shortRemainder',
      title: 'includes a short remainder of the requested range instead of leaving it',
      condition:
        'The token limit cuts the range and leaves part of the requested range for a following request.',
      expectedResult:
        'The range ends at the requested end when the remainder is shorter than 2 seconds, and at the token limit otherwise.',
      patterns: {
        remainderUnderMinimum: {
          label: 'remainder under 2 seconds',
          condition:
            'A 3,601-second video starting at 2,700 seconds: the limit ends at 3,600 and leaves 1 second.',
        },
        remainderAtMinimum: {
          label: 'remainder of exactly 2 seconds',
          condition:
            'A 3,602-second video starting at 2,700 seconds: the limit ends at 3,600 and leaves 2 seconds.',
        },
        requestedEndUnderMinimum: {
          label: 'requested end under 2 seconds past the limit',
          condition:
            'A 3,600-second video from 0 to 901.5 seconds: the limit ends at 900 and leaves 1.5 seconds.',
        },
        maximumSettingsNearEnd: {
          label: 'largest settings near the end',
          condition:
            'A 54-second video starting at 39 seconds with fps 24 and mediaResolution high: the limit ends at 53 and leaves 1 second.',
        },
      },
    },
    invalidRange: {
      id: 'unit.resolveAnalysisRange.invalidRange',
      title: 'rejects a range outside the video or an end that is not after the start',
      condition: 'The start is not before the end of the video, or the end is not after the start.',
      expectedResult: 'Returns error 2011 with the video length.',
      patterns: {
        startAtDuration: {
          label: 'start at the video length',
          condition: 'A 3,600-second video starting at 3,600 seconds.',
        },
        startBeyondDuration: {
          label: 'start beyond the video length',
          condition: 'A 3,600-second video starting at 4,000 seconds.',
        },
        zeroDuration: {
          label: 'video of length zero',
          condition: 'A 0-second video with no start or end.',
        },
        endAtStart: {
          label: 'end at the start',
          condition: 'A 3,600-second video from 100 to 100 seconds.',
        },
        endBeforeStart: {
          label: 'end before the start',
          condition: 'A 3,600-second video from 100 to 50 seconds.',
        },
      },
    },
  },
} satisfies CaseSuite

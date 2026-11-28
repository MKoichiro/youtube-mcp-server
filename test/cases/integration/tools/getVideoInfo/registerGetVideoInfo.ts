import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const registerGetVideoInfoSuite = {
  testFile: 'test/integration/tools/getVideoInfo/registerGetVideoInfo.test.ts',
  cases: {
    toolDefinition: {
      id: 'integration.registerGetVideoInfo.toolDefinition',
      title: 'publishes a read-only tool with required input and output fields',
      condition:
        'An MCP client lists tools after registration against the real SDK and an in-memory transport.',
      expectedResult:
        'Exactly one read-only tool exposes only the required videos input with its count limits and descriptions, the option defaults, special values, and override order, and how to read a shortened description in full; the output is an array of items with required input, result, and error fields, the result publishes all required video fields, no API key is published, and no handler runs.',
    },
    serverApiKey: {
      id: 'integration.registerGetVideoInfo.serverApiKey',
      title: 'passes the videos, shared YouTube client, and request signal to the handler',
      condition: 'The client calls the registered tool with a valid videos array.',
      expectedResult:
        'The handler receives the videos, identical server-configured YouTube client, and an AbortSignal exactly once, and successful structured content and JSON text are returned.',
    },
    invalidInputType: {
      id: 'integration.registerGetVideoInfo.invalidInputType',
      title: 'rejects invalid video input before calling the handler',
      condition: 'A client supplies an argument object that does not satisfy the videos input.',
      expectedResult: 'The SDK returns an input validation error without invoking the handler.',
      patterns: {
        missingVideo: {
          label: 'missing video',
          condition: 'A videos element has no video property.',
        },
        numericVideo: {
          label: 'numeric video',
          condition: 'The video property of an element is a number.',
        },
        nullVideo: {
          label: 'null video',
          condition: 'The video property of an element is null.',
        },
        singleVideo: {
          label: 'single video input',
          condition: 'The arguments use the previous single video property.',
        },
        emptyVideos: {
          label: 'empty videos',
          condition: 'The videos array has no elements.',
        },
        clientApiKey: {
          label: 'client API key',
          condition: 'The arguments contain an additional apiKey property.',
        },
        tooManyVideos: {
          label: 'too many videos',
          condition: 'The videos array has 51 elements.',
        },
        belowMinimumDescriptionLimit: {
          label: 'description limit below the minimum',
          condition: 'The global descriptionMaxChars is -2.',
        },
        fractionalDescriptionLimit: {
          label: 'fractional description limit',
          condition: 'The local descriptionMaxChars is 1.5.',
        },
        unknownOption: {
          label: 'unknown option',
          condition: 'The global options contain an undefined key.',
        },
        localLanguage: {
          label: 'language in local options',
          condition: 'The language key is supplied in the local options of an element.',
        },
        invalidLanguage: {
          label: 'invalid language tag',
          condition: 'The global language uses an underscore instead of a hyphen.',
        },
      },
    },
    acceptedVideoCounts: {
      id: 'integration.registerGetVideoInfo.acceptedVideoCounts',
      title: 'accepts the minimum and maximum number of videos',
      condition: 'A client supplies a videos array at a count boundary.',
      expectedResult: 'The handler receives the unchanged videos array exactly once.',
      patterns: {
        minimum: {
          label: 'one video',
          condition: 'The videos array has one element.',
        },
        maximum: {
          label: 'fifty videos',
          condition: 'The videos array has 50 elements.',
        },
      },
    },
    forwardedOptions: {
      id: 'integration.registerGetVideoInfo.forwardedOptions',
      title: 'passes validated options to the handler without filling in defaults',
      condition: 'A client supplies valid local and global options, leaving the local tags unset.',
      expectedResult:
        'The handler receives the unchanged arguments exactly once, so an omitted local option can still inherit the global option.',
    },
    emptyVideo: {
      id: 'integration.registerGetVideoInfo.emptyVideo',
      title: 'delegates an empty string to the handler for video validation',
      condition:
        'The client supplies an empty string as the video and the handler returns a video validation failure.',
      expectedResult:
        'String schema validation allows the call, the handler receives the empty string and identical shared YouTube client exactly once, and its error reaches the client.',
    },
    cancelledBeforeHandler: {
      id: 'integration.registerGetVideoInfo.cancelledBeforeHandler',
      title: 'does not start a handler after its connection closes during input validation',
      condition:
        'Input validation is suspended through a public schema update; the connection closes and the returned wait function finishes before validation resumes.',
      expectedResult:
        'The client call is rejected and the deferred handler never calls handleGetVideoInfo after shutdown.',
    },
    invalidOutput: {
      id: 'integration.registerGetVideoInfo.invalidOutput',
      title: 'rejects invalid successful output',
      condition:
        'The handler reports success but supplies structured content that violates the registered output schema.',
      expectedResult: 'The SDK returns an output validation error.',
      patterns: {
        missingFields: {
          label: 'missing fields',
          condition: 'The result contains only videoId and omits the other required output keys.',
        },
        nullThumbnails: {
          label: 'null thumbnails',
          condition: 'The thumbnails property is null instead of an array.',
        },
        negativeDuration: {
          label: 'negative duration',
          condition: 'durationSeconds is -1.',
        },
        fractionalDuration: {
          label: 'fractional duration',
          condition: 'durationSeconds is 1.5.',
        },
        numericStatistic: {
          label: 'numeric statistic',
          condition: 'The view count is the number 123 instead of a string or null.',
        },
        missingStatistic: {
          label: 'missing statistic',
          condition: 'The statistics object omits commentCount.',
        },
        unknownLiveStatus: {
          label: 'unknown live status',
          condition:
            'The live status is "completed", which is not one of none, upcoming, and live.',
        },
        negativeThumbnailWidth: {
          label: 'negative thumbnail width',
          condition: 'A thumbnail width is -1.',
        },
        fractionalThumbnailHeight: {
          label: 'fractional thumbnail height',
          condition: 'A thumbnail height is 1.5.',
        },
        resultAndError: {
          label: 'result and error',
          condition: 'One item has both video information and an input error.',
        },
        missingError: {
          label: 'missing error',
          condition: 'One item omits the error property.',
        },
        nonIntegerErrorCode: {
          label: 'non-integer error code',
          condition: 'An input error code is 2001.5.',
        },
      },
    },
    zeroAndNullableOutput: {
      id: 'integration.registerGetVideoInfo.zeroAndNullableOutput',
      title: 'accepts zero dimensions and nullable output fields',
      condition:
        'The handler returns zero duration and thumbnail width, a null thumbnail height, and nullable metadata fields.',
      expectedResult:
        'The SDK accepts the response as successful and preserves its structured content.',
    },
  },
} as const satisfies CaseSuite

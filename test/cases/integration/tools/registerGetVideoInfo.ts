import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const registerGetVideoInfoSuite = {
  testFile: 'test/integration/tools/registerGetVideoInfo.test.ts',
  cases: {
    toolDefinition: {
      id: 'integration.registerGetVideoInfo.toolDefinition',
      title: 'publishes a read-only tool with required input and output fields',
      condition:
        'An MCP client lists tools after registration against the real SDK and an in-memory transport.',
      expectedResult:
        'Exactly one read-only tool exposes only the required video input and all required output fields, including publishedAt without publishedDate; no API key is published and no handler runs.',
    },
    serverApiKey: {
      id: 'integration.registerGetVideoInfo.serverApiKey',
      title: 'passes the video, shared YouTube client, and request signal to the handler',
      condition:
        'The client calls the registered tool with a valid video and a client-supplied apiKey property.',
      expectedResult:
        'The handler receives the video, identical server-configured YouTube client, and an AbortSignal exactly once; client-supplied apiKey is ignored, and successful structured content and JSON text are returned.',
    },
    invalidInputType: {
      id: 'integration.registerGetVideoInfo.invalidInputType',
      title: 'rejects invalid video input before calling the handler',
      condition:
        'A client supplies an argument object that does not satisfy the required string video input.',
      expectedResult: 'The SDK returns an input validation error without invoking the handler.',
      patterns: {
        missingVideo: {
          label: 'missing video',
          condition: 'The arguments object has no video property.',
        },
        numericVideo: {
          label: 'numeric video',
          condition: 'The video property is a number.',
        },
        nullVideo: {
          label: 'null video',
          condition: 'The video property is null.',
        },
      },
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
        'The client call is rejected and the deferred handler never calls getVideoInfo after shutdown.',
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
        negativeThumbnailWidth: {
          label: 'negative thumbnail width',
          condition: 'A thumbnail width is -1.',
        },
        fractionalThumbnailHeight: {
          label: 'fractional thumbnail height',
          condition: 'A thumbnail height is 1.5.',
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

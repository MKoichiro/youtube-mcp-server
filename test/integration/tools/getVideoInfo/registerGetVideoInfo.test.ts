import type { youtube_v3 } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer, type RegisteredTool } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import { registerGetVideoInfo } from '#src/tools/getVideoInfo/registerGetVideoInfo'
import type { VideoResultItem } from '#src/tools/getVideoInfo/schema/structuredContentSchema'
import { createToolRunner, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerGetVideoInfoSuite } from '#test/cases/integration/tools/getVideoInfo/registerGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = registerGetVideoInfoSuite.cases

// Replace only the log destination and exercise runTool's log context and MCP response conversion.
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// Stub retrieval and use the SDK for registered schema validation and MCP requests and responses.
vi.mock('#src/tools/getVideoInfo/handleGetVideoInfo')
const handleGetVideoInfoMock = vi.mocked(handleGetVideoInfo)
const output = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  title: null,
  channelId: null,
  channelTitle: null,
  description: null,
  descriptionTruncated: false,
  publishedAt: null,
  durationSeconds: null,
  thumbnails: [],
  normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
  statistics: { viewCount: null, likeCount: null, commentCount: null },
  hasManualCaptions: null,
  defaultLanguage: null,
  defaultAudioLanguage: null,
  liveStatus: null,
  liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
  retrievedAt: '2026-10-30T00:00:00.000Z',
}
const videos = [{ video: YTF.VIDEO_ID.DEFAULT }]
const results = [{ input: YTF.VIDEO_ID.DEFAULT, result: output, error: null }]

/**
 * Wrap the video information in a results array for a single input.
 *
 * @param value - Video information returned for the default fixture ID.
 * @returns A single successful item in the public batch format.
 */
const withResult = (value: unknown): unknown[] => [
  { input: YTF.VIDEO_ID.DEFAULT, result: value, error: null },
]

let youtubeClient: youtube_v3.Youtube
let client: Client
let server: McpServer
let registeredTool: RegisteredTool
let waitForTools: ToolRunner['waitForTools']

beforeEach(async () => {
  handleGetVideoInfoMock.mockReset()
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // Block external requests even if the registered tool accidentally calls the SDK directly.
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  handleGetVideoInfoMock.mockResolvedValue(success(results))
  client = new Client({ name: 'tool-registration-test', version: '1.0.0' })
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  const registerTool = vi.spyOn(server, 'registerTool')
  const runner = createToolRunner()
  waitForTools = runner.waitForTools
  registerGetVideoInfo(server, youtubeClient, runner.runTool)
  const registration = registerTool.mock.results[0]
  if (registration?.type !== 'return') {
    throw new Error('Expected a registered tool.')
  }
  registeredTool = registration.value
  registerTool.mockRestore()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  try {
    await Promise.all([client.close(), server.close()])
  } finally {
    vi.restoreAllMocks()
  }
})

describe('registerGetVideoInfo', () => {
  // Registration performs no retrieval. Advertise videos and globalOptions without requesting the server's API key.
  it(caseTitle(cases.toolDefinition), async () => {
    const { tools } = await client.listTools()
    // Publish shared descriptions for local and global options, including defaults and special values.
    const optionDescriptions = {
      descriptionMaxChars: {
        description: expect.stringContaining(
          'Defaults to 500. Use -1 for the full text, or 0 to omit',
        ) as unknown,
      },
      tags: { description: expect.stringContaining('Defaults to false') as unknown },
    }

    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({
      name: 'get-video-info',
      title: 'Get YouTube video information',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        required: ['videos'],
        properties: {
          videos: {
            type: 'array',
            minItems: 1,
            maxItems: 50,
            description: expect.stringContaining('1 to 50') as unknown,
            items: {
              properties: {
                video: {
                  type: 'string',
                  description: expect.stringContaining('youtube-nocookie.com') as unknown,
                },
                localOptions: {
                  description: expect.stringContaining('overrides') as unknown,
                  properties: optionDescriptions,
                },
              },
            },
          },
          globalOptions: {
            description: expect.stringContaining('overridden by localOptions') as unknown,
            properties: {
              ...optionDescriptions,
              language: {
                type: 'string',
                description: expect.stringContaining('BCP 47') as unknown,
              },
            },
          },
        },
      },
      // For the older protocol the SDK wraps array output schemas in an object with a result property.
      outputSchema: {
        type: 'object',
        required: ['result'],
        properties: {
          result: {
            type: 'array',
            items: {
              anyOf: [
                {
                  required: ['input', 'result', 'error'],
                  properties: {
                    result: {
                      required: [
                        'videoId',
                        'title',
                        'channelId',
                        'channelTitle',
                        'publishedAt',
                        'durationSeconds',
                        'thumbnails',
                        'normalizedVideoUrl',
                        'statistics',
                        'hasManualCaptions',
                        'defaultLanguage',
                        'defaultAudioLanguage',
                        'liveStatus',
                        'liveStreamingDetails',
                        'retrievedAt',
                      ],
                    },
                  },
                },
                { required: ['input', 'result', 'error'] },
              ],
            },
          },
        },
      },
    })
    expect(Object.keys(tools[0]?.inputSchema.properties ?? {})).toEqual(['videos', 'globalOptions'])
    expect(tools[0]?.description).toContain('1 to 50 inputs')
    expect(tools[0]?.description).toContain('limited to 500 characters by default')
    expect(tools[0]?.description).toContain('descriptionTruncated is true only when')
    expect(tools[0]?.description).toContain('descriptionMaxChars set to -1')
    expect(JSON.stringify(tools)).not.toContain(YTF.API_KEY.DUMMY)
    expect(handleGetVideoInfoMock).not.toHaveBeenCalled()
  })

  // Forward the client's videos, shared YouTube client and SDK signal to the handler.
  it(caseTitle(cases.serverApiKey), async () => {
    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { videos },
    })

    expect(handleGetVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
      { videos },
      youtubeClient,
      expect.any(AbortSignal) as unknown,
    )
    expect(handleGetVideoInfoMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expect(result).toMatchObject({
      isError: false,
      structuredContent: { result: results },
      content: [{ type: 'text', text: JSON.stringify(results) }],
    })
  })

  // Reject arguments that violate the input contract before retrieval.
  it.each(
    caseRows(cases.invalidInputType, {
      missingVideo: { arguments: { videos: [{}] } },
      numericVideo: { arguments: { videos: [{ video: 123 }] } },
      nullVideo: { arguments: { videos: [{ video: null }] } },
      singleVideo: { arguments: { video: YTF.VIDEO_ID.DEFAULT } },
      emptyVideos: { arguments: { videos: [] } },
      clientApiKey: { arguments: { videos, apiKey: 'client-supplied-key' } },
      tooManyVideos: {
        arguments: { videos: Array.from({ length: 51 }, () => videos[0]) },
      },
      belowMinimumDescriptionLimit: {
        arguments: { videos, globalOptions: { descriptionMaxChars: -2 } },
      },
      fractionalDescriptionLimit: {
        arguments: {
          videos: [{ video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: 1.5 } }],
        },
      },
      unknownOption: { arguments: { videos, globalOptions: { maxResults: 1 } } },
      localLanguage: {
        arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT, localOptions: { language: 'ja' } }] },
      },
      invalidLanguage: { arguments: { videos, globalOptions: { language: 'en_US' } } },
    }),
  )('$name', async ({ data: { arguments: args } }) => {
    const result = await client.callTool({ name: 'get-video-info', arguments: args })

    expectMcpErrorContaining(result, 'Input validation error:')
    expect(handleGetVideoInfoMock).not.toHaveBeenCalled()
  })

  // Pass both the minimum and maximum permitted counts through validation to the handler.
  it.each(caseRows(cases.acceptedVideoCounts, { minimum: 1, maximum: 50 }))(
    '$name',
    async ({ data: count }) => {
      const inputs = Array.from({ length: count }, () => ({ video: YTF.VIDEO_ID.DEFAULT }))

      await client.callTool({ name: 'get-video-info', arguments: { videos: inputs } })

      expect(handleGetVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
        { videos: inputs },
        youtubeClient,
        expect.any(AbortSignal) as unknown,
      )
    },
  )

  // Pass validated options to the handler with defaults still unset.
  it(caseTitle(cases.forwardedOptions), async () => {
    const input = {
      videos: [{ video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: -1 } }],
      globalOptions: { descriptionMaxChars: 0, tags: true, language: 'ja' },
    }

    await client.callTool({ name: 'get-video-info', arguments: input })

    expect(handleGetVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
      input,
      youtubeClient,
      expect.any(AbortSignal) as unknown,
    )
  })

  // Allow empty strings through type validation and delegate URL and ID validation to handleGetVideoInfo.
  it(caseTitle(cases.emptyVideo), async () => {
    const error = new AppError(EN.INPUT_INVALID_VIDEO)
    handleGetVideoInfoMock.mockResolvedValue({ ok: false, error })

    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { videos: [{ video: '' }] },
    })

    expect(handleGetVideoInfoMock).toHaveBeenCalledExactlyOnceWith(
      { videos: [{ video: '' }] },
      youtubeClient,
      expect.any(AbortSignal) as unknown,
    )
    expect(handleGetVideoInfoMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expectMcpErrorContaining(result, `${error.message} [${error.code}]`)
  })

  // If the connection closes during input validation, skip retrieval after validation completes.
  it(caseTitle(cases.cancelledBeforeHandler), async () => {
    let markValidationStarted!: () => void
    let resumeValidation!: () => void
    const validationStarted = new Promise<void>((resolve) => {
      markValidationStarted = resolve
    })
    const validationResumed = new Promise<void>((resolve) => {
      resumeValidation = resolve
    })
    registeredTool.update({
      paramsSchema: z
        .object({ videos: z.array(z.object({ video: z.string() })) })
        .refine(async () => {
          markValidationStarted()
          await validationResumed
          return true
        }),
    })

    const pending = client.callTool({
      name: 'get-video-info',
      arguments: { videos },
    })
    const rejected = expect(pending).rejects.toBeDefined()

    try {
      await validationStarted
      await server.close()
      await waitForTools()
      resumeValidation()
      // Let validation and handler promises advance before asserting the handler was never called.
      await new Promise<void>((resolve) => setImmediate(resolve))
      await rejected
      expect(handleGetVideoInfoMock).not.toHaveBeenCalled()
    } finally {
      resumeValidation()
    }
  })

  // Require nullable keys and communicate integer and nonnegative constraints to the SDK.
  it.each(
    caseRows(cases.invalidOutput, {
      missingFields: { value: withResult({ videoId: YTF.VIDEO_ID.DEFAULT }) },
      nullThumbnails: { value: withResult({ ...output, thumbnails: null }) },
      negativeDuration: { value: withResult({ ...output, durationSeconds: -1 }) },
      fractionalDuration: { value: withResult({ ...output, durationSeconds: 1.5 }) },
      numericStatistic: {
        value: withResult({ ...output, statistics: { ...output.statistics, viewCount: 123 } }),
      },
      missingStatistic: {
        value: withResult({ ...output, statistics: { viewCount: null, likeCount: null } }),
      },
      unknownLiveStatus: { value: withResult({ ...output, liveStatus: 'completed' }) },
      negativeThumbnailWidth: {
        value: withResult({
          ...output,
          thumbnails: [{ url: 'https://example.com/image.jpg', width: -1, height: 0 }],
        }),
      },
      fractionalThumbnailHeight: {
        value: withResult({
          ...output,
          thumbnails: [{ url: 'https://example.com/image.jpg', width: 0, height: 1.5 }],
        }),
      },
      resultAndError: {
        value: [
          {
            input: YTF.VIDEO_ID.DEFAULT,
            result: output,
            error: { code: 2001, message: 'Invalid video' },
          },
        ],
      },
      missingError: { value: [{ input: YTF.VIDEO_ID.DEFAULT, result: output }] },
      nonIntegerErrorCode: {
        value: [
          {
            input: YTF.VIDEO_ID.DEFAULT,
            result: null,
            error: { code: 2001.5, message: 'Invalid video' },
          },
        ],
      },
    }),
  )('$name', async ({ data: { value } }) => {
    handleGetVideoInfoMock.mockResolvedValue(success(value as VideoResultItem[]))

    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { videos },
    })

    expectMcpErrorContaining(result, 'Output validation error:')
  })

  // Allow zero seconds, zero pixels and null for unavailable data while rejecting negative values.
  it(caseTitle(cases.zeroAndNullableOutput), async () => {
    const value = withResult({
      ...output,
      durationSeconds: 0,
      thumbnails: [{ url: 'https://example.com/image.jpg', width: 0, height: null }],
    })
    handleGetVideoInfoMock.mockResolvedValue(success(value as VideoResultItem[]))

    const result = await client.callTool({
      name: 'get-video-info',
      arguments: { videos },
    })

    expect(result.isError).toBe(false)
    expect(result.structuredContent).toEqual({ result: value })
  })
})

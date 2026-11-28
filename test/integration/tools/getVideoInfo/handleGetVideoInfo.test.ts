import type { RequestListener } from 'node:http'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MessageParams } from '#lib/message'
import type { ErrorName } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import type { GetVideoInfoInput } from '#src/tools/getVideoInfo/schema/inputSchema'
import type { VideoResultItem } from '#src/tools/getVideoInfo/schema/structuredContentSchema'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetVideoInfoSuite } from '#test/cases/integration/tools/getVideoInfo/handleGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'
import { createApiThumbnails, createVideoUrl } from '#test/helpers/youtube'

const cases = handleGetVideoInfoSuite.cases

// Replace the log destination while exercising log contexts and YouTube operations together.
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const videos = [{ video }]
const fixtures: YoutubeHttpServer[] = []
const RETRIEVED_AT = '2026-10-30T00:00:00.000Z'

beforeEach(() => {
  for (const method of Object.values(logger)) {
    vi.mocked(method).mockReset()
  }
  // Freeze the clock to compare retrievedAt values.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(RETRIEVED_AT)
})

afterEach(async () => {
  try {
    await Promise.all(fixtures.map((server) => server.close()))
  } finally {
    fixtures.length = 0
    vi.useRealTimers()
    vi.restoreAllMocks()
  }
})

/**
 * Point the SDK at a local fixture and exercise it together with the application code.
 *
 * @param handler - HTTP listener that builds the SDK response for this scenario.
 * @returns The listening fixture and YouTube SDK client configured to use it.
 * @throws Rejects if the loopback server cannot start.
 */
const startFixture = async (
  handler: RequestListener,
): Promise<{ server: YoutubeHttpServer; youtubeClient: youtube_v3.Youtube }> => {
  const server = await createYoutubeHttpServer(handler)
  fixtures.push(server)
  const youtubeClient = youtube({
    version: 'v3',
    auth: YTF.API_KEY.DUMMY,
    rootUrl: server.rootUrl,
  })
  return { server, youtubeClient }
}

/**
 * Serve the HTTP status and JSON body from a local fixture.
 *
 * @param body - Value serialized as the fixture's JSON response.
 * @param status - HTTP response status, defaulting to 200.
 * @returns The local HTTP fixture and its SDK client.
 * @throws Rejects if the loopback server cannot start.
 */
const startJsonFixture = (body: unknown, status = 200) =>
  startFixture((_request, response) => {
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(JSON.stringify(body))
  })

/**
 * Call handleGetVideoInfo through runTool as registration does and capture the MCP response.
 *
 * @param input - Validated public video lookup input.
 * @param youtubeClient - Client configured with the fixture endpoint.
 * @returns The MCP result produced by the registered tool's execution path.
 */
const callTool = (
  input: GetVideoInfoInput,
  youtubeClient: youtube_v3.Youtube,
): Promise<CallToolResult> =>
  createToolRunner().runTool('get-video-info', new AbortController().signal, (requestSignal) =>
    handleGetVideoInfo(input, youtubeClient, requestSignal),
  )

/**
 * Use independent expectations for the public response and completion log.
 * Require the log category, code and diagnostic variables so an empty error object fails the check.
 *
 * @param result - MCP failure result under test.
 * @param messagePart - Required substring of the public diagnostic.
 * @param expectedError - Expected error name, code and optional diagnostic fields in the completion log.
 * @returns No value.
 * @throws If the tool response or completion log differs from the expected failure.
 */
const expectFailure = (
  result: CallToolResult,
  messagePart: string,
  expectedError: { name: ErrorName; code: number; params?: MessageParams },
): void => {
  expectMcpErrorContaining(result, messagePart)
  const completions = Object.values(logger)
    .flatMap((method) => vi.mocked(method).mock.calls)
    .filter(([event]) => event === 'tool.completed')
  expect(completions).toHaveLength(1)
  expect(completions[0]?.[1]).toMatchObject({
    outcome: 'failure',
    error: expectedError,
  })
}

/**
 * Read successful structuredContent as the public results array.
 *
 * @param result - Successful MCP response for a video lookup.
 * @returns Its structured content as the public video results array.
 */
const resultItems = (result: CallToolResult): VideoResultItem[] =>
  result.structuredContent as VideoResultItem[]

/**
 * An item-level failure still produces a successful array and completion log.
 *
 * @param result - MCP response that should contain one failed input.
 * @param input - Original video input expected in the results array.
 * @param code - Public item-level error code.
 * @returns No value.
 * @throws If the result or completion log differs from the expected successful batch with one failed item.
 */
const expectInputError = (result: CallToolResult, input: string, code: number): void => {
  expect(result.isError).toBe(false)
  expect(resultItems(result)).toEqual([
    { input, result: null, error: { code, message: expect.any(String) as unknown } },
  ])
  expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
    outcome: 'success',
    durationMs: expect.any(Number) as unknown,
  })
}

describe('handleGetVideoInfo integration', () => {
  // Exercise the path from a video URL and API response through conversion to an MCP result.
  it(caseTitle(cases.successfulResponse), async () => {
    // Construct data with the shape of the YouTube API's JSON response.
    const responseBody = {
      items: [
        {
          id: YTF.VIDEO_ID.DEFAULT,
          snippet: {
            title: 'Test video',
            channelId: 'test-channel-id',
            channelTitle: 'Test channel',
            description: 'Integration test description.',
            publishedAt: YTF.PUBLISHED_AT.DEFAULT,
            thumbnails: createApiThumbnails(),
            defaultLanguage: 'en',
            defaultAudioLanguage: 'en-US',
            liveBroadcastContent: 'none',
          },
          contentDetails: {
            duration: 'PT1H2M3S',
            caption: 'true',
          },
          statistics: { viewCount: '9007199254740993', likeCount: '678', commentCount: '90' },
          liveStreamingDetails: {
            scheduledStartTime: '2026-01-02T12:00:00+09:00',
            actualStartTime: '2026-01-02T12:01:02+09:00',
            actualEndTime: '2026-01-02T13:03:05+09:00',
          },
        },
      ],
    }

    const { server, youtubeClient } = await startJsonFixture(responseBody)

    // Define expected values independently of the production converter.
    const expectedVideoInfo = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description: 'Integration test description.',
      descriptionTruncated: false,
      publishedAt: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/default.jpg', width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      statistics: { viewCount: '9007199254740993', likeCount: '678', commentCount: '90' },
      hasManualCaptions: true,
      defaultLanguage: 'en',
      defaultAudioLanguage: 'en-US',
      liveStatus: 'none',
      liveStreamingDetails: {
        scheduledStartTime: '2026-01-02T03:00:00.000Z',
        actualStartTime: '2026-01-02T03:01:02.000Z',
        actualEndTime: '2026-01-02T04:03:05.000Z',
      },
      retrievedAt: RETRIEVED_AT,
    }
    const expectedOutput = [{ input: video, result: expectedVideoInfo, error: null }]

    // Run normalization, retrieval and parsing together.
    const result = await callTool({ videos }, youtubeClient)

    // Inspect the final MCP response.
    // Expect normalized dates, duration and URL, one API call with the normalized ID and no error logs.
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(result.structuredContent) }],
    })
    expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })

    // Inspect the SDK's outgoing request for the normalized ID and configured key.
    expect(server.requests).toHaveLength(1)
    const request = server.requests[0]
    if (!request) {
      throw new Error('Expected one request to the YouTube HTTP fixture.')
    }

    expect(request.method).toBe('GET')
    expect(request.url.origin).toBe(new URL(server.rootUrl).origin)
    expect(request.url.pathname).toBe('/youtube/v3/videos')
    expect(request.url.searchParams.getAll('id')).toEqual([YTF.VIDEO_ID.DEFAULT])
    expect(request.url.searchParams.getAll('key')).toEqual([YTF.API_KEY.DUMMY])
    expect(request.url.searchParams.getAll('part').sort()).toEqual([
      'contentDetails',
      'liveStreamingDetails',
      'snippet',
      'statistics',
    ])
  })

  // Verify alternative URL forms send the same ID through the SDK and produce the same MCP result.
  it.each(
    caseRows(cases.additionalUrlFormats, {
      shorts: `https://www.youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}?feature=share&v=abcdefghijk`,
      live: `https://youtube.com/live/${YTF.VIDEO_ID.DEFAULT}?si=share-token`,
      embed: `https://www.youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}?start=30#fragment`,
      legacy: `https://youtube.com/v/${YTF.VIDEO_ID.DEFAULT}`,
      mobile: `https://m.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&t=90`,
      music: `https://music.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&list=playlist-id`,
      privacyEmbed: `https://www.youtube-nocookie.com/embed/${YTF.VIDEO_ID.DEFAULT}?start=30`,
    }),
  )('$name', async ({ data: input }) => {
    const { server, youtubeClient } = await startJsonFixture({
      items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Same video' } }],
    })
    const watchUrl = `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`

    const watchResult = await callTool({ videos: [{ video: watchUrl }] }, youtubeClient)
    const result = await callTool({ videos: [{ video: input }] }, youtubeClient)

    expect(watchResult.isError).toBe(false)
    expect(result.isError).toBe(false)
    // Check that only the input string differs and that video information matches the ordinary URL.
    expect(resultItems(result)).toEqual([{ ...resultItems(watchResult)[0], input }])
    expect(resultItems(result)[0]?.result).toMatchObject({
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Same video',
      normalizedVideoUrl: watchUrl,
    })
    expect(server.requests).toHaveLength(2)
    for (const request of server.requests) {
      expect(request.method).toBe('GET')
      expect(request.url.origin).toBe(new URL(server.rootUrl).origin)
      expect(request.url.pathname).toBe('/youtube/v3/videos')
      expect(request.url.searchParams.getAll('id')).toEqual([YTF.VIDEO_ID.DEFAULT])
      // Keep display and sharing parameters out of the API request.
      for (const key of ['v', 'feature', 'si', 'start', 't', 'list']) {
        expect(request.url.searchParams.has(key)).toBe(false)
      }
    }
  })

  // Check that invalid alternative forms return item-level errors before any network request.
  it.each(
    caseRows(cases.rejectedUrlFormats, {
      unsupportedHost: [
        `https://youtube.com.example.com/shorts/${YTF.VIDEO_ID.DEFAULT}`,
        2003,
      ] as const,
      emptyPathId: ['https://youtube.com/shorts/', 2004] as const,
      invalidPathId: ['https://youtube.com/live/abc', 2005] as const,
      mixedWatchPath: [`https://youtube.com/embed/watch?v=${YTF.VIDEO_ID.DEFAULT}`, 2005] as const,
      musicEmbed: [`https://music.youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}`, 2004] as const,
      playlistEmbed: [
        'https://www.youtube-nocookie.com/embed/videoseries?list=playlist-id',
        2004,
      ] as const,
      channelLiveEmbed: ['https://youtube.com/embed/live_stream?channel=channel-id', 2004] as const,
    }),
  )('$name', async ({ data: [input, code] }) => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await callTool({ videos: [{ video: input }] }, youtubeClient)

    expectInputError(result, input, code)
    expect(server.requests).toHaveLength(0)
  })

  // Check that invalid video input yields an item-level failure before contacting the API.
  it(caseTitle(cases.invalidVideo), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await callTool({ videos: [{ video: 'not-a-valid-video' }] }, youtubeClient)

    // Expect a successful array containing an input error code and no HTTP request.
    expectInputError(result, 'not-a-valid-video', 2001)
    expect(server.requests).toHaveLength(0)
  })

  // Send unique IDs in one SDK request and return results in input order regardless of response order.
  it(caseTitle(cases.multipleVideos), async () => {
    const secondVideoId = 'abcdefghijk'
    const secondVideoUrl = `https://youtu.be/${secondVideoId}`
    const { server, youtubeClient } = await startJsonFixture({
      items: [
        { id: secondVideoId, snippet: { title: 'Second video' } },
        { id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'First video' } },
      ],
    })

    const result = await callTool(
      {
        videos: [
          { video },
          { video: 'not-a-valid-video' },
          { video: secondVideoUrl },
          { video: YTF.VIDEO_ID.DEFAULT },
          { video: YTF.VIDEO_ID.MISSING },
        ],
      },
      youtubeClient,
    )

    expect(result.isError).toBe(false)
    expect(
      resultItems(result).map((item) => ({
        input: item.input,
        title: item.result?.title ?? null,
        code: item.error?.code ?? null,
      })),
    ).toEqual([
      { input: video, title: 'First video', code: null },
      { input: 'not-a-valid-video', title: null, code: 2001 },
      { input: secondVideoUrl, title: 'Second video', code: null },
      { input: YTF.VIDEO_ID.DEFAULT, title: 'First video', code: null },
      { input: YTF.VIDEO_ID.MISSING, title: null, code: null },
    ])
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('id')).toEqual([
      YTF.VIDEO_ID.DEFAULT,
      secondVideoId,
      YTF.VIDEO_ID.MISSING,
    ])
  })

  // Apply description limits and tag settings per input even for repeated videos.
  it(caseTitle(cases.perInputOptions), async () => {
    const secondVideoId = 'abcdefghijk'
    const { server, youtubeClient } = await startJsonFixture({
      items: [
        {
          id: YTF.VIDEO_ID.DEFAULT,
          snippet: { description: 'あいうえお', tags: ['first', 'shared'] },
        },
        { id: secondVideoId, snippet: { description: 'かきくけこ' } },
      ],
    })

    const result = await callTool(
      {
        videos: [
          { video, localOptions: { descriptionMaxChars: 3 } },
          { video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: 0, tags: false } },
          { video: secondVideoId },
        ],
        globalOptions: { descriptionMaxChars: -1, tags: true },
      },
      youtubeClient,
    )

    expect(result.isError).toBe(false)
    const [limited, omitted, inherited] = resultItems(result).map((item) => item.result)
    expect(limited).toMatchObject({
      description: 'あいう',
      descriptionTruncated: true,
      tags: ['first', 'shared'],
    })
    expect(omitted).not.toHaveProperty('description')
    expect(omitted).not.toHaveProperty('descriptionTruncated')
    expect(omitted).not.toHaveProperty('tags')
    expect(inherited).toMatchObject({
      description: 'かきくけこ',
      descriptionTruncated: false,
      tags: [],
    })
    // Fetch unique IDs in one request across option combinations.
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('id')).toEqual([
      YTF.VIDEO_ID.DEFAULT,
      secondVideoId,
    ])
  })

  // Without options, limit descriptions to 500 characters and omit tags.
  it(caseTitle(cases.defaultOptions), async () => {
    const secondVideoId = 'abcdefghijk'
    const exactLimit = 'あ'.repeat(500)
    const { youtubeClient } = await startJsonFixture({
      items: [
        { id: YTF.VIDEO_ID.DEFAULT, snippet: { description: `${exactLimit}い`, tags: ['tag'] } },
        { id: secondVideoId, snippet: { description: exactLimit } },
      ],
    })

    const result = await callTool({ videos: [{ video }, { video: secondVideoId }] }, youtubeClient)

    expect(result.isError).toBe(false)
    const [overLimit, atLimit] = resultItems(result).map((item) => item.result)
    expect(overLimit).toMatchObject({ description: exactLimit, descriptionTruncated: true })
    expect(overLimit).not.toHaveProperty('tags')
    expect(atLimit).toMatchObject({ description: exactLimit, descriptionTruncated: false })
  })

  // Send hl through the SDK and use localized fields, falling back to original fields individually.
  it(caseTitle(cases.preferredLanguage), async () => {
    const secondVideoId = 'abcdefghijk'
    const { server, youtubeClient } = await startJsonFixture({
      items: [
        {
          id: YTF.VIDEO_ID.DEFAULT,
          snippet: {
            title: 'Original title',
            description: 'Original description.',
            localized: { title: '日本語のタイトル', description: '日本語の説明文．' },
          },
        },
        {
          id: secondVideoId,
          snippet: { title: 'Default title', description: 'Default description.' },
        },
      ],
    })

    const result = await callTool(
      { videos: [{ video }, { video: secondVideoId }], globalOptions: { language: 'ja' } },
      youtubeClient,
    )

    expect(result.isError).toBe(false)
    const [translated, untranslated] = resultItems(result).map((item) => item.result)
    expect(translated).toMatchObject({
      title: '日本語のタイトル',
      description: '日本語の説明文．',
    })
    expect(untranslated).toMatchObject({
      title: 'Default title',
      description: 'Default description.',
    })
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('hl')).toEqual(['ja'])
  })

  // When language is omitted, omit hl and return original fields even if localized values exist.
  it(caseTitle(cases.omittedLanguage), async () => {
    const { server, youtubeClient } = await startJsonFixture({
      items: [
        {
          id: YTF.VIDEO_ID.DEFAULT,
          snippet: { title: 'Original title', localized: { title: 'Localized title' } },
        },
      ],
    })

    const result = await callTool({ videos }, youtubeClient)

    expect(resultItems(result)[0]?.result?.title).toBe('Original title')
    expect(server.requests[0]?.url.searchParams.has('hl')).toBe(false)
  })

  // Map HTTP 400 to a language failure if its reason identifies the language problem.
  it(caseTitle(cases.rejectedLanguage), async () => {
    const { server, youtubeClient } = await startJsonFixture(
      { error: { errors: [{ reason: 'unsupportedLanguageCode' }] } },
      400,
    )

    const result = await callTool({ videos, globalOptions: { language: 'xx' } }, youtubeClient)

    expectFailure(result, '[3012]', {
      name: 'YOUTUBE_LANGUAGE_REJECTED',
      code: 3012,
      params: { httpStatus: 400 },
    })
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('hl')).toEqual(['xx'])
  })

  // Check that an HTTP 403 retrieval failure becomes an MCP error response.
  it(caseTitle(cases.httpFailure), async () => {
    const { server, youtubeClient } = await startJsonFixture({}, 403)

    const result = await callTool({ videos }, youtubeClient)

    // Treat a 403 without a recognized reason as a permission error and send only one HTTP request.
    expectFailure(result, '[3009]', {
      name: 'YOUTUBE_PERMISSION_ERROR',
      code: 3009,
      params: { httpStatus: 403 },
    })
    expect(logger.error).toHaveBeenCalledOnce()
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error).not.toHaveProperty('cause')
    expect(server.requests).toHaveLength(1)
  })

  // Handle an empty API video list by returning an unavailable item in a successful array.
  it(caseTitle(cases.noVideos), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await callTool({ videos }, youtubeClient)

    // Expect an item with null result and error fields and exactly one HTTP request.
    const expectedOutput = [{ input: video, result: null, error: null }]
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(server.requests).toHaveLength(1)
  })

  // For an ID-only response, preserve all output keys and populate missing values with null or empty arrays.
  it(caseTitle(cases.absentMetadata), async () => {
    const { youtubeClient } = await startJsonFixture({ items: [{ id: YTF.VIDEO_ID.DEFAULT }] })

    const result = await callTool({ videos }, youtubeClient)
    const expectedVideoInfo = {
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
      liveStreamingDetails: {
        scheduledStartTime: null,
        actualStartTime: null,
        actualEndTime: null,
      },
      retrievedAt: RETRIEVED_AT,
    }
    const expected = [{ input: video, result: expectedVideoInfo, error: null }]

    expect(result).toEqual({
      isError: false,
      structuredContent: expected,
      content: [{ type: 'text', text: JSON.stringify(result.structuredContent) }],
    })
  })

  // Invalid video information fails the tool even after successful transport and JSON decoding.
  it(caseTitle(cases.invalidResponse), async () => {
    const { youtubeClient } = await startJsonFixture({ items: [{ id: 123 }] })

    const result = await callTool({ videos }, youtubeClient)

    expectFailure(result, 'Invalid YouTube API response. [3006]', {
      name: 'YOUTUBE_RESPONSE_INVALID',
      code: 3006,
    })
    expect(logger.debug).toHaveBeenCalledWith('youtube.request.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      error: expect.objectContaining({ name: 'YOUTUBE_RESPONSE_INVALID' }) as unknown,
    })
  })

  // Reject a well-formed response item if its ID differs from the requested video.
  it(caseTitle(cases.mismatchedVideoId), async () => {
    const responseVideoId = 'abcdefghijk'
    const responseTitle = 'Different video title'
    const { server, youtubeClient } = await startJsonFixture({
      items: [{ id: responseVideoId, snippet: { title: responseTitle } }],
    })

    const result = await callTool({ videos }, youtubeClient)

    expectFailure(result, 'Invalid YouTube API response. [3006]', {
      name: 'YOUTUBE_RESPONSE_INVALID',
      code: 3006,
      params: {
        details: [{ path: '$.items.0.id', message: 'Video ID was not requested' }],
      },
    })
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('id')).toEqual([YTF.VIDEO_ID.DEFAULT])

    // Exclude request IDs, response video IDs and returned video information from the failure response and all log levels.
    const calls = Object.values(logger).flatMap((method) => vi.mocked(method).mock.calls)
    const visible = JSON.stringify({ result, calls })
    expect(visible).not.toContain(YTF.VIDEO_ID.DEFAULT)
    expect(visible).not.toContain(responseVideoId)
    expect(visible).not.toContain(responseTitle)
  })

  // Preserve valid videos in the response when one item has an unexpected value.
  it(caseTitle(cases.partialResponseFailure), async () => {
    const invalidVideoId = 'abcdefghijk'
    const { server, youtubeClient } = await startJsonFixture({
      items: [
        { id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Valid video' } },
        { id: invalidVideoId, contentDetails: { duration: 'unexpected-duration' } },
      ],
    })

    const result = await callTool({ videos: [{ video }, { video: invalidVideoId }] }, youtubeClient)

    expect(result.isError).toBe(false)
    expect(resultItems(result)[0]?.result?.title).toBe('Valid video')
    expect(resultItems(result)[1]).toEqual({
      input: invalidVideoId,
      result: null,
      error: { code: 3006, message: 'Invalid YouTube API response.' },
    })
    expect(server.requests).toHaveLength(1)
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('youtube.response.item_invalid', {
      error: expect.objectContaining({ name: 'YOUTUBE_RESPONSE_INVALID' }) as unknown,
    })
    expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
    expect(JSON.stringify(result)).not.toContain('unexpected-duration')
  })

  // Carry all validation issues across items and within an item into a single log record.
  it(caseTitle(cases.allValidationDetails), async () => {
    const { youtubeClient } = await startJsonFixture({
      items: [
        {
          id: YTF.VIDEO_ID.DEFAULT,
          snippet: {
            title: ['private-title-value'],
            thumbnails: { default: { url: 'thumbnail.jpg', width: -0.5 } },
          },
          contentDetails: { duration: 'private-duration-value' },
        },
      ],
    })

    const result = await callTool({ videos }, youtubeClient)

    // Return only the fixed error code and message in MCP and send diagnostics to the log.
    expect(result.isError).toBe(false)
    expect(resultItems(result)).toEqual([
      {
        input: video,
        result: null,
        error: { code: 3006, message: 'Invalid YouTube API response.' },
      },
    ])
    expect(logger.warn).toHaveBeenCalledOnce()
    const error = vi.mocked(logger.warn).mock.calls[0]?.[1]?.error
    expect(error).toMatchObject({ name: 'YOUTUBE_RESPONSE_INVALID', code: 3006 })

    // Require every issue path and description in the log independently of Zod's enumeration order.
    // Width -0.5 violates both integer and nonnegative constraints and produces two issues at the same path.
    expect(error?.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items.0.snippet.title', message: 'Expected a string or null' },
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected an integer' },
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected a non-negative value' },
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ]),
    )
    expect(error?.params.details).toHaveLength(4)
    expect(JSON.stringify(error?.params)).not.toContain('private-title-value')
    expect(JSON.stringify(error?.params)).not.toContain('private-duration-value')
  })

  // Reject a non-JSON body even for HTTP 200 and keep its text out of the response.
  it(caseTitle(cases.invalidJsonBody), async () => {
    const { server, youtubeClient } = await startFixture((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end('private-response-body')
    })

    const result = await callTool({ videos }, youtubeClient)

    expectFailure(result, '[3004]', { name: 'YOUTUBE_BODY_ERROR', code: 3004 })
    expect(JSON.stringify(result)).not.toContain('private-response-body')
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error?.cause).toBeInstanceOf(SyntaxError)
    expect(server.requests).toHaveLength(1)
    expect(logger.debug).toHaveBeenCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  // Retain SDK rejection causes for diagnostics and expose only the public failure category through MCP.
  it(caseTitle(cases.networkFailure), async () => {
    const { server, youtubeClient } = await startFixture((request) => {
      // Disconnect before sending headers to trigger an SDK request failure before body decoding.
      request.socket.destroy()
    })
    // Observe the promise and rejection cause returned by the SDK without replacing its implementation.
    const listSpy = vi.spyOn(youtubeClient.videos, 'list')

    const result = await callTool({ videos }, youtubeClient)

    expectFailure(result, '[3002]', { name: 'YOUTUBE_NETWORK_ERROR', code: 3002 })
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'Failed to complete the YouTube API request. [3002]' }],
    })
    expect(server.requests).toHaveLength(1)
    expect(listSpy).toHaveBeenCalledOnce()

    // The SDK's final overload takes a callback, so narrow the observed runtime value from unknown.
    const sdkPending: unknown = listSpy.mock.results[0]?.value
    if (!(sdkPending instanceof Promise)) {
      throw new Error('Expected the SDK call to return a Promise.')
    }
    const sdkCause: unknown = await sdkPending.catch((cause: unknown) => cause)
    if (!(sdkCause instanceof Error)) {
      throw new Error('Expected the SDK request to reject with an Error.')
    }
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error?.cause).toBe(sdkCause)
    expect(JSON.stringify(result)).not.toContain(sdkCause.message)
    expect(JSON.stringify(result)).not.toContain(YTF.API_KEY.DUMMY)
    expect(JSON.stringify(result)).not.toContain(server.rootUrl)
  })
})

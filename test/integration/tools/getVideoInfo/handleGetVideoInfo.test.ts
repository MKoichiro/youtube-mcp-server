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

// 記録先だけを置き換え，ログ文脈と YouTube の各処理は実物のまま接続する．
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
  // retrievedAt を比較できるよう，現在時刻だけを固定する．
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

/** 通信先だけをローカル fixture へ変更し，SDK とアプリの実処理を接続する． */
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

/** HTTP ステータスと JSON 本文を返す fixture を用意する． */
const startJsonFixture = (body: unknown, status = 200) =>
  startFixture((_request, response) => {
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(JSON.stringify(body))
  })

/** Tool の登録と同じく，runTool を通して handleGetVideoInfo を呼び，MCP 応答を受け取る． */
const callTool = (
  input: GetVideoInfoInput,
  youtubeClient: youtube_v3.Youtube,
): Promise<CallToolResult> =>
  createToolRunner().runTool('get-video-info', new AbortController().signal, (requestSignal) =>
    handleGetVideoInfo(input, youtubeClient, requestSignal),
  )

// 公開応答と完了ログは，それぞれ独立した期待値で検証する．
// ログの分類・番号・必要な診断変数も確認し，空の error オブジェクトでは成功させない．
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

/** 成功応答の structuredContent を，公開する結果の配列として読み取る． */
const resultItems = (result: CallToolResult): VideoResultItem[] =>
  result.structuredContent as VideoResultItem[]

// 入力単位の失敗は要求全体の失敗ではないため，正常な配列と成功の完了ログを確認する．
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
  // 正常：動画 URL と API 応答を使い，動画情報の取得から MCP 応答への変換までを確認する．
  it(caseTitle(cases.successfulResponse), async () => {
    // 準備：YouTube API から返る JSON と同じ形のデータを用意する．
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

    // 期待値は，本番の変換関数を使わずに定義する．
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

    // 実行：内部の正規化・取得・解析関数も実際に動く．
    const result = await callTool({ videos }, youtubeClient)

    // 確認：最終的な MCP の返却値を調べる．
    // 日時・再生秒数・URL を整えた動画情報を返し，正規化済み ID で API を 1 回呼び出し，エラーログは出さない．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(result.structuredContent) }],
    })
    expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })

    // SDK が実際に送信した要求で，正規化した ID と設定済みのキーを確認する．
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

  // 正常：追加 URL から実 SDK へ同じ ID が渡り，通常 URL と同じ MCP 応答になる．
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
    // 元の入力文字列だけが異なり，動画情報は通常の URL と一致する．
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
      // 入力 URL の表示・共有用パラメーターは API 要求へ転送しない．
      for (const key of ['v', 'feature', 'si', 'start', 't', 'list']) {
        expect(request.url.searchParams.has(key)).toBe(false)
      }
    }
  })

  // 準正常：追加形式でも，入力単位の分類を返して API 通信を開始しない．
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

  // 準正常：不正な動画入力を渡し，API 通信の前に入力単位の失敗として処理されることを確認する．
  it(caseTitle(cases.invalidVideo), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await callTool({ videos: [{ video: 'not-a-valid-video' }] }, youtubeClient)

    // 入力不正の番号を要素へ含めて正常な配列を返し，HTTP 要求は到達しない．
    expectInputError(result, 'not-a-valid-video', 2001)
    expect(server.requests).toHaveLength(0)
  })

  // 複数動画：実 SDK が一回の要求で一意な ID を送り，応答順によらず入力順の結果を返す．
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

  // オプション：同じ動画への入力でも，説明文の上限とタグの有無を入力ごとに適用する．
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
    // 設定の組合せによらず，一意な ID を一回の要求で取得する．
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.url.searchParams.getAll('id')).toEqual([
      YTF.VIDEO_ID.DEFAULT,
      secondVideoId,
    ])
  })

  // 既定値：オプションがなくても説明文を 500 文字に抑え，タグは返さない．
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

  // 言語：実 SDK が hl を送り，localized を使う．翻訳のない項目は原文で補う．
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

  // 言語の省略：hl を送らず，応答に localized があっても原文を返す．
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

  // 言語の拒否：HTTP 400 でも reason から言語の問題と分かれば，言語の失敗として返す．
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

  // 異常：API が HTTP 403 を返す場合に，取得失敗が MCP のエラー応答へ変換されることを確認する．
  it(caseTitle(cases.httpFailure), async () => {
    const { server, youtubeClient } = await startJsonFixture({}, 403)

    const result = await callTool({ videos }, youtubeClient)

    // 本文に既知 reason がない 403 を権限エラーとし，HTTP 要求は 1 回だけ送信する．
    expectFailure(result, '[3009]', {
      name: 'YOUTUBE_PERMISSION_ERROR',
      code: 3009,
      params: { httpStatus: 403 },
    })
    expect(logger.error).toHaveBeenCalledOnce()
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error).not.toHaveProperty('cause')
    expect(server.requests).toHaveLength(1)
  })

  // 準正常：API 応答の動画一覧が空でも，取得できない動画を正常な配列の要素として返す．
  it(caseTitle(cases.noVideos), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await callTool({ videos }, youtubeClient)

    // result と error が null の要素を返し，HTTP 要求は 1 回だけ送信される．
    const expectedOutput = [{ input: video, result: null, error: null }]
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(server.requests).toHaveLength(1)
  })

  // 欠損：API が必須 ID だけを返す場合も，省略せず null と空配列へ揃えた出力を返す．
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

  // 解析失敗：通信と JSON の読み取りが成功しても，動画情報の不正で Tool 全体は失敗する．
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

  // 対応不正：形式が正しくても，要求した動画と異なる ID を成功として返さない．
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

    // 失敗応答と全レベルのログは，要求・応答 ID や応答の動画情報を含まない．
    const calls = Object.values(logger).flatMap((method) => vi.mocked(method).mock.calls)
    const visible = JSON.stringify({ result, calls })
    expect(visible).not.toContain(YTF.VIDEO_ID.DEFAULT)
    expect(visible).not.toContain(responseVideoId)
    expect(visible).not.toContain(responseTitle)
  })

  // 部分失敗：1 件の想定外の値で，同じ応答の正常な動画を失わない．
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

  // 一括検証：別項目と同じ項目の複数の問題を，1 件のログへすべて引き継ぐ．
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

    // MCP の結果には固定の番号とメッセージだけを返し，詳細はログへ渡す．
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

    // Zod の列挙順には依存せず，各位置と説明が欠けずにログへ渡ることを確認する．
    // 幅の -0.5 は整数・非負の両条件に違反するため，同じパスの詳細が 2 件ある．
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

  // 本文失敗：HTTP 200 でも JSON でない本文を成功扱いせず，本文の文字列は応答へ転載しない．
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

  // 通信失敗：実 SDK の拒否原因は診断用に保持し，MCP 応答には公開用の分類だけを返す．
  it(caseTitle(cases.networkFailure), async () => {
    const { server, youtubeClient } = await startFixture((request) => {
      // ヘッダーを返す前に切断し，本文失敗ではなく SDK の要求失敗を起こす．
      request.socket.destroy()
    })
    // 実装を置き換えず，実 SDK が返す Promise とその拒否原因を観測する．
    const listSpy = vi.spyOn(youtubeClient.videos, 'list')

    const result = await callTool({ videos }, youtubeClient)

    expectFailure(result, '[3002]', { name: 'YOUTUBE_NETWORK_ERROR', code: 3002 })
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'Failed to complete the YouTube API request. [3002]' }],
    })
    expect(server.requests).toHaveLength(1)
    expect(listSpy).toHaveBeenCalledOnce()

    // SDK の最終 overload は callback 型なので，観測値を unknown として実体を確認する．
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

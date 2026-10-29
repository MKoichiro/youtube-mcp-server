import type { RequestListener } from 'node:http'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MessageParams } from '#lib/message'
import type { ErrorName } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { getVideoInfo } from '#src/tools/getVideoInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { getVideoInfoSuite } from '#test/cases/integration/tools/getVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'
import { createApiThumbnails, createVideoUrl } from '#test/helpers/youtube'

const cases = getVideoInfoSuite.cases

// 記録先だけを置き換え，ログ文脈と YouTube の各処理は実物のまま接続する．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const fixtures: YoutubeHttpServer[] = []

beforeEach(() => {
  for (const method of Object.values(logger)) {
    vi.mocked(method).mockReset()
  }
})

afterEach(async () => {
  try {
    await Promise.all(fixtures.map((server) => server.close()))
  } finally {
    fixtures.length = 0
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

describe('getVideoInfo integration', () => {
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
          },
          contentDetails: {
            duration: 'PT1H2M3S',
          },
        },
      ],
    }

    const { server, youtubeClient } = await startJsonFixture(responseBody)

    // 期待値は，本番の変換関数を使わずに定義する．
    const expectedOutput = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description: 'Integration test description.',
      publishedAt: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/default.jpg', width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }

    // 実行：内部の正規化・取得・解析関数も実際に動く．
    const result = await getVideoInfo(video, youtubeClient)

    // 確認：最終的な MCP の返却値を調べる．
    // 日時・再生秒数・URL を整えた動画情報を返し，正規化済み ID で API を 1 回呼び出し，エラーログは出さない．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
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
    expect(request.url.searchParams.getAll('part').sort()).toEqual(['contentDetails', 'snippet'])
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

    const watchResult = await getVideoInfo(watchUrl, youtubeClient)
    const result = await getVideoInfo(input, youtubeClient)

    expect(watchResult.isError).toBe(false)
    expect(result).toEqual(watchResult)
    expect(result.structuredContent).toMatchObject({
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

  // 異常：追加形式でも，入力エラーの分類を返して API 通信を開始しない．
  it.each(
    caseRows(cases.rejectedUrlFormats, {
      unsupportedHost: [
        `https://youtube.com.example.com/shorts/${YTF.VIDEO_ID.DEFAULT}`,
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      emptyPathId: ['https://youtube.com/shorts/', 'INPUT_UNSUPPORTED_URL', 2004] as const,
      invalidPathId: ['https://youtube.com/live/abc', 'INPUT_INVALID_VIDEO_ID', 2005] as const,
      mixedWatchPath: [
        `https://youtube.com/embed/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
        'INPUT_INVALID_VIDEO_ID',
        2005,
      ] as const,
      musicEmbed: [
        `https://music.youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}`,
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
      playlistEmbed: [
        'https://www.youtube-nocookie.com/embed/videoseries?list=playlist-id',
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
      channelLiveEmbed: [
        'https://youtube.com/embed/live_stream?channel=channel-id',
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
    }),
  )('$name', async ({ data: [input, name, code] }) => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await getVideoInfo(input, youtubeClient)

    expectFailure(result, `[${code}]`, { name, code })
    expect(server.requests).toHaveLength(0)
  })

  // 異常：不正な動画入力を渡し，API 通信の前に入力エラーとして処理されることを確認する．
  it(caseTitle(cases.invalidVideo), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await getVideoInfo('not-a-valid-video', youtubeClient)

    // 入力不正の番号を含む MCP エラーとログが 1 件ずつ生成され，HTTP 要求は到達しない．
    expectFailure(result, '[2001]', { name: 'INPUT_INVALID_VIDEO', code: 2001 })
    expect(server.requests).toHaveLength(0)
  })

  // 異常：API が HTTP 403 を返す場合に，取得失敗が MCP のエラー応答へ変換されることを確認する．
  it(caseTitle(cases.httpFailure), async () => {
    const { server, youtubeClient } = await startJsonFixture({}, 403)

    const result = await getVideoInfo(video, youtubeClient)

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

  // 異常：API 応答の動画一覧が空の場合に，動画を取得できないことが MCP エラーとして返ることを確認する．
  it(caseTitle(cases.noVideos), async () => {
    const { server, youtubeClient } = await startJsonFixture({ items: [] })

    const result = await getVideoInfo(video, youtubeClient)

    // 動画なしの番号を含む MCP エラーとログが 1 件ずつ生成され，HTTP 要求は 1 回だけ送信される．
    expectFailure(result, '[3005]', { name: 'VIDEO_UNAVAILABLE', code: 3005 })
    expect(server.requests).toHaveLength(1)
  })

  // 欠損：API が必須 ID だけを返す場合も，省略せず null と空配列へ揃えた出力を返す．
  it(caseTitle(cases.absentMetadata), async () => {
    const { youtubeClient } = await startJsonFixture({ items: [{ id: YTF.VIDEO_ID.DEFAULT }] })

    const result = await getVideoInfo(video, youtubeClient)
    const expected = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: null,
      channelId: null,
      channelTitle: null,
      description: null,
      publishedAt: null,
      durationSeconds: null,
      thumbnails: [],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }

    expect(result).toEqual({
      isError: false,
      structuredContent: expected,
      content: [{ type: 'text', text: JSON.stringify(expected) }],
    })
  })

  // 解析失敗：通信と JSON の読み取りが成功しても，動画情報の不正で Tool 全体は失敗する．
  it(caseTitle(cases.invalidResponse), async () => {
    const { youtubeClient } = await startJsonFixture({ items: [{ id: 123 }] })

    const result = await getVideoInfo(video, youtubeClient)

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

    const result = await getVideoInfo(video, youtubeClient)

    expectFailure(result, 'Invalid YouTube API response. [3006]', {
      name: 'YOUTUBE_RESPONSE_INVALID',
      code: 3006,
      params: {
        details: [{ path: '$.items.0.id', message: 'Video ID does not match the request' }],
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

  // 一括検証：別項目と同じ項目の複数の問題を，1 件の完了ログへすべて引き継ぐ．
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

    const result = await getVideoInfo(video, youtubeClient)

    expectFailure(result, 'Invalid YouTube API response. [3006]', {
      name: 'YOUTUBE_RESPONSE_INVALID',
      code: 3006,
    })
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'Invalid YouTube API response. [3006]' }],
    })
    expect(logger.error).toHaveBeenCalledOnce()
    const error = vi.mocked(logger.error).mock.calls[0]?.[1]?.error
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

    const result = await getVideoInfo(video, youtubeClient)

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

    const result = await getVideoInfo(video, youtubeClient)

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

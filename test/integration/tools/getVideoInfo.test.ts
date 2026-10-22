import { getVideoInfoSuite } from '../../cases/integration/tools/getVideoInfo.ts'
import { caseTitle } from '../../cases/helpers.ts'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { logger } from '../../../src/logging/index.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'
import type { ErrorName, MessageParams } from '../../../src/result/index.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { expectMcpErrorContaining } from '../../helpers/mcpAssertions.ts'
import { createVideoUrl, createApiThumbnails } from '../../helpers/youtube.ts'

const cases = getVideoInfoSuite.cases

// 記録先だけを置き換え，ログ文脈と YouTube の各処理は実物のまま接続する．
vi.mock('../../../src/logging/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../src/logging/index.ts')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  for (const method of Object.values(logger)) vi.mocked(method).mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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

    fetchMock.mockResolvedValue(Response.json(responseBody))

    // 期待値は，本番の変換関数を使わずに定義する．
    const expectedOutput = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description: 'Integration test description.',
      publishedDate: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/default.jpg', width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }

    // 実行：内部の正規化・取得・解析関数も実際に動く．
    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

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

    // 正規化した動画 ID が，API リクエストに使われていることも確認する．
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0]
    if (!call) {
      throw new Error('fetch was not called')
    }

    const [input, options] = call
    const request = new Request(input, options)
    const url = new URL(request.url)

    expect(request.method).toBe('GET')
    expect(url.origin).toBe('https://www.googleapis.com')
    expect(url.pathname).toBe('/youtube/v3/videos')
    expect(url.searchParams.get('id')).toBe(YTF.VIDEO_ID.DEFAULT)
    expect(url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect((url.searchParams.get('part') ?? '').split(',').sort()).toEqual([
      'contentDetails',
      'snippet',
    ])
  })

  // 異常：不正な動画入力を渡し，API 通信の前に入力エラーとして処理されることを確認する．
  it(caseTitle(cases.invalidVideo), async () => {
    const result = await getVideoInfo('not-a-valid-video', YTF.API_KEY.DUMMY)

    // 入力不正の番号を含む MCP エラーとログが 1 件ずつ生成され，fetch は呼び出されない．
    expectFailure(result, '[2001]', { name: 'INPUT_INVALID_VIDEO', code: 2001 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // 異常：API が HTTP 403 を返す場合に，取得失敗が MCP のエラー応答へ変換されることを確認する．
  it(caseTitle(cases.httpFailure), async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, statusText: 'Forbidden' }))

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 403 を含む MCP エラーとログが 1 件ずつ生成され，fetch の呼び出しは 1 回になる．
    expectFailure(result, '403', {
      name: 'YOUTUBE_HTTP_ERROR',
      code: 3003,
      params: { httpStatus: 403 },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // 異常：API 応答の動画一覧が空の場合に，動画を取得できないことが MCP エラーとして返ることを確認する．
  it(caseTitle(cases.noVideos), async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 動画なしの番号を含む MCP エラーとログが 1 件ずつ生成され，fetch の呼び出しは 1 回になる．
    expectFailure(result, '[3005]', { name: 'VIDEO_UNAVAILABLE', code: 3005 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // 欠損：API が必須 ID だけを返す場合も，省略せず null と空配列へ揃えた出力を返す．
  it(caseTitle(cases.absentMetadata), async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [{ id: YTF.VIDEO_ID.DEFAULT }] }))

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)
    const expected = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: null,
      channelId: null,
      channelTitle: null,
      description: null,
      publishedDate: null,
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
    fetchMock.mockResolvedValue(Response.json({ items: [{ id: 123 }] }))

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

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

  // 一括検証：別項目と同じ項目の複数の問題を，1 件の完了ログへすべて引き継ぐ．
  it(caseTitle(cases.allValidationDetails), async () => {
    fetchMock.mockResolvedValue(
      Response.json({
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
      }),
    )

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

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
    fetchMock.mockResolvedValue(new Response('private-response-body', { status: 200 }))

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expectFailure(result, '[3004]', { name: 'YOUTUBE_BODY_ERROR', code: 3004 })
    expect(JSON.stringify(result)).not.toContain('private-response-body')
    expect(logger.debug).toHaveBeenCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  // 通信失敗：fetch の原因例外はログへ渡し，MCP 応答には公開用の分類だけを含める．
  it(caseTitle(cases.networkFailure), async () => {
    const cause = new TypeError(`Private failure: ${YTF.API_KEY.DUMMY}`)
    fetchMock.mockRejectedValue(cause)

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expectFailure(result, '[3002]', { name: 'YOUTUBE_NETWORK_ERROR', code: 3002 })
    expect(JSON.stringify(result)).not.toContain(YTF.API_KEY.DUMMY)
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
  })
})

import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'

const videoId = 'dQw4w9WgXcQ'
const video = 'https://youtu.be/dQw4w9WgXcQ?t=90'
const dummyApiKey = 'AIzaSy7kN2pQ9vT4mR6xDummy3TesT4aPI9key0'
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const expectFailure = (result: CallToolResult, messagePart: string): void => {
  expect(result.isError).toBe(true)
  expect(result.structuredContent).toBeUndefined()
  expect(result.content).toHaveLength(1)

  const content = result.content[0]
  if (!content || content.type !== 'text') {
    throw new Error('Expected a text content block')
  }

  expect(content.text).toContain(messagePart)
  expect(console.error).toHaveBeenCalledTimes(1)
  expect(console.error).toHaveBeenCalledWith(content.text)
}

describe('getVideoInfo integration', () => {
  // 正常：動画 URL と API 応答を使い，動画情報の取得から MCP 応答への変換までを確認する．
  it('converts a YouTube API response into an MCP result for a video URL', async () => {
    // 準備：YouTube API から返る JSON と同じ形のデータを用意する．
    const responseBody = {
      items: [
        {
          id: videoId,
          snippet: {
            title: 'Test video',
            channelId: 'test-channel-id',
            channelTitle: 'Test channel',
            description: 'Integration test description.',
            publishedAt: '2026-01-02T03:04:05Z',
            thumbnails: {
              default: {
                url: 'https://example.com/default.jpg',
                width: 120,
                height: 90,
              },
              high: {
                url: 'https://example.com/high.jpg',
                width: 480,
                height: 360,
              },
            },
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
      videoId,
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
      normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    }

    // 実行：内部の正規化・取得・解析関数も実際に動く．
    const result = await getVideoInfo(video, dummyApiKey)

    // 確認：最終的な MCP の返却値を調べる．
    // 日時・再生秒数・URL を整えた動画情報を返し，正規化済み ID で API を 1 回呼び出し，エラーログは出さない．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(console.error).not.toHaveBeenCalled()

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
    expect(url.searchParams.get('id')).toBe(videoId)
    expect(url.searchParams.get('key')).toBe(dummyApiKey)
    expect((url.searchParams.get('part') ?? '').split(',').sort()).toEqual([
      'contentDetails',
      'snippet',
    ])
  })

  // 異常：不正な動画入力を渡し，API 通信の前に入力エラーとして処理されることを確認する．
  it('returns an input error without fetching for an invalid video', async () => {
    const result = await getVideoInfo('not-a-valid-video', dummyApiKey)

    // Input error: を含む MCP エラーとログが 1 件ずつ生成され，fetch は呼び出されない．
    expectFailure(result, 'Input error:')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // 異常：API が HTTP 403 を返す場合に，取得失敗が MCP のエラー応答へ変換されることを確認する．
  it('returns an MCP error for an unsuccessful HTTP response', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, statusText: 'Forbidden' }))

    const result = await getVideoInfo(video, dummyApiKey)

    // 403 を含む MCP エラーとログが 1 件ずつ生成され，fetch の呼び出しは 1 回になる．
    expectFailure(result, '403')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // 異常：API 応答の動画一覧が空の場合に，動画を取得できないことが MCP エラーとして返ることを確認する．
  it('returns an MCP error when the API response contains no videos', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))

    const result = await getVideoInfo(video, dummyApiKey)

    // Video unavailable: を含む MCP エラーとログが 1 件ずつ生成され，fetch の呼び出しは 1 回になる．
    expectFailure(result, 'Video unavailable:')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

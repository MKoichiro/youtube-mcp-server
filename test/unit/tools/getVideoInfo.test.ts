import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'
import type { VideoInfo } from '../../../src/types/video.ts'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { YTH } from '../../helpers/youtube.ts'

vi.mock('../../../src/youtube/normalizeVideoId.ts')
vi.mock('../../../src/youtube/fetchVideoInfo.ts')
vi.mock('../../../src/youtube/parseVideoInfo.ts')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoInfoMock = vi.mocked(fetchVideoInfo)
const parseVideoInfoMock = vi.mocked(parseVideoInfo)

const video = YTH.VIDEO_URL({ format: 'shortened', startAtSeconds: 90 })
const description = 'A'.repeat(600)
const responseData = { items: [{ id: YTF.VIDEO_ID.DEFAULT }] }

let videoInfo: VideoInfo

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})

  videoInfo = {
    videoId: YTF.VIDEO_ID.DEFAULT,
    title: 'Test video',
    channelId: 'test-channel-id',
    channelTitle: 'Test channel',
    description,
    publishedDate: new Date(YTF.PUBLISHED_AT.DEFAULT),
    durationSeconds: 3723,
    thumbnails: [
      { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
    ],
    normalizedVideoUrl: YTH.VIDEO_URL(),
  }

  normalizeVideoIdMock.mockReturnValue({ ok: true, videoId: YTF.VIDEO_ID.DEFAULT })
  fetchVideoInfoMock.mockResolvedValue({ ok: true, data: responseData })
  parseVideoInfoMock.mockReturnValue({ ok: true, videoInfo })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const expectFailure = (result: CallToolResult, message: string): void => {
  expect(result).toEqual({
    isError: true,
    content: [{ type: 'text', text: message }],
  })
  expect(console.error).toHaveBeenCalledTimes(1)
  expect(console.error).toHaveBeenCalledWith(message)
}

describe('getVideoInfo', () => {
  // 正常：取得した動画情報を，日時を変換した MCP の成功結果として返すことを確認する．
  it('returns matching structured and text output with an ISO date', async () => {
    const expectedOutput = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description,
      publishedDate: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 日時を ISO 文字列にした同一内容を両形式で返し，各処理は 1 回，エラーログは 0 回となる．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })

    expect(normalizeVideoIdMock).toHaveBeenCalledTimes(1)
    expect(normalizeVideoIdMock).toHaveBeenCalledWith(video)
    expect(fetchVideoInfoMock).toHaveBeenCalledTimes(1)
    expect(fetchVideoInfoMock).toHaveBeenCalledWith(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)
    expect(parseVideoInfoMock).toHaveBeenCalledTimes(1)
    expect(parseVideoInfoMock).toHaveBeenCalledWith(responseData)
    expect(console.error).not.toHaveBeenCalled()

    // 出力のための変換で，元の動画情報を書き換えていないことを確認する．
    expect(videoInfo.publishedDate).toEqual(new Date('2026-01-02T03:04:05.000Z'))
  })

  // 準正常：公開日時が欠損している場合に，null を維持して出力できることを確認する．
  it('preserves a null publication date', async () => {
    parseVideoInfoMock.mockReturnValue({
      ok: true,
      videoInfo: { ...videoInfo, publishedDate: null },
    })
    const expectedOutput = { ...videoInfo, publishedDate: null }

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 両形式の公開日時は null のまま成功結果となり，エラーログは出ない．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(console.error).not.toHaveBeenCalled()
  })

  // 異常：入力の正規化が失敗した場合に，後続の取得・解析を実行しないことを確認する．
  it('returns an error without fetching or parsing when normalization fails', async () => {
    const message = 'Input error: Invalid video URL or ID.'
    normalizeVideoIdMock.mockReturnValue({ ok: false, message })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 入力エラーを返して同じ文言を 1 回ログに出し，取得・解析は呼ばれない．
    expectFailure(result, message)
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：動画情報の取得が失敗した場合に，後続の解析を実行しないことを確認する．
  it('returns an error without parsing when fetching fails', async () => {
    const message = 'Failed to fetch: The request could not be completed.'
    fetchVideoInfoMock.mockResolvedValue({ ok: false, message })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 取得エラーを返して同じ文言を 1 回ログに出し，解析は呼ばれない．
    expectFailure(result, message)
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：取得済みデータの解析が失敗した場合に，そのエラーを MCP の返却値へ反映することを確認する．
  it('returns an error when parsing fails', async () => {
    const message = 'Invalid format: Expected an items array.'
    parseVideoInfoMock.mockReturnValue({ ok: false, message })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 解析エラーをテキスト 1 個の失敗結果として返し，同じ文言を 1 回ログに出す．
    expectFailure(result, message)
  })

  // 異常：入力の正規化中に予期しない例外が発生しても，内部情報を外へ出さないことを確認する．
  it('hides unexpected errors thrown during normalization', async () => {
    normalizeVideoIdMock.mockImplementation(() => {
      throw new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // API キーを含まない共通エラーを返して 1 回ログに出し，取得・解析は呼ばれない．
    expectFailure(
      result,
      'Unexpected error: Failed to retrieve video information. (function: getVideoInfo code: XXX)',
    )
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：取得処理が予期しない例外で拒否されても，内部情報を外へ出さないことを確認する．
  it('hides unexpected rejections during fetching', async () => {
    fetchVideoInfoMock.mockRejectedValue(
      new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`),
    )

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // API キーを含まない共通エラーを返して 1 回ログに出し，解析は呼ばれない．
    expectFailure(
      result,
      'Unexpected error: Failed to retrieve video information. (function: getVideoInfo code: XXX)',
    )
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })
})

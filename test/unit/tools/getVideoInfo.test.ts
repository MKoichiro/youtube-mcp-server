import type { CallToolResult } from '@modelcontextprotocol/server'
import { AppError } from '../../../src/lib/result/appError.ts'
import { logger } from '../../../src/lib/logger/index.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getVideoInfo } from '../../../src/tools/getVideoInfo.ts'
import type { VideoInfo } from '../../../src/types/video.ts'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { YTH } from '../../helpers/youtube.ts'

// ログの記録先だけを mock にし，withLogContext による非同期スコープは実物を使う．
vi.mock('../../../src/lib/logger/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../src/lib/logger/index.ts')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// 下位の正規化・取得・解析を置き換え，各段階の結果を Tool がどう返すかを分離して確認する．
vi.mock('../../../src/youtube/normalizeVideoId.ts')
vi.mock('../../../src/youtube/fetchVideoInfo.ts')
vi.mock('../../../src/youtube/parseVideoInfo.ts')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoInfoMock = vi.mocked(fetchVideoInfo)
const parseVideoInfoMock = vi.mocked(parseVideoInfo)

const video = YTH.VIDEO_URL({ format: 'shortened', startAtSeconds: 90 })
const description = 'A'.repeat(600)
const responseData = { items: [{ id: YTF.VIDEO_ID.DEFAULT }] }
const unexpectedErrorText = 'An unexpected error occurred while processing the request. [9001]'

let videoInfo: VideoInfo

beforeEach(() => {
  vi.resetAllMocks()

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

  normalizeVideoIdMock.mockReturnValue({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  fetchVideoInfoMock.mockResolvedValue({ ok: true, data: responseData })
  parseVideoInfoMock.mockReturnValue({ ok: true, data: videoInfo })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const expectFailure = (result: CallToolResult, error: AppError, expectedText: string): void => {
  expect(result).toEqual({
    isError: true,
    content: [{ type: 'text', text: expectedText }],
  })
  const completions = Object.values(logger)
    .flatMap((method) => vi.mocked(method).mock.calls)
    .filter(([event]) => event === 'tool.completed')
  expect(completions).toHaveLength(1)
  expect(logger[error.level]).toHaveBeenCalledOnce()
  expect(completions[0]?.[1]).toMatchObject({
    outcome: 'failure',
    error: { name: error.name, code: error.code },
    durationMs: expect.any(Number) as unknown,
  })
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

    // 日時を ISO 文字列にした同一内容を両形式で返し，各処理は 1 回，成功の完了ログが記録される．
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
    expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })

    // 出力のための変換で，元の動画情報を書き換えていないことを確認する．
    expect(videoInfo.publishedDate).toEqual(new Date('2026-01-02T03:04:05.000Z'))
  })

  // 準正常：公開日時が欠損している場合に，null を維持して出力できることを確認する．
  it('preserves a null publication date', async () => {
    parseVideoInfoMock.mockReturnValue({
      ok: true,
      data: { ...videoInfo, publishedDate: null },
    })
    const expectedOutput = { ...videoInfo, publishedDate: null }

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 両形式の公開日時は null のまま成功結果となり，エラーログは出ない．
    expect(result).toEqual({
      isError: false,
      structuredContent: expectedOutput,
      content: [{ type: 'text', text: JSON.stringify(expectedOutput) }],
    })
    expect(logger.info).toHaveBeenLastCalledWith('tool.completed', {
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
    })
  })

  // 異常：入力の正規化が失敗した場合に，後続の取得・解析を実行しないことを確認する．
  it('returns an error without fetching or parsing when normalization fails', async () => {
    const error = new AppError('INPUT_INVALID_VIDEO')
    normalizeVideoIdMock.mockReturnValue({ ok: false, error })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 入力エラーを返して元のエラーを完了ログへ渡し，取得・解析は呼ばれない．
    expectFailure(result, error, 'Expected a YouTube video URL or an 11-character video ID. [2001]')
    expect(vi.mocked(logger[error.level]).mock.calls[0]?.[1]?.error).toBe(error)
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：動画情報の取得が失敗した場合に，後続の解析を実行しないことを確認する．
  it('returns an error without parsing when fetching fails', async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    fetchVideoInfoMock.mockResolvedValue({ ok: false, error })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 取得エラーを返して元のエラーを完了ログへ渡し，解析は呼ばれない．
    expectFailure(result, error, 'Failed to complete the YouTube API request. [3002]')
    expect(vi.mocked(logger[error.level]).mock.calls[0]?.[1]?.error).toBe(error)
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：取得済みデータの解析が失敗した場合に，そのエラーを MCP の返却値へ反映することを確認する．
  it('returns an error when parsing fails', async () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: { path: 'items', expected: 'an array' },
    })
    parseVideoInfoMock.mockReturnValue({ ok: false, error })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // 解析エラーをテキスト 1 個の失敗結果として返し，元のエラーを完了ログへ渡す．
    expectFailure(
      result,
      error,
      "Invalid YouTube API response at 'items': expected an array. [3006]",
    )
    expect(vi.mocked(logger[error.level]).mock.calls[0]?.[1]?.error).toBe(error)
  })

  // 異常：入力の正規化中に予期しない例外が発生しても，内部情報を外へ出さないことを確認する．
  it('hides unexpected errors thrown during normalization', async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    normalizeVideoIdMock.mockImplementation(() => {
      throw cause
    })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // API キーを含まない共通エラーを返して 1 回ログに出し，取得・解析は呼ばれない．
    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(fetchVideoInfoMock).not.toHaveBeenCalled()
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：取得処理が予期しない例外で拒否されても，内部情報を外へ出さないことを確認する．
  it('hides unexpected rejections during fetching', async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    fetchVideoInfoMock.mockRejectedValue(cause)

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    // API キーを含まない共通エラーを返して 1 回ログに出し，解析は呼ばれない．
    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(parseVideoInfoMock).not.toHaveBeenCalled()
  })

  // 異常：解析処理の想定外の例外も公開応答へ漏らさず，元原因を診断用に保持する．
  it('hides unexpected errors thrown during parsing', async () => {
    const cause = new Error('Private parser details')
    parseVideoInfoMock.mockImplementation(() => {
      throw cause
    })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 異常：Date の出力変換にも失敗境界を適用し，成功ログを先に出してしまわない．
  it('reports a failure if publication date serialization throws', async () => {
    videoInfo.publishedDate = new Date(Number.NaN)

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBeInstanceOf(RangeError)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 異常：JSON テキスト生成までが成功の条件であり，直列化不能なら失敗を一度だけ返す．
  it('reports a failure if output JSON serialization throws', async () => {
    const cause = new Error('Private serialization details')
    Object.defineProperty(videoInfo.thumbnails, 'toJSON', {
      value: () => {
        throw cause
      },
    })

    const result = await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 計測：Tool 全体の開始・完了を一回ずつ記録し，入力や API キーをログ引数へ追加しない．
  it('logs one start and one completion with the elapsed duration', async () => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(125)

    await getVideoInfo(video, YTF.API_KEY.DUMMY)

    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: 25,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })
})

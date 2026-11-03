import type { youtube_v3 } from '@googleapis/youtube'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import { normalizeVideoId } from '#src/videoId'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideoResponseBody } from '#src/youtubeDataApi/fetchVideoResponseBody'
import { parseVideosResponse } from '#src/youtubeDataApi/videos/parseVideosResponse'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videos/types'
import { caseTitle } from '#test/cases/helpers'
import { handleGetVideoInfoSuite } from '#test/cases/unit/tools/getVideoInfo/handleGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { createVideoUrl } from '#test/helpers/youtube'

const cases = handleGetVideoInfoSuite.cases

// ログの記録先だけを mock にし，withLogContext による非同期スコープは実物を使う．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// 下位の正規化・取得・解析を置き換え，各段階の結果を Tool がどう返すかを分離して確認する．
vi.mock('#src/videoId')
vi.mock('#src/youtubeDataApi/fetchVideoResponseBody')
vi.mock('#src/youtubeDataApi/videos/parseVideosResponse')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoResponseBodyMock = vi.mocked(fetchVideoResponseBody)
const parseVideosResponseMock = vi.mocked(parseVideosResponse)

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const videos = [{ video }]
const videoIds = [YTF.VIDEO_ID.DEFAULT]
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: false }
const secondVideoId = 'abcdefghijk'
const description = 'A'.repeat(600)
const responseData = { items: [{ id: YTF.VIDEO_ID.DEFAULT }] }
const unexpectedErrorText = 'An unexpected error occurred while processing the request. [9001]'
const RETRIEVED_AT = '2026-10-30T00:00:00.000Z'

let youtubeClient: youtube_v3.Youtube
let videoInfo: VideoMetadata

/** 内部の動画情報へ既定の設定（説明文 500 文字・タグなし）を適用した，公開結果の期待値を作る． */
const toDefaultPublicInfo = ({
  videoId,
  title,
  channelId,
  channelTitle,
  publishedAt,
  durationSeconds,
  thumbnails,
  normalizedVideoUrl,
}: VideoMetadata) => ({
  videoId,
  title,
  channelId,
  channelTitle,
  publishedAt,
  durationSeconds,
  thumbnails,
  normalizedVideoUrl,
  description: description.slice(0, 500),
  descriptionTruncated: true,
  retrievedAt: RETRIEVED_AT,
})

beforeEach(() => {
  vi.resetAllMocks()
  // retrievedAt を比較できるよう，現在時刻だけを固定する．
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(RETRIEVED_AT)
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // 下位処理の mock を迂回しても，実際の YouTube API へ通信しない．
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })

  videoInfo = {
    videoId: YTF.VIDEO_ID.DEFAULT,
    title: 'Test video',
    channelId: 'test-channel-id',
    channelTitle: 'Test channel',
    description,
    publishedAt: '2026-01-02T03:04:05.000Z',
    durationSeconds: 3723,
    thumbnails: [
      { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
    ],
    normalizedVideoUrl: createVideoUrl(),
    tags: [],
  }

  normalizeVideoIdMock.mockReturnValue({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  fetchVideoResponseBodyMock.mockResolvedValue({ ok: true, data: responseData })
  parseVideosResponseMock.mockReturnValue({
    ok: true,
    data: new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]]),
  })
})

afterEach(() => {
  vi.useRealTimers()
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

/** 結果の配列を両形式で返し，成功の完了ログを一度だけ記録したことを確認する． */
const expectSuccess = (result: CallToolResult, expectedOutput: unknown): void => {
  expect(result).toEqual({
    isError: false,
    structuredContent: expectedOutput,
    content: [{ type: 'text', text: JSON.stringify(result.structuredContent) }],
  })
  expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
    outcome: 'success',
    durationMs: expect.any(Number) as unknown,
  })
}

describe('handleGetVideoInfo', () => {
  // 正常：解析済みの動画情報を MCP の成功結果として返すことを確認する．
  it(caseTitle(cases.successfulOutput), async () => {
    const expectedVideoInfo = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description: 'A'.repeat(500),
      descriptionTruncated: true,
      publishedAt: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      retrievedAt: RETRIEVED_AT,
    }
    const originalVideoInfo = structuredClone(videoInfo)

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 解析済みの同一内容を両形式で返し，各処理と成功の完了ログを 1 回ずつ確認する．
    expectSuccess(result, [{ input: video, result: expectedVideoInfo, error: null }])

    expect(normalizeVideoIdMock).toHaveBeenCalledTimes(1)
    expect(normalizeVideoIdMock).toHaveBeenCalledWith(video)
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledTimes(1)
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledWith(videosRequest, youtubeClient, undefined)
    expect(fetchVideoResponseBodyMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expect(parseVideosResponseMock).toHaveBeenCalledTimes(1)
    expect(parseVideosResponseMock).toHaveBeenCalledWith(responseData, videosRequest)

    // 応答の生成で，解析済みの動画情報を書き換えていないことを確認する．
    expect(videoInfo).toEqual(originalVideoInfo)
  })

  // 準正常：公開日時が欠損している場合に，null を維持して出力できることを確認する．
  it(caseTitle(cases.nullPublicationDate), async () => {
    parseVideosResponseMock.mockReturnValue({
      ok: true,
      data: new Map([[YTF.VIDEO_ID.DEFAULT, success({ ...videoInfo, publishedAt: null })]]),
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 両形式の公開日時は null のまま成功結果となり，エラーログは出ない．
    expectSuccess(result, [
      {
        input: video,
        result: { ...toDefaultPublicInfo(videoInfo), publishedAt: null },
        error: null,
      },
    ])
  })

  // 準正常：全件が形式不正なら，取得・解析を行わず入力ごとの失敗を正常な結果として返す．
  it(caseTitle(cases.normalizationFailure), async () => {
    const error = new AppError('INPUT_INVALID_VIDEO')
    normalizeVideoIdMock.mockReturnValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 公開用の番号とメッセージだけを要素へ写し，完了ログへ入力単位の失敗を渡さない．
    expectSuccess(result, [
      {
        input: video,
        result: null,
        error: {
          code: 2001,
          message: 'Expected a YouTube video URL or an 11-character video ID.',
        },
      },
    ])
    expect(fetchVideoResponseBodyMock).not.toHaveBeenCalled()
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
  })

  // 準正常：形式不正の入力があっても，正常な入力だけを取得して入力順の結果を返す．
  it(caseTitle(cases.partialInputFailure), async () => {
    const invalidInput = 'https://example.com/watch'
    const error = new AppError('INPUT_UNSUPPORTED_HOST')
    const secondVideoInfo = { ...videoInfo, videoId: secondVideoId, title: 'Second video' }
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
    // Map の順序を入力順と逆にし，API の応答順に依存しないことを確認する．
    parseVideosResponseMock.mockReturnValue({
      ok: true,
      data: new Map([
        [secondVideoId, success(secondVideoInfo)],
        [YTF.VIDEO_ID.DEFAULT, success(videoInfo)],
      ]),
    })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: invalidInput }, { video: secondVideoId }] },
      youtubeClient,
    )

    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      { input: invalidInput, result: null, error: { code: 2003, message: error.message } },
      { input: secondVideoId, result: toDefaultPublicInfo(secondVideoInfo), error: null },
    ])
    const expectedRequest = { ...videosRequest, videoIds: [YTF.VIDEO_ID.DEFAULT, secondVideoId] }
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      expectedRequest,
      youtubeClient,
      undefined,
    )
    expect(parseVideosResponseMock).toHaveBeenCalledExactlyOnceWith(responseData, expectedRequest)
  })

  // 正常：同じ動画への重複入力は一度だけ取得し，結果は入力ごとに返す．
  it(caseTitle(cases.duplicateInputs), async () => {
    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: YTF.VIDEO_ID.DEFAULT }] },
      youtubeClient,
    )

    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      { input: YTF.VIDEO_ID.DEFAULT, result: toDefaultPublicInfo(videoInfo), error: null },
    ])
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      undefined,
    )
  })

  // 正常：同じ動画でも，入力ごとの個別設定と共通設定を適用した結果を返す．
  it(caseTitle(cases.perInputOptions), async () => {
    parseVideosResponseMock.mockReturnValue({
      ok: true,
      data: new Map([[YTF.VIDEO_ID.DEFAULT, success({ ...videoInfo, tags: ['music'] })]]),
    })

    const result = await handleGetVideoInfo(
      {
        videos: [
          { video, localOptions: { descriptionMaxChars: 3 } },
          { video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: -1, tags: false } },
        ],
        globalOptions: { tags: true },
      },
      youtubeClient,
    )

    // 1 件目は個別の上限と共通のタグ指定，2 件目は全文とタグなしを適用する．
    expectSuccess(result, [
      {
        input: video,
        result: {
          ...toDefaultPublicInfo(videoInfo),
          description: 'AAA',
          tags: ['music'],
        },
        error: null,
      },
      {
        input: YTF.VIDEO_ID.DEFAULT,
        result: { ...toDefaultPublicInfo(videoInfo), description, descriptionTruncated: false },
        error: null,
      },
    ])
    // 設定が異なっても，同じ動画の取得は一度だけ行う．1 件目の指定により，タグも取得する．
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      { ...videosRequest, includeTags: true },
      youtubeClient,
      undefined,
    )
  })

  // 正常：取得条件は取得する入力だけから作り，共通の希望言語を引き継ぐ．
  it(caseTitle(cases.fetchConditions), async () => {
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error: new AppError('INPUT_INVALID_VIDEO') })

    await handleGetVideoInfo(
      {
        videos: [
          { video, localOptions: { descriptionMaxChars: 0 } },
          { video: 'not-a-valid-video', localOptions: { descriptionMaxChars: 10, tags: true } },
        ],
        globalOptions: { language: 'ja' },
      },
      youtubeClient,
    )

    // 取得しない入力の指定は，説明文・タグの取得条件へ反映しない．
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      { videoIds, language: 'ja', includeDescription: false, includeTags: false },
      youtubeClient,
      undefined,
    )
  })

  // 準正常：API が返さなかった動画は，入力単位の失敗と区別して result と error を null にする．
  it(caseTitle(cases.missingVideo), async () => {
    parseVideosResponseMock.mockReturnValue({ ok: true, data: new Map() })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    expectSuccess(result, [{ input: video, result: null, error: null }])
  })

  // 準正常：API が返した動画の項目が不正でも，他の入力の結果は失わない．
  it(caseTitle(cases.invalidVideoResponse), async () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: {
        details: [{ path: '$.items.1.snippet.title', message: 'Expected a string or null' }],
      },
    })
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
    parseVideosResponseMock.mockReturnValue({
      ok: true,
      data: new Map<string, Result<VideoMetadata>>([
        [YTF.VIDEO_ID.DEFAULT, success(videoInfo)],
        [secondVideoId, { ok: false, error }],
      ]),
    })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: secondVideoId }, { video: secondVideoId }] },
      youtubeClient,
    )

    const invalidItem = {
      input: secondVideoId,
      result: null,
      error: { code: 3006, message: 'Invalid YouTube API response.' },
    }
    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      invalidItem,
      invalidItem,
    ])
    // 重複する入力があっても，動画ごとに一度だけ詳細を記録する．
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('youtube.response.item_invalid', { error })
  })

  // 異常：動画情報の取得が失敗した場合に，後続の解析を実行しないことを確認する．
  it(caseTitle(cases.fetchFailure), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    fetchVideoResponseBodyMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 取得エラーを返して元のエラーを完了ログへ渡し，解析は呼ばれない．
    expectFailure(result, error, 'Failed to complete the YouTube API request. [3002]')
    expect(vi.mocked(logger[error.level]).mock.calls[0]?.[1]?.error).toBe(error)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
  })

  // 異常：形式不正の入力が混在していても，取得の失敗は要求全体の失敗として返す．
  it(caseTitle(cases.fetchFailureWithInvalidInput), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error: new AppError('INPUT_INVALID_VIDEO') })
    fetchVideoResponseBodyMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: 'not-a-valid-video' }] },
      youtubeClient,
    )

    expectFailure(result, error, 'Failed to complete the YouTube API request. [3002]')
    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      undefined,
    )
  })

  // 異常：取得済みデータの解析が失敗した場合に，そのエラーを MCP の返却値へ反映することを確認する．
  it(caseTitle(cases.parseFailure), async () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: { details: [{ path: '$.items', message: 'Expected an array' }] },
    })
    parseVideosResponseMock.mockReturnValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // MCP 応答には固定メッセージと番号を返し，詳細を持つ元のエラーは完了ログへ渡す．
    expectFailure(result, error, 'Invalid YouTube API response. [3006]')
    expect(vi.mocked(logger[error.level]).mock.calls[0]?.[1]?.error).toBe(error)
  })

  // 異常：入力の正規化中に予期しない例外が発生しても，内部情報を外へ出さないことを確認する．
  it(caseTitle(cases.normalizationException), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    normalizeVideoIdMock.mockImplementation(() => {
      throw cause
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // API キーを含まない共通エラーを返して 1 回ログに出し，取得・解析は呼ばれない．
    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(fetchVideoResponseBodyMock).not.toHaveBeenCalled()
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
  })

  // 異常：取得処理が予期しない例外で拒否されても，内部情報を外へ出さないことを確認する．
  it(caseTitle(cases.fetchRejection), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    fetchVideoResponseBodyMock.mockRejectedValue(cause)

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // API キーを含まない共通エラーを返して 1 回ログに出し，解析は呼ばれない．
    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
  })

  // 異常：解析処理の想定外の例外も公開応答へ漏らさず，元原因を診断用に保持する．
  it(caseTitle(cases.parseException), async () => {
    const cause = new Error('Private parser details')
    parseVideosResponseMock.mockImplementation(() => {
      throw cause
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 異常：JSON テキスト生成までが成功の条件であり，直列化不能なら失敗を一度だけ返す．
  it(caseTitle(cases.jsonSerializationFailure), async () => {
    const cause = new Error('Private serialization details')
    // 結果を作るときにコピーされるよう，サムネイルの要素へ列挙可能な toJSON を定義する．
    Object.defineProperty(videoInfo.thumbnails[0], 'toJSON', {
      enumerable: true,
      value: () => {
        throw cause
      },
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    expectFailure(result, new AppError('UNEXPECTED_ERROR'), unexpectedErrorText)
    expect(vi.mocked(logger.error).mock.calls[0]?.[1]?.error?.cause).toBe(cause)
    expect(logger.info).not.toHaveBeenCalled()
  })

  // 計測：Tool 全体の開始・完了を一回ずつ記録し，入力や API キーをログ引数へ追加しない．
  it(caseTitle(cases.timingAndLifecycle), async () => {
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(125)

    await handleGetVideoInfo({ videos }, youtubeClient)

    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('tool.started')
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'success',
      durationMs: 25,
    })
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })
})

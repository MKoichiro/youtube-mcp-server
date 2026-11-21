import type { youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import type { VideoResultItem } from '#src/tools/getVideoInfo/schema/structuredContentSchema'
import { normalizeVideoId } from '#src/videoId'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetVideoInfoSuite } from '#test/cases/unit/tools/getVideoInfo/handleGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { createVideoUrl } from '#test/helpers/youtube'

const cases = handleGetVideoInfoSuite.cases

// 下位の正規化・取得を置き換え，各段階の結果を Tool がどう返すかを分離して確認する．
vi.mock('#src/videoId')
vi.mock('#src/youtubeDataApi/videoInfo/fetchVideos')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideosMock = vi.mocked(fetchVideos)

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const videos = [{ video }]
const videoIds = [YTF.VIDEO_ID.DEFAULT]
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: false }
const secondVideoId = 'abcdefghijk'
const description = 'A'.repeat(600)
const RETRIEVED_AT = '2026-10-30T00:00:00.000Z'

type FetchResult = Awaited<ReturnType<typeof fetchVideos>>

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
  statistics,
  hasManualCaptions,
  defaultLanguage,
  defaultAudioLanguage,
  liveStatus,
  liveStreamingDetails,
}: VideoMetadata) => ({
  videoId,
  title,
  channelId,
  channelTitle,
  publishedAt,
  durationSeconds,
  thumbnails,
  normalizedVideoUrl,
  statistics,
  hasManualCaptions,
  defaultLanguage,
  defaultAudioLanguage,
  liveStatus,
  liveStreamingDetails,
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
    statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
    hasManualCaptions: false,
    defaultLanguage: 'en',
    defaultAudioLanguage: 'en',
    liveStatus: 'none',
    liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
    tags: [],
  }

  normalizeVideoIdMock.mockReturnValue({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  fetchVideosMock.mockResolvedValue({
    ok: true,
    data: new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]]),
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** 取得の失敗を，同じ AppError を持つ失敗の Result のまま返したことを確認する． */
const expectFailure = (result: Result<VideoResultItem[]>, error: AppError): void => {
  expect(result).toEqual({ ok: false, error })
  expect(result.ok ? undefined : result.error).toBe(error)
}

/** 結果の配列を，成功の Result の data として返したことを確認する． */
const expectSuccess = (result: Result<VideoResultItem[]>, expectedOutput: unknown): void => {
  expect(result).toEqual({ ok: true, data: expectedOutput })
}

describe('handleGetVideoInfo', () => {
  // 正常：検証済みの動画情報を，成功の Result として返すことを確認する．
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
      statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
      hasManualCaptions: false,
      defaultLanguage: 'en',
      defaultAudioLanguage: 'en',
      liveStatus: 'none',
      liveStreamingDetails: {
        scheduledStartTime: null,
        actualStartTime: null,
        actualEndTime: null,
      },
      retrievedAt: RETRIEVED_AT,
    }
    const originalVideoInfo = structuredClone(videoInfo)

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 検証済みの内容を結果の配列で返し，各処理を 1 回ずつ呼んだことを確認する．
    expectSuccess(result, [{ input: video, result: expectedVideoInfo, error: null }])

    expect(normalizeVideoIdMock).toHaveBeenCalledTimes(1)
    expect(normalizeVideoIdMock).toHaveBeenCalledWith(video)
    expect(fetchVideosMock).toHaveBeenCalledTimes(1)
    expect(fetchVideosMock).toHaveBeenCalledWith(videosRequest, youtubeClient, undefined)
    expect(fetchVideosMock.mock.calls[0]?.[1]).toBe(youtubeClient)

    // 応答の生成で，検証済みの動画情報を書き換えていないことを確認する．
    expect(videoInfo).toEqual(originalVideoInfo)
  })

  // 準正常：公開日時が欠損している場合に，null を維持して出力できることを確認する．
  it(caseTitle(cases.nullPublicationDate), async () => {
    fetchVideosMock.mockResolvedValue({
      ok: true,
      data: new Map([[YTF.VIDEO_ID.DEFAULT, success({ ...videoInfo, publishedAt: null })]]),
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 公開日時は null のまま，成功の結果となる．
    expectSuccess(result, [
      {
        input: video,
        result: { ...toDefaultPublicInfo(videoInfo), publishedAt: null },
        error: null,
      },
    ])
  })

  // 準正常：全件が形式不正なら，取得を行わず入力ごとの失敗を正常な結果として返す．
  it(caseTitle(cases.normalizationFailure), async () => {
    const error = new AppError('INPUT_INVALID_VIDEO')
    normalizeVideoIdMock.mockReturnValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 公開用の番号とメッセージだけを要素へ写し，要求全体は成功とする．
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
    expect(fetchVideosMock).not.toHaveBeenCalled()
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
    fetchVideosMock.mockResolvedValue({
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
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      expectedRequest,
      youtubeClient,
      undefined,
    )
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
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(videosRequest, youtubeClient, undefined)
  })

  // 正常：同じ動画でも，入力ごとの個別設定と共通設定を適用した結果を返す．
  it(caseTitle(cases.perInputOptions), async () => {
    fetchVideosMock.mockResolvedValue({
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
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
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
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      { videoIds, language: 'ja', includeDescription: false, includeTags: false },
      youtubeClient,
      undefined,
    )
  })

  // 準正常：API が返さなかった動画は，入力単位の失敗と区別して result と error を null にする．
  it(caseTitle(cases.missingVideo), async () => {
    fetchVideosMock.mockResolvedValue({ ok: true, data: new Map() })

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
    fetchVideosMock.mockResolvedValue({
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
  })

  // 異常：動画情報の取得が失敗した場合に，そのエラーを持つ失敗の Result を返すことを確認する．
  it(caseTitle(cases.fetchFailure), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    fetchVideosMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // 取得のエラーを作り直さず，そのまま返す．
    expectFailure(result, error)
  })

  // 異常：形式不正の入力が混在していても，取得の失敗は要求全体の失敗として返す．
  it(caseTitle(cases.fetchFailureWithInvalidInput), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error: new AppError('INPUT_INVALID_VIDEO') })
    fetchVideosMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: 'not-a-valid-video' }] },
      youtubeClient,
    )

    expectFailure(result, error)
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(videosRequest, youtubeClient, undefined)
  })

  // 異常：入力の正規化中の想定外の例外は，Result に変換せずにそのまま伝えることを確認する．
  it(caseTitle(cases.normalizationException), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    normalizeVideoIdMock.mockImplementation(() => {
      throw cause
    })

    // 公開用のエラーへの変換は runTool が行うので，同じ例外で拒否し，取得は呼ばない．
    await expect(handleGetVideoInfo({ videos }, youtubeClient)).rejects.toBe(cause)
    expect(fetchVideosMock).not.toHaveBeenCalled()
  })

  // 異常：取得処理の想定外の拒否は，Result に変換せずにそのまま伝えることを確認する．
  it(caseTitle(cases.fetchRejection), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    fetchVideosMock.mockRejectedValue(cause)

    await expect(handleGetVideoInfo({ videos }, youtubeClient)).rejects.toBe(cause)
  })

  // 中止：要求の signal を，取得処理へそのまま渡すことを確認する．
  it(caseTitle(cases.requestSignal), async () => {
    const controller = new AbortController()

    await handleGetVideoInfo({ videos }, youtubeClient, controller.signal)

    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      controller.signal,
    )
    expect(fetchVideosMock.mock.calls[0]?.[2]).toBe(controller.signal)
  })

  // 中止：取得の完了後に中止を確かめ，取得の成否にかかわらず結果を返さずに拒否することを確認する．
  it.each(
    caseRows(cases.abortedAfterFetch, {
      fetchSuccess: (): FetchResult =>
        success(new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]])),
      fetchFailure: (): FetchResult => ({
        ok: false,
        error: new AppError('YOUTUBE_NETWORK_ERROR'),
      }),
    }),
  )('$name', async ({ data: createFetchResult }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    // 取得の待機中に要求が中止され，その後に取得の結果が届いた状況を作る．
    fetchVideosMock.mockImplementation(() => {
      controller.abort(reason)
      return Promise.resolve(createFetchResult())
    })

    await expect(handleGetVideoInfo({ videos }, youtubeClient, controller.signal)).rejects.toBe(
      reason,
    )
  })
})

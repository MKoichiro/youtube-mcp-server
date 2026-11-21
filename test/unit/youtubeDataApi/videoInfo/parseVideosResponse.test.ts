import { describe, expect, it } from 'vitest'

import { success } from '#src/result/index'
import { parseVideosResponse } from '#src/youtubeDataApi/videoInfo/parseVideosResponse'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseVideosResponseSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/parseVideosResponse'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'
import { createApiThumbnails } from '#test/helpers/youtube'

const cases = parseVideosResponseSuite.cases
const videoIds = [YTF.VIDEO_ID.DEFAULT]
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: true }
const japaneseRequest: VideosRequest = { ...videosRequest, language: 'ja' }

const createResponse = (item: Record<string, unknown> = {}) => ({
  items: [{ id: YTF.VIDEO_ID.DEFAULT, ...item }],
})

const expectedMinimalVideoInfo: VideoMetadata = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  title: null,
  channelId: null,
  channelTitle: null,
  description: null,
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
  tags: [],
}

/** 動画 ID と動画情報の組から，成功した動画の結果の Map を作る． */
const videoResults = (entries: readonly (readonly [string, VideoMetadata])[]) =>
  new Map(entries.map(([videoId, videoInfo]) => [videoId, success(videoInfo)]))

// 検証失敗は，問題の項目にかかわらず同じアプリケーションエラーへ変換する．
// 詳細を調べるテストにも使えるよう，失敗を確認してから Error を返す．
const expectFailure = (data: unknown, requestedIds: readonly string[] = videoIds) => {
  const result = parseVideosResponse(data, { ...videosRequest, videoIds: requestedIds })

  const error = expectFailureResult(result)
  expect(error).toMatchObject({
    name: 'YOUTUBE_RESPONSE_INVALID',
    code: 3006,
    message: 'Invalid YouTube API response.',
  })

  return error
}

// 成功した Map を取り出し，動画ごとの ID の対応を検証する．
const expectSuccess = (data: unknown, requestedIds: readonly string[] = videoIds) => {
  const result = parseVideosResponse(data, { ...videosRequest, videoIds: requestedIds })
  expect(result.ok).toBe(true)
  if (!result.ok) {
    throw result.error
  }
  return result.data
}

// 応答全体は有効で，指定した動画の結果だけが失敗したことを確認する．
const expectItemFailure = (
  data: unknown,
  videoId: string = YTF.VIDEO_ID.DEFAULT,
  requestedIds: readonly string[] = videoIds,
) => {
  const videoResult = expectSuccess(data, requestedIds).get(videoId)
  if (videoResult === undefined) {
    throw new Error('Expected a result for the requested video.')
  }

  const error = expectFailureResult(videoResult)
  expect(error).toMatchObject({
    name: 'YOUTUBE_RESPONSE_INVALID',
    code: 3006,
    message: 'Invalid YouTube API response.',
  })

  return error
}

describe('parseVideosResponse', () => {
  // 正常：すべての項目を含むレスポンスから，動画情報を正しく変換できることを確認する．
  it(caseTitle(cases.completeResponse), () => {
    const data = createResponse({
      snippet: {
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedAt: YTF.PUBLISHED_AT.DEFAULT,
        thumbnails: createApiThumbnails(),
        tags: ['Test tag'],
        defaultLanguage: 'en',
        defaultAudioLanguage: 'en-US',
        liveBroadcastContent: 'none',
      },
      contentDetails: { duration: 'PT1H2M3S', caption: 'true' },
      statistics: { viewCount: '9007199254740993', likeCount: '123', commentCount: '0' },
      liveStreamingDetails: {
        scheduledStartTime: '2026-01-02T12:00:00+09:00',
        actualStartTime: '2026-01-02T12:01:02+09:00',
        actualEndTime: '2026-01-02T13:03:05+09:00',
      },
    })

    const result = parseVideosResponse(data, videosRequest)

    // 日時は UTC の ISO 8601 文字列，再生時間は 3723 秒，統計値は元の文字列，字幕の有無は真偽値となり，
    // 全項目がそろった成功結果を返す．
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: 'Test video',
            channelId: 'UCabcdefghijklmnopqrstuv',
            channelTitle: 'Test channel',
            description: 'Test description',
            publishedAt: '2026-01-02T03:04:05.000Z',
            durationSeconds: 3723,
            thumbnails: [
              { url: 'https://example.com/default.jpg', width: 120, height: 90 },
              { url: 'https://example.com/high.jpg', width: 480, height: 360 },
            ],
            normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
            statistics: { viewCount: '9007199254740993', likeCount: '123', commentCount: '0' },
            hasManualCaptions: true,
            defaultLanguage: 'en',
            defaultAudioLanguage: 'en-US',
            liveStatus: 'none',
            liveStreamingDetails: {
              scheduledStartTime: '2026-01-02T03:00:00.000Z',
              actualStartTime: '2026-01-02T03:01:02.000Z',
              actualEndTime: '2026-01-02T04:03:05.000Z',
            },
            tags: ['Test tag'],
          },
        ],
      ]),
    })
  })

  // 準正常：任意オブジェクトが欠落・未定義・null・空オブジェクトの場合の補完を確認する．
  it.each(
    caseRows(cases.optionalObjects, {
      missing: { item: {} },
      undefined: {
        item: {
          snippet: undefined,
          contentDetails: undefined,
          statistics: undefined,
          liveStreamingDetails: undefined,
        },
      },
      null: {
        item: { snippet: null, contentDetails: null, statistics: null, liveStreamingDetails: null },
      },
      empty: {
        item: { snippet: {}, contentDetails: {}, statistics: {}, liveStreamingDetails: {} },
      },
    }),
  )('$name', ({ data: { item } }) => {
    const result = parseVideosResponse(createResponse(item), videosRequest)

    // 任意項目を null または空配列に補完し，動画 ID と正規化 URL を含む最小限の動画情報を返す．
    expect(result).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, expectedMinimalVideoInfo]]),
    })
  })

  // 準正常：任意項目が undefined または null の場合に，共通の形式へ正規化されることを確認する．
  it.each(
    caseRows(cases.optionalFields, {
      undefined: { value: undefined },
      null: { value: null },
    }),
  )('$name', ({ data: { value } }) => {
    const result = parseVideosResponse(
      createResponse({
        snippet: {
          title: value,
          channelId: value,
          channelTitle: value,
          description: value,
          publishedAt: value,
          thumbnails: value,
          tags: value,
          defaultLanguage: value,
          defaultAudioLanguage: value,
          liveBroadcastContent: value,
        },
        contentDetails: { duration: value, caption: value },
        statistics: { viewCount: value, likeCount: value, commentCount: value },
        liveStreamingDetails: {
          scheduledStartTime: value,
          actualStartTime: value,
          actualEndTime: value,
        },
      }),
      videosRequest,
    )

    // 任意項目を null または空配列にそろえ，最小限の動画情報を成功結果として返す．
    expect(result).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, expectedMinimalVideoInfo]]),
    })
  })

  // 準正常：空文字のテキストと 0 秒の再生時間が，欠落値として扱われないことを確認する．
  it(caseTitle(cases.emptyTextAndZero), () => {
    const result = parseVideosResponse(
      createResponse({
        snippet: { title: '', channelId: '', channelTitle: '', description: '' },
        contentDetails: { duration: 'PT0S' },
      }),
      videosRequest,
    )

    // テキストは空文字のまま，再生時間は 0 のまま保持した成功結果を返す．
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: '',
            channelId: '',
            channelTitle: '',
            description: '',
            durationSeconds: 0,
          },
        ],
      ]),
    })
  })

  // 正常：ハイフンとアンダースコアを含む有効な動画 ID を受け付けることを確認する．
  it(caseTitle(cases.allowedIdPunctuation), () => {
    const result = parseVideosResponse(createResponse({ id: 'abc_def-GhI' }), {
      ...videosRequest,
      videoIds: ['abc_def-GhI'],
    })

    // 動画 ID を保持し，同じ ID を含む正規化 URL を生成した成功結果を返す．
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          'abc_def-GhI',
          {
            ...expectedMinimalVideoInfo,
            videoId: 'abc_def-GhI',
            normalizedVideoUrl: 'https://www.youtube.com/watch?v=abc_def-GhI',
          },
        ],
      ]),
    })
  })

  // 異常：レスポンス構造・動画要素・動画 ID の欠落に問題がある場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidResponseStructure, {
      undefinedResponse: { data: undefined },
      nullResponse: { data: null },
      arrayResponse: { data: [] },
      stringResponse: { data: 'invalid' },
      numberResponse: { data: 123 },
      booleanResponse: { data: true },
      missingItems: { data: {} },
      nullItems: { data: { items: null } },
      nonArrayItems: { data: { items: {} } },
      nullVideo: { data: { items: [null] } },
      arrayVideo: { data: { items: [[]] } },
      stringVideo: { data: { items: ['invalid'] } },
      missingVideoId: { data: { items: [{}] } },
    }),
  )('$name', ({ data: { data } }) => {
    // ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(data)
  })

  // 異常：動画 ID の欠落・型・長さ・使用文字が不正な場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidVideoId, {
      undefined: { value: undefined },
      null: { value: null },
      number: { value: 123 },
      empty: { value: '' },
      short: { value: 'abcdefghij' },
      long: { value: 'abcdefghijkl' },
      invalidCharacter: { value: 'abcdefghij!' },
    }),
  )('$name', ({ data: { value } }) => {
    // 不正な動画 ID に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(createResponse({ id: value }))
  })

  describe.each(['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'] as const)(
    '%s',
    (field) => {
      // 異常：動画要素の任意オブジェクトが配列・文字列・数値・真偽値の場合の拒否を確認する．
      it.each(
        caseRows(cases.optionalObjectsByField[field].invalidObject, {
          array: { value: [] },
          string: { value: 'invalid' },
          number: { value: 123 },
          boolean: { value: true },
        }),
      )('$name', ({ data: { value } }) => {
        // 不正な任意オブジェクトに対して ok が false となり，空白だけではないエラーメッセージを返す．
        expectItemFailure(createResponse({ [field]: value }))
      })
    },
  )

  describe.each([
    'title',
    'channelId',
    'channelTitle',
    'description',
    'publishedAt',
    'defaultLanguage',
    'defaultAudioLanguage',
  ] as const)('snippet.%s', (field) => {
    // 異常：snippet の文字列項目に数値・真偽値・配列・オブジェクトを渡した場合の拒否を確認する．
    it.each(
      caseRows(cases.snippetFields[field].invalidText, {
        number: { value: 123 },
        boolean: { value: true },
        array: { value: [] },
        object: { value: {} },
      }),
    )('$name', ({ data: { value } }) => {
      // 不正な項目の型に対して ok が false となり，空白だけではないエラーメッセージを返す．
      expectItemFailure(createResponse({ snippet: { [field]: value } }))
    })
  })

  // 異常：日時の形式不正と，Date が補正する存在しない日付・時刻を拒否する．
  it.each(
    caseRows(cases.invalidPublicationDate, {
      empty: '',
      invalid: 'not-a-date',
      missingTimezone: '2026-01-02T12:00:00',
      missingSeconds: '2026-01-02T12:00Z',
      nonLeapDay: '2026-02-29T12:00:00Z',
      invalidFebruaryDay: '2026-02-30T12:00:00Z',
      invalidMonthDay: '2026-04-31T12:00:00+09:00',
      invalidHour: '2026-01-02T24:00:00Z',
      invalidOffset: '2026-01-02T12:00:00+24:00',
      basicOffset: '2026-01-02T12:00:00+0900',
    }),
  )('$name', ({ data: publishedAt }) => {
    // どの形式不正も，公開日時の位置と同じ固定メッセージを返す．
    const error = expectItemFailure(createResponse({ snippet: { publishedAt } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' }],
    })
  })

  // 異常：再生時間に数値・真偽値・配列・オブジェクトを渡した場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidDurationType, {
      number: { value: 123 },
      boolean: { value: true },
      array: { value: [] },
      object: { value: {} },
    }),
  )('$name', ({ data: { value } }) => {
    // 不正な再生時間の型に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectItemFailure(createResponse({ contentDetails: { duration: value } }))
  })

  // 異常：期間の形式不正も，動画情報全体の検証失敗として位置と説明を返す．
  it.each(
    caseRows(cases.invalidDurationFormat, {
      empty: '',
      timePrefixOnly: 'PT',
    }),
  )('$name', ({ data: duration }) => {
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ],
    })
  })

  // 異常：サムネイル候補名を配列位置へ変換した後も，元のフィールドからの位置を保持する．
  it(caseTitle(cases.emptyThumbnailUrl), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { thumbnails: { default: { url: '' } } } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.snippet.thumbnails.0.url',
          message: 'Expected a non-empty string',
        },
      ],
    })
  })
})

describe('parseVideosResponse error classification', () => {
  // 動画が取得できない空配列は，応答全体の検証失敗とは区別する．
  it(caseTitle(cases.unavailableVideo), () => {
    // v0.2.0 では動画欠落を空 Map の成功として扱い，旧 3005 を発行しない．
    expect(parseVideosResponse({ items: [] }, videosRequest)).toEqual({ ok: true, data: new Map() })

    expect(expectFailure({ items: null }).params).toEqual({
      details: [{ path: '$.items', message: 'Expected an array' }],
    })
  })

  // 外部応答の値を転記せず，不正な項目のパスと固定の説明だけを保持する．
  it(caseTitle(cases.privateResponseData), () => {
    const error = expectItemFailure(createResponse({ snippet: { title: ['private-title-value'] } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    })
    expect(error.message).not.toContain('private-title-value')
    expect(JSON.stringify(error.params)).not.toContain('private-title-value')
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })
})

describe('parseVideosResponse response boundaries', () => {
  // 未知フィールドを出力へ混ぜず，必要な任意項目の正規化でも元の応答を変更しない．
  it(caseTitle(cases.unknownFields), () => {
    const data = {
      ...createResponse({
        snippet: {
          title: 'Test title',
          unknown: 'private-snippet-field',
          thumbnails: { custom: { url: 'https://example.com/custom.jpg', unknown: 'ignored' } },
        },
        contentDetails: { duration: 'PT2M', unknown: 'private-duration-field' },
        unknown: 'private-item-field',
      }),
      unknown: 'private-response-field',
    }
    const original = structuredClone(data)

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: 'Test title',
            durationSeconds: 120,
            thumbnails: [{ url: 'https://example.com/custom.jpg', width: null, height: null }],
          },
        ],
      ]),
    })
    expect(data).toEqual(original)
  })

  // API のタグの順序・重複・空文字列を変更せずに保持する．
  it(caseTitle(cases.tags), () => {
    const tags = ['second', 'first', 'first', '']

    expect(parseVideosResponse(createResponse({ snippet: { tags } }), videosRequest)).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, tags }]]),
    })
  })

  // タグが文字列の配列でなければ，その動画だけを不正とし，位置と固定の説明を返す．
  it.each(
    caseRows(cases.invalidTags, {
      string: {
        tags: 'invalid',
        path: '$.items.0.snippet.tags',
        message: 'Expected an array or null',
      },
      object: { tags: {}, path: '$.items.0.snippet.tags', message: 'Expected an array or null' },
      numberElement: { tags: [1], path: '$.items.0.snippet.tags.0', message: 'Expected a string' },
      nullElement: { tags: [null], path: '$.items.0.snippet.tags.0', message: 'Expected a string' },
    }),
  )('$name', ({ data: { tags, path, message } }) => {
    const error = expectItemFailure(createResponse({ snippet: { tags } }))

    expect(error.params).toEqual({ details: [{ path, message }] })
  })

  // 言語の指定があれば localized を使い，欠けた項目だけを既定の文章で補う．
  it.each(
    caseRows(cases.localizedText, {
      noLanguage: {
        request: videosRequest,
        localized: { title: 'localized title', description: 'localized description' },
        title: 'default title',
        description: 'default description',
      },
      translated: {
        request: japaneseRequest,
        localized: { title: 'localized title', description: 'localized description' },
        title: 'localized title',
        description: 'localized description',
      },
      missing: {
        request: japaneseRequest,
        localized: undefined,
        title: 'default title',
        description: 'default description',
      },
      null: {
        request: japaneseRequest,
        localized: null,
        title: 'default title',
        description: 'default description',
      },
      titleOnly: {
        request: japaneseRequest,
        localized: { title: 'localized title' },
        title: 'localized title',
        description: 'default description',
      },
      emptyText: {
        request: japaneseRequest,
        localized: { title: '', description: '' },
        title: '',
        description: '',
      },
    }),
  )('$name', ({ data: { request, localized, title, description } }) => {
    const data = createResponse({
      snippet: { title: 'default title', description: 'default description', localized },
    })

    expect(parseVideosResponse(data, request)).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, title, description }],
      ]),
    })
  })

  // localized がオブジェクトでなければ，その動画だけを不正とする．
  it(caseTitle(cases.invalidLocalized), () => {
    const error = expectItemFailure(createResponse({ snippet: { localized: 'invalid' } }))

    expect(error.params).toEqual({
      details: [
        { path: '$.items.0.snippet.localized', message: 'Expected a localized object or null' },
      ],
    })
  })

  // 公開日時の時差を解釈し，同じ瞬間を表す UTC の ISO 8601 文字列へ変換する．
  it(caseTitle(cases.publicationOffset), () => {
    const result = parseVideosResponse(
      createResponse({ snippet: { publishedAt: '2026-01-02T12:04:05+09:00' } }),
      videosRequest,
    )

    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            publishedAt: '2026-01-02T03:04:05.000Z',
          },
        ],
      ]),
    })
  })

  // Z・負の時差・閏日・小数秒を受理し，同じ瞬間を UTC のミリ秒精度で返す．
  it.each(
    caseRows(cases.validPublicationDate, {
      utc: { input: '2026-01-02T03:04:05Z', expected: '2026-01-02T03:04:05.000Z' },
      negativeOffset: {
        input: '2026-01-02T23:04:05-05:30',
        expected: '2026-01-03T04:34:05.000Z',
      },
      leapDay: { input: '2024-02-29T12:00:00Z', expected: '2024-02-29T12:00:00.000Z' },
      fractionalSeconds: {
        input: '2026-01-02T03:04:05.123456Z',
        expected: '2026-01-02T03:04:05.123Z',
      },
    }),
  )('$name', ({ data: { input, expected } }) => {
    expect(
      parseVideosResponse(createResponse({ snippet: { publishedAt: input } }), videosRequest),
    ).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, publishedAt: expected }],
      ]),
    })
  })

  // 日付だけの文字列から，提供されていない公開時刻を補わない．
  it(caseTitle(cases.publicationDateOnly), () => {
    const error = expectItemFailure(createResponse({ snippet: { publishedAt: '2026-01-02' } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' }],
    })
  })

  // Date を生成できる値でも，入力が文字列でなければ自動変換しない．
  it(caseTitle(cases.publicationDateObject), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { publishedAt: new Date('2026-01-02T00:00:00.000Z') } }),
    )

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a string or null' }],
    })
  })

  // 構造・項目・値の不備を区別できる位置と説明を返す．
  // 配列位置もドットで表し，実装のパス整形関数から期待値を生成しない．
  it.each(
    caseRows(cases.errorPath, {
      response: {
        data: null,
        wholeResponse: true,
        path: '$',
        message: 'Expected a response object',
      },
      videoItem: {
        data: { items: [null] },
        wholeResponse: true,
        path: '$.items.0',
        message: 'Expected a video object',
      },
      videoId: {
        data: createResponse({ id: 'too-short' }),
        wholeResponse: true,
        path: '$.items.0.id',
        message: 'Expected an 11-character video ID',
      },
      snippet: {
        data: createResponse({ snippet: [] }),
        wholeResponse: false,
        path: '$.items.0.snippet',
        message: 'Expected a snippet object or null',
      },
      publishedAt: {
        data: createResponse({ snippet: { publishedAt: 'invalid-date' } }),
        wholeResponse: false,
        path: '$.items.0.snippet.publishedAt',
        message: 'Expected a valid date string',
      },
      contentDetails: {
        data: createResponse({ contentDetails: [] }),
        wholeResponse: false,
        path: '$.items.0.contentDetails',
        message: 'Expected a contentDetails object or null',
      },
      duration: {
        data: createResponse({ contentDetails: { duration: 123 } }),
        wholeResponse: false,
        path: '$.items.0.contentDetails.duration',
        message: 'Expected a string or null',
      },
    }),
  )('$name', ({ data: { data, wholeResponse, path, message } }) => {
    const error = wholeResponse ? expectFailure(data) : expectItemFailure(data)

    expect(error.params).toEqual({ details: [{ path, message }] })
  })

  // テキスト項目ごとに正しいパスを返し，別項目のエラーとして誤診断しない．
  it.each(
    caseRows(cases.snippetErrorPath, {
      title: 'title',
      channelId: 'channelId',
      channelTitle: 'channelTitle',
      description: 'description',
      publishedAt: 'publishedAt',
    }),
  )('$name', ({ data: field }) => {
    const error = expectItemFailure(createResponse({ snippet: { [field]: [] } }))

    expect(error.params).toEqual({
      details: [{ path: `$.items.0.snippet.${field}`, message: 'Expected a string or null' }],
    })
  })

  // 換算後の範囲超過も，形式不正と同じ分類の中で個別の説明を持つ．
  // 有限な範囲超過と Infinity の両方について，形式不正と取り違えないことを確認する．
  it.each(
    caseRows(cases.durationRange, {
      aboveSafeLimit: 'PT9007199254740992S',
      infinity: 'PT' + '9'.repeat(400) + 'S',
    }),
  )('$name', ({ data: duration }) => {
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message: 'Expected total seconds to be a safe integer',
        },
      ],
    })
  })

  // 数字が巨大でも，形式に合わなければ換算後の範囲検証へは進まない．
  it(caseTitle(cases.largeMalformedDuration), () => {
    // cspell:disable-next-line
    const duration = 'PT' + '9'.repeat(400) + 'Sextra'
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ],
    })
  })
})

describe('parseVideosResponse additional metadata', () => {
  // 統計値は数値へ変換せず，安全な整数を超える値も元の文字列のまま返す．欠けた値は null にする．
  it(caseTitle(cases.statisticsValues), () => {
    const data = createResponse({
      statistics: { viewCount: '18446744073709551615', commentCount: '0' },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            statistics: { viewCount: '18446744073709551615', likeCount: null, commentCount: '0' },
          },
        ],
      ]),
    })
  })

  // 統計値が数字の文字列でなければ，その動画だけを不正とし，位置と固定の説明を返す．
  it.each(
    caseRows(cases.invalidStatistics, {
      number: { statistics: { viewCount: 123 }, field: 'viewCount', message: 'Expected a string' },
      negative: {
        statistics: { likeCount: '-1' },
        field: 'likeCount',
        message: 'Expected a non-negative decimal integer string',
      },
      aboveUint64Maximum: {
        statistics: { commentCount: '18446744073709551616' },
        field: 'commentCount',
        message: 'Expected a value within the unsigned 64-bit integer range',
      },
    }),
  )('$name', ({ data: { statistics, field, message } }) => {
    const error = expectItemFailure(createResponse({ statistics }))

    expect(error.params).toEqual({
      details: [{ path: `$.items.0.statistics.${field}`, message }],
    })
  })

  // 字幕の有無を表す文字列を，自動生成以外の字幕の有無として真偽値へ変換する．
  it.each(
    caseRows(cases.captionValues, {
      trueString: { caption: 'true', hasManualCaptions: true },
      falseString: { caption: 'false', hasManualCaptions: false },
    }),
  )('$name', ({ data: { caption, hasManualCaptions } }) => {
    const data = createResponse({ contentDetails: { caption } })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, hasManualCaptions }],
      ]),
    })
  })

  // 字幕の有無が真偽値で返った場合は変換せず，その動画だけを不正とする．
  it(caseTitle(cases.invalidCaption), () => {
    const error = expectItemFailure(createResponse({ contentDetails: { caption: true } }))

    expect(error.params).toEqual({
      details: [
        { path: '$.items.0.contentDetails.caption', message: 'Expected "true", "false", or null' },
      ],
    })
  })

  // 配信の状態は，API の 3 つの値をそのまま返す．
  it.each(
    caseRows(cases.liveStatusValues, {
      none: 'none' as const,
      upcoming: 'upcoming' as const,
      live: 'live' as const,
    }),
  )('$name', ({ data: liveStatus }) => {
    const data = createResponse({ snippet: { liveBroadcastContent: liveStatus } })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, liveStatus }]]),
    })
  })

  // 3 つ以外の配信の状態は，空の値へ変換せず，その動画だけを不正とする．
  it(caseTitle(cases.invalidLiveStatus), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { liveBroadcastContent: 'completed' } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.snippet.liveBroadcastContent',
          message: 'Expected "none", "upcoming", "live", or null',
        },
      ],
    })
  })

  // 配信の日時は時差を解釈して UTC へ変換し，欠けた日時は null にする．
  it(caseTitle(cases.liveStreamingDetailsValues), () => {
    const data = createResponse({
      liveStreamingDetails: {
        scheduledStartTime: '2026-11-14T21:00:00+09:00',
        actualStartTime: '2026-11-14T12:01:02Z',
      },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            liveStreamingDetails: {
              scheduledStartTime: '2026-11-14T12:00:00.000Z',
              actualStartTime: '2026-11-14T12:01:02.000Z',
              actualEndTime: null,
            },
          },
        ],
      ]),
    })
  })

  // 配信の日時が日時の文字列でなければ，その動画だけを不正とする．
  it(caseTitle(cases.invalidLiveStreamingDetails), () => {
    const error = expectItemFailure(
      createResponse({ liveStreamingDetails: { actualEndTime: '2026-11-14' } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.liveStreamingDetails.actualEndTime',
          message: 'Expected a valid date string',
        },
      ],
    })
  })

  // 配信中・配信予定で長さが決まっていない 0 秒だけを null にし，それ以外の秒数は変えない．
  it.each(
    caseRows(cases.liveDuration, {
      liveZero: { liveStatus: 'live' as const, duration: 'P0D', durationSeconds: null },
      upcomingZero: { liveStatus: 'upcoming' as const, duration: 'P0D', durationSeconds: null },
      upcomingWithDuration: {
        liveStatus: 'upcoming' as const,
        duration: 'PT9S',
        durationSeconds: 9,
      },
      noneZero: { liveStatus: 'none' as const, duration: 'P0D', durationSeconds: 0 },
      absentStatusZero: { liveStatus: undefined, duration: 'P0D', durationSeconds: 0 },
    }),
  )('$name', ({ data: { liveStatus, duration, durationSeconds } }) => {
    const data = createResponse({
      snippet: { liveBroadcastContent: liveStatus },
      contentDetails: { duration },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          { ...expectedMinimalVideoInfo, liveStatus: liveStatus ?? null, durationSeconds },
        ],
      ]),
    })
  })
})

describe('parseVideosResponse multiple validation problems', () => {
  // 一つの項目で失敗しても，検証できる別の項目の問題を同じ詳細一覧へ集める．
  // 列挙順に依存せず，問題の位置と説明，件数を確認する．
  it(caseTitle(cases.multipleProblems), () => {
    const error = expectItemFailure(
      createResponse({
        snippet: {
          title: false,
          publishedAt: 'invalid-date',
          thumbnails: { default: { url: '', width: -0.5 } },
        },
        contentDetails: { duration: 'PT' },
      }),
    )

    expect(error.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items.0.snippet.title', message: 'Expected a string or null' },
        { path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' },
        { path: '$.items.0.snippet.thumbnails.0.url', message: 'Expected a non-empty string' },
        // 同じパスでも，整数と非負という独立した条件の問題を両方保持する．
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected an integer' },
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected a non-negative value' },
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ]),
    )
    expect(error.params.details).toHaveLength(6)
  })

  // 親の型が不正なら内部の項目は調べられないが，独立した別の親は検証できる．
  it(caseTitle(cases.parentAndSibling), () => {
    const error = expectItemFailure(
      createResponse({ snippet: 123, contentDetails: { duration: false } }),
    )

    expect(error.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items.0.snippet', message: 'Expected a snippet object or null' },
        { path: '$.items.0.contentDetails.duration', message: 'Expected a string or null' },
      ]),
    )
    expect(error.params.details).toHaveLength(2)
  })
})

describe('parseVideosResponse unexpected exceptions', () => {
  // getter 自体の失敗は，入力の型・値の不正とは区別する．
  // 応答の入口と，ネストした変換対象の両方で，同じ例外を呼び出し元へ伝える．
  it(caseTitle(cases.getterExceptions), () => {
    const cause = new Error('Unexpected property access failure')
    const inputs: unknown[] = [
      {
        get items() {
          throw cause
        },
      },
      createResponse({
        contentDetails: {
          get duration() {
            throw cause
          },
        },
      }),
    ]

    for (const data of inputs) {
      let caught: unknown
      try {
        parseVideosResponse(data, videosRequest)
      } catch (error) {
        caught = error
      }

      // メッセージの一致だけではなく，元例外と同一の参照であることを確認する．
      expect(caught).toBe(cause)
    }
  })
})

describe('parseVideosResponse batch matching', () => {
  it(caseTitle(cases.batchMatching), () => {
    const secondId = 'abcdefghijk'
    const missingId = 'ylpSBJYdRGA'
    const data = {
      items: [
        { id: secondId, snippet: { title: 'Second video' } },
        { id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'First video' } },
      ],
    }

    // API の応答順に依存せず ID で引けるようにし，欠落した ID を勝手に補完しない．
    const videos = expectSuccess(data, [YTF.VIDEO_ID.DEFAULT, secondId, missingId])

    expect(videos.size).toBe(2)
    expect(videos.get(YTF.VIDEO_ID.DEFAULT)).toEqual(
      success({ ...expectedMinimalVideoInfo, title: 'First video' }),
    )
    expect(videos.get(secondId)).toEqual(
      success({
        ...expectedMinimalVideoInfo,
        videoId: secondId,
        title: 'Second video',
        normalizedVideoUrl: `https://www.youtube.com/watch?v=${secondId}`,
      }),
    )
    expect(videos.has(missingId)).toBe(false)
  })

  it.each(
    caseRows(cases.idMismatch, {
      notRequested: {
        items: [{ id: 'abcdefghijk' }],
        index: 0,
        message: 'Video ID was not requested',
      },
      duplicate: {
        items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: YTF.VIDEO_ID.DEFAULT }],
        index: 1,
        message: 'Duplicate video ID in response',
      },
    }),
  )('$name', ({ data: { items, index, message } }) => {
    const error = expectFailure({ items })

    // 応答 ID を捨てたり Map で上書きしたりせず，位置と固定の説明を返す．
    expect(error.params).toEqual({ details: [{ path: `$.items.${index}.id`, message }] })
    expect(JSON.stringify(error.params)).not.toContain(YTF.VIDEO_ID.DEFAULT)
    expect(JSON.stringify(error.params)).not.toContain('abcdefghijk')
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.multipleIdProblems), () => {
    const error = expectFailure({
      items: [{ id: 'abcdefghijk' }, { id: 'abcdefghijk' }],
    })

    // 同じ ID が未要求かつ重複している場合も，それぞれの違反を保持する．
    expect(error.params.details).toEqual([
      { path: '$.items.0.id', message: 'Video ID was not requested' },
      { path: '$.items.1.id', message: 'Video ID was not requested' },
      { path: '$.items.1.id', message: 'Duplicate video ID in response' },
    ])
  })

  it(caseTitle(cases.invalidLaterItem), () => {
    const data = {
      items: [
        { id: YTF.VIDEO_ID.DEFAULT },
        { id: 'abcdefghijk', snippet: { title: ['private-title-value'] } },
      ],
    }
    const requestedIds = [YTF.VIDEO_ID.DEFAULT, 'abcdefghijk']

    const error = expectItemFailure(data, 'abcdefghijk', requestedIds)

    // 1 件の不正な値で，同じ応答の正常な動画の結果を失わない．
    expect(expectSuccess(data, requestedIds).get(YTF.VIDEO_ID.DEFAULT)).toEqual(
      success(expectedMinimalVideoInfo),
    )
    expect(error.params).toEqual({
      details: [{ path: '$.items.1.snippet.title', message: 'Expected a string or null' }],
    })
    expect(JSON.stringify(error.params)).not.toContain('private-title-value')
  })
})

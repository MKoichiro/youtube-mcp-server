import { describe, expect, it } from 'vitest'
import type { VideoInfo } from '../../../src/types/video.ts'
import { parseDuration } from '../../../src/youtube/parseDuration.ts'
import { parseThumbnails } from '../../../src/youtube/parseThumbnails.ts'
import { parseVideoInfo } from '../../../src/youtube/parseVideoInfo.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { YTH } from '../../helpers/youtube.ts'
import { expectFailureResult } from '../../helpers/resultAssertions.ts'

const createResponse = (item: Record<string, unknown> = {}) => ({
  items: [{ id: YTF.VIDEO_ID.DEFAULT, ...item }],
})

const expectedMinimalVideoInfo: VideoInfo = {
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

const expectFailure = (data: unknown): void => {
  const result = parseVideoInfo(data)

  expectFailureResult(result)
}

describe('parseVideoInfo', () => {
  // 正常：すべての項目を含むレスポンスから，動画情報を正しく変換できることを確認する．
  it('converts a complete response into video information', () => {
    const data = createResponse({
      snippet: {
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedAt: YTF.PUBLISHED_AT.DEFAULT,
        thumbnails: YTH.API.THUMBNAILS(),
      },
      contentDetails: { duration: 'PT1H2M3S' },
    })

    const result = parseVideoInfo(data)

    // 日付は Date，再生時間は 3723 秒となり，テキスト・サムネイル・正規化 URL がそろった成功結果を返す．
    expect(result).toEqual({
      ok: true,
      videoInfo: {
        videoId: YTF.VIDEO_ID.DEFAULT,
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedDate: new Date('2026-01-02T03:04:05.000Z'),
        durationSeconds: 3723,
        thumbnails: [
          { url: 'https://example.com/default.jpg', width: 120, height: 90 },
          { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        ],
        normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      },
    })
  })

  // 準正常：任意オブジェクトが欠落・未定義・null・空オブジェクトの場合の補完を確認する．
  it.each([
    { label: 'missing', item: {} },
    { label: 'undefined', item: { snippet: undefined, contentDetails: undefined } },
    { label: 'null', item: { snippet: null, contentDetails: null } },
    { label: 'empty objects', item: { snippet: {}, contentDetails: {} } },
  ])('returns minimal video information when optional objects are $label', ({ item }) => {
    const result = parseVideoInfo(createResponse(item))

    // 任意項目を null または空配列に補完し，動画 ID と正規化 URL を含む最小限の動画情報を返す．
    expect(result).toEqual({ ok: true, videoInfo: expectedMinimalVideoInfo })
  })

  // 準正常：任意項目が undefined または null の場合に，共通の形式へ正規化されることを確認する．
  it.each([
    { label: 'undefined', value: undefined },
    { label: 'null', value: null },
  ])('normalizes optional fields whose value is $label', ({ value }) => {
    const result = parseVideoInfo(
      createResponse({
        snippet: {
          title: value,
          channelId: value,
          channelTitle: value,
          description: value,
          publishedAt: value,
          thumbnails: value,
        },
        contentDetails: { duration: value },
      }),
    )

    // 任意項目を null または空配列にそろえ，最小限の動画情報を成功結果として返す．
    expect(result).toEqual({ ok: true, videoInfo: expectedMinimalVideoInfo })
  })

  // 準正常：空文字のテキストと 0 秒の再生時間が，欠落値として扱われないことを確認する．
  it('preserves empty text fields and a zero duration', () => {
    const result = parseVideoInfo(
      createResponse({
        snippet: { title: '', channelId: '', channelTitle: '', description: '' },
        contentDetails: { duration: 'PT0S' },
      }),
    )

    // テキストは空文字のまま，再生時間は 0 のまま保持した成功結果を返す．
    expect(result).toEqual({
      ok: true,
      videoInfo: {
        ...expectedMinimalVideoInfo,
        title: '',
        channelId: '',
        channelTitle: '',
        description: '',
        durationSeconds: 0,
      },
    })
  })

  // 正常：ハイフンとアンダースコアを含む有効な動画 ID を受け付けることを確認する．
  it('accepts video IDs containing a hyphen and an underscore', () => {
    const result = parseVideoInfo(createResponse({ id: 'abc_def-GhI' }))

    // 動画 ID を保持し，同じ ID を含む正規化 URL を生成した成功結果を返す．
    expect(result).toEqual({
      ok: true,
      videoInfo: {
        ...expectedMinimalVideoInfo,
        videoId: 'abc_def-GhI',
        normalizedVideoUrl: 'https://www.youtube.com/watch?v=abc_def-GhI',
      },
    })
  })

  // 異常：レスポンス構造・動画件数・動画要素・動画 ID の欠落に問題がある場合の拒否を確認する．
  it.each([
    { label: 'undefined response', data: undefined },
    { label: 'null response', data: null },
    { label: 'array response', data: [] },
    { label: 'string response', data: 'invalid' },
    { label: 'number response', data: 123 },
    { label: 'boolean response', data: true },
    { label: 'missing items', data: {} },
    { label: 'null items', data: { items: null } },
    { label: 'non-array items', data: { items: {} } },
    { label: 'empty items', data: { items: [] } },
    {
      label: 'multiple items',
      data: { items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: YTF.VIDEO_ID.DEFAULT }] },
    },
    { label: 'null video item', data: { items: [null] } },
    { label: 'array video item', data: { items: [[]] } },
    { label: 'string video item', data: { items: ['invalid'] } },
    { label: 'missing video ID', data: { items: [{}] } },
  ])('returns a failure result for $label', ({ data }) => {
    // ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(data)
  })

  // 異常：動画 ID の欠落・型・長さ・使用文字が不正な場合の拒否を確認する．
  it.each([
    { label: 'undefined', value: undefined },
    { label: 'null', value: null },
    { label: 'a number', value: 123 },
    { label: 'an empty string', value: '' },
    { label: 'a short ID', value: 'abcdefghij' },
    { label: 'a long ID', value: 'abcdefghijkl' },
    { label: 'an invalid character', value: 'abcdefghij!' },
  ])('returns a failure result when the video ID is $label', ({ value }) => {
    // 不正な動画 ID に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(createResponse({ id: value }))
  })

  describe.each(['snippet', 'contentDetails'])('%s', (field) => {
    // 異常：snippet または contentDetails が配列・文字列・数値・真偽値の場合の拒否を確認する．
    it.each([
      { label: 'an array', value: [] },
      { label: 'a string', value: 'invalid' },
      { label: 'a number', value: 123 },
      { label: 'a boolean', value: true },
    ])('returns a failure result for $label', ({ value }) => {
      // 不正な任意オブジェクトに対して ok が false となり，空白だけではないエラーメッセージを返す．
      expectFailure(createResponse({ [field]: value }))
    })
  })

  describe.each(['title', 'channelId', 'channelTitle', 'description', 'publishedAt'])(
    'snippet.%s',
    (field) => {
      // 異常：snippet の文字列項目に数値・真偽値・配列・オブジェクトを渡した場合の拒否を確認する．
      it.each([
        { label: 'a number', value: 123 },
        { label: 'a boolean', value: true },
        { label: 'an array', value: [] },
        { label: 'an object', value: {} },
      ])('returns a failure result for $label', ({ value }) => {
        // 不正な項目の型に対して ok が false となり，空白だけではないエラーメッセージを返す．
        expectFailure(createResponse({ snippet: { [field]: value } }))
      })
    },
  )

  // 異常：公開日時が空文字または日付として解釈できない文字列の場合の拒否を確認する．
  it.each(['', 'not-a-date'])(
    'returns a failure result for an invalid publication date: %j',
    (publishedAt) => {
      // 不正な公開日時に対して ok が false となり，空白だけではないエラーメッセージを返す．
      expectFailure(createResponse({ snippet: { publishedAt } }))
    },
  )

  // 異常：再生時間に数値・真偽値・配列・オブジェクトを渡した場合の拒否を確認する．
  it.each([
    { label: 'a number', value: 123 },
    { label: 'a boolean', value: true },
    { label: 'an array', value: [] },
    { label: 'an object', value: {} },
  ])('returns a failure result when the duration is $label', ({ value }) => {
    // 不正な再生時間の型に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(createResponse({ contentDetails: { duration: value } }))
  })

  // 異常：再生時間の解析に失敗した場合に，その失敗結果を呼び出し元へ返すことを確認する．
  it.each(['', 'PT'])('propagates a duration parsing failure: %j', (duration) => {
    const durationResult = parseDuration(duration)
    const result = parseVideoInfo(createResponse({ contentDetails: { duration } }))

    // 再生時間の解析結果は失敗となり，動画情報の解析結果もその失敗結果と一致する．
    expect(durationResult.ok).toBe(false)
    expect(result).toEqual(durationResult)
  })

  // 異常：サムネイル URL が空文字の場合に，サムネイルの解析失敗が引き継がれることを確認する．
  it('propagates a thumbnail parsing failure', () => {
    const thumbnails = { default: { url: '' } }
    const thumbnailsResult = parseThumbnails(thumbnails)
    const result = parseVideoInfo(createResponse({ snippet: { thumbnails } }))

    // サムネイルの解析結果は失敗となり，動画情報の解析結果もその失敗結果と一致する．
    expect(thumbnailsResult.ok).toBe(false)
    expect(result).toEqual(thumbnailsResult)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VideoInfo } from '../../../src/types/video.ts'
import * as durationParser from '../../../src/youtube/parseDuration.ts'
import * as thumbnailsParser from '../../../src/youtube/parseThumbnails.ts'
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

afterEach(() => {
  vi.restoreAllMocks()
})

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
      data: {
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
    expect(result).toEqual({ ok: true, data: expectedMinimalVideoInfo })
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
    expect(result).toEqual({ ok: true, data: expectedMinimalVideoInfo })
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
      data: {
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
      data: {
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
    const durationResult = durationParser.parseDuration(duration)
    vi.spyOn(durationParser, 'parseDuration').mockReturnValueOnce(durationResult)
    const result = parseVideoInfo(createResponse({ contentDetails: { duration } }))

    // 元の Error とそのスタックを作り直さず，同一の失敗結果として返す．
    expect(durationResult.ok).toBe(false)
    expect(result).toBe(durationResult)
  })

  // 異常：サムネイル URL が空文字の場合に，サムネイルの解析失敗が引き継がれることを確認する．
  it('propagates a thumbnail parsing failure', () => {
    const thumbnails = { default: { url: '' } }
    const thumbnailsResult = thumbnailsParser.parseThumbnails(thumbnails)
    vi.spyOn(thumbnailsParser, 'parseThumbnails').mockReturnValueOnce(thumbnailsResult)
    const result = parseVideoInfo(createResponse({ snippet: { thumbnails } }))

    // 元の Error とそのスタックを作り直さず，同一の失敗結果として返す．
    expect(thumbnailsResult.ok).toBe(false)
    expect(result).toBe(thumbnailsResult)
  })
})

describe('parseVideoInfo error classification', () => {
  // 動画が取得できない空配列と，API 応答自体の構造不正を別の分類にする．
  it('distinguishes an unavailable video from an invalid response', () => {
    expect(parseVideoInfo({ items: [] })).toMatchObject({
      ok: false,
      error: { name: 'VIDEO_UNAVAILABLE', code: 3005 },
    })
    expect(parseVideoInfo({ items: null })).toMatchObject({
      ok: false,
      error: {
        name: 'YOUTUBE_RESPONSE_INVALID',
        code: 3006,
        params: { path: 'items', expected: 'an array' },
      },
    })
  })

  // 外部応答の値は公開文へ転載せず，不正な項目の固定パスと期待形式だけを返す．
  it('reports the invalid field without copying private response data', () => {
    const result = parseVideoInfo(createResponse({ snippet: { title: ['private-title-value'] } }))

    expect(result).toMatchObject({
      ok: false,
      error: {
        name: 'YOUTUBE_RESPONSE_INVALID',
        params: { path: 'items[0].snippet.title', expected: 'a string or null' },
      },
    })
    if (result.ok) throw new Error('Expected an invalid response')
    expect(result.error.message).not.toContain('private-title-value')
    expect(JSON.stringify(result.error.params)).not.toContain('private-title-value')
  })
})

describe('parseVideoInfo response boundaries', () => {
  // 未知フィールドを出力へ混ぜず，必要な任意項目の正規化でも元の応答を変更しない．
  it('ignores unknown response fields without mutating the original response', () => {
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

    expect(parseVideoInfo(data)).toEqual({
      ok: true,
      data: {
        ...expectedMinimalVideoInfo,
        title: 'Test title',
        durationSeconds: 120,
        thumbnails: [{ url: 'https://example.com/custom.jpg', width: null, height: null }],
      },
    })
    expect(data).toEqual(original)
  })

  // 公開日時の時差を保持して解釈し，同じ瞬間を表す Date に変換する．
  it('converts a publication timestamp with an offset into the correct instant', () => {
    const result = parseVideoInfo(
      createResponse({ snippet: { publishedAt: '2026-01-02T12:04:05+09:00' } }),
    )

    expect(result).toEqual({
      ok: true,
      data: {
        ...expectedMinimalVideoInfo,
        publishedDate: new Date('2026-01-02T03:04:05.000Z'),
      },
    })
  })

  // 構造・項目・値の不備を区別できる位置と期待形式を返す．
  it.each([
    { data: null, path: '$', expected: 'an object' },
    {
      data: { items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: YTF.VIDEO_ID.DEFAULT }] },
      path: 'items',
      expected: 'exactly one video',
    },
    { data: { items: [null] }, path: 'items[0]', expected: 'an object' },
    {
      data: createResponse({ id: 'too-short' }),
      path: 'items[0].id',
      expected: 'an 11-character video ID',
    },
    {
      data: createResponse({ snippet: [] }),
      path: 'items[0].snippet',
      expected: 'an object or null',
    },
    {
      data: createResponse({ snippet: { publishedAt: 'invalid-date' } }),
      path: 'items[0].snippet.publishedAt',
      expected: 'a valid date string',
    },
    {
      data: createResponse({ contentDetails: [] }),
      path: 'items[0].contentDetails',
      expected: 'an object or null',
    },
    {
      data: createResponse({ contentDetails: { duration: 123 } }),
      path: 'items[0].contentDetails.duration',
      expected: 'a string or null',
    },
  ])('reports an invalid response at $path', ({ data, path, expected }) => {
    expect(parseVideoInfo(data)).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_RESPONSE_INVALID', code: 3006, params: { path, expected } },
    })
  })

  // テキスト項目ごとに正しいパスを返し，別項目のエラーとして誤診断しない．
  it.each(['title', 'channelId', 'channelTitle', 'description', 'publishedAt'])(
    'reports the exact path for an invalid snippet.%s value',
    (field) => {
      expect(parseVideoInfo(createResponse({ snippet: { [field]: [] } }))).toMatchObject({
        ok: false,
        error: {
          name: 'YOUTUBE_RESPONSE_INVALID',
          params: { path: `items[0].snippet.${field}`, expected: 'a string or null' },
        },
      })
    },
  )

  // 総秒数の範囲超過も下位の解析で分類した同一 Result のまま伝える．
  it('propagates an out-of-range duration result without recreating its error', () => {
    const duration = 'PT9007199254740992S'
    const durationResult = durationParser.parseDuration(duration)
    vi.spyOn(durationParser, 'parseDuration').mockReturnValueOnce(durationResult)

    const result = parseVideoInfo(createResponse({ contentDetails: { duration } }))

    expect(result).toBe(durationResult)
    expect(result).toMatchObject({
      ok: false,
      error: { name: 'DURATION_OUT_OF_RANGE', code: 3009 },
    })
  })
})

import { describe, expect, it } from 'vitest'
import type { VideoInfo } from '../../../src/youtube/types.ts'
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

// 検証失敗は，問題の項目にかかわらず同じアプリケーションエラーへ変換する．
// 詳細を調べるテストにも使えるよう，失敗を確認してから Error を返す．
const expectFailure = (data: unknown) => {
  const result = parseVideoInfo(data)

  expectFailureResult(result)
  if (result.ok) throw new Error('Expected an invalid response')
  expect(result.error).toMatchObject({
    name: 'YOUTUBE_RESPONSE_INVALID',
    code: 3006,
    message: 'Invalid YouTube API response.',
  })

  return result.error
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

  // 異常：期間の形式不正も，動画情報全体の検証失敗として位置と説明を返す．
  it.each(['', 'PT'])('reports an invalid duration format: %j', (duration) => {
    const error = expectFailure(createResponse({ contentDetails: { duration } }))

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
  it('reports an empty thumbnail URL as an invalid response', () => {
    const error = expectFailure(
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

describe('parseVideoInfo error classification', () => {
  // 動画が取得できない空配列は，応答全体の検証失敗とは区別する．
  it('distinguishes an unavailable video from an invalid response', () => {
    expect(parseVideoInfo({ items: [] })).toMatchObject({
      ok: false,
      error: {
        name: 'VIDEO_UNAVAILABLE',
        code: 3005,
        message: 'The YouTube API returned no information for the requested video.',
        params: {},
      },
    })

    expect(expectFailure({ items: null }).params).toEqual({
      details: [{ path: '$.items', message: 'Expected an array' }],
    })
  })

  // 外部応答の値を転記せず，不正な項目のパスと固定の説明だけを保持する．
  it('reports the invalid field without copying private response data', () => {
    const error = expectFailure(createResponse({ snippet: { title: ['private-title-value'] } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    })
    expect(error.message).not.toContain('private-title-value')
    expect(JSON.stringify(error.params)).not.toContain('private-title-value')
    expect(Object.hasOwn(error, 'cause')).toBe(false)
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

  // 日時は ISO の日時表記だけに限定せず，Date が受理する文字列を変換する．
  it('accepts a date-only publication string', () => {
    expect(parseVideoInfo(createResponse({ snippet: { publishedAt: '2026-01-02' } }))).toEqual({
      ok: true,
      data: {
        ...expectedMinimalVideoInfo,
        publishedDate: new Date('2026-01-02T00:00:00.000Z'),
      },
    })
  })

  // Date を生成できる値でも，入力が文字列でなければ自動変換しない．
  it('rejects a Date object in the publication field', () => {
    const error = expectFailure(
      createResponse({ snippet: { publishedAt: new Date('2026-01-02T00:00:00.000Z') } }),
    )

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a string or null' }],
    })
  })

  // 構造・項目・値の不備を区別できる位置と説明を返す．
  // 配列位置もドットで表し，実装のパス整形関数から期待値を生成しない．
  it.each([
    { data: null, path: '$', message: 'Expected a response object' },
    {
      data: { items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: YTF.VIDEO_ID.DEFAULT }] },
      path: '$.items',
      message: 'Expected at most one video',
    },
    { data: { items: [null] }, path: '$.items.0', message: 'Expected a video object' },
    {
      data: createResponse({ id: 'too-short' }),
      path: '$.items.0.id',
      message: 'Expected an 11-character video ID',
    },
    {
      data: createResponse({ snippet: [] }),
      path: '$.items.0.snippet',
      message: 'Expected a snippet object or null',
    },
    {
      data: createResponse({ snippet: { publishedAt: 'invalid-date' } }),
      path: '$.items.0.snippet.publishedAt',
      message: 'Expected a valid date string',
    },
    {
      data: createResponse({ contentDetails: [] }),
      path: '$.items.0.contentDetails',
      message: 'Expected a contentDetails object or null',
    },
    {
      data: createResponse({ contentDetails: { duration: 123 } }),
      path: '$.items.0.contentDetails.duration',
      message: 'Expected a string or null',
    },
  ])('reports an invalid response at $path', ({ data, path, message }) => {
    expect(expectFailure(data).params).toEqual({ details: [{ path, message }] })
  })

  // テキスト項目ごとに正しいパスを返し，別項目のエラーとして誤診断しない．
  it.each(['title', 'channelId', 'channelTitle', 'description', 'publishedAt'])(
    'reports the exact path for an invalid snippet.%s value',
    (field) => {
      const error = expectFailure(createResponse({ snippet: { [field]: [] } }))

      expect(error.params).toEqual({
        details: [{ path: `$.items.0.snippet.${field}`, message: 'Expected a string or null' }],
      })
    },
  )

  // 換算後の範囲超過も，形式不正と同じ分類の中で個別の説明を持つ．
  // 有限な範囲超過と Infinity の両方について，形式不正と取り違えないことを確認する．
  it.each(['PT9007199254740992S', 'PT' + '9'.repeat(400) + 'S'])(
    'reports an out-of-range duration as an invalid response: %s',
    (duration) => {
      const error = expectFailure(createResponse({ contentDetails: { duration } }))

      expect(error.params).toEqual({
        details: [
          {
            path: '$.items.0.contentDetails.duration',
            message: 'Expected total seconds to be a safe integer',
          },
        ],
      })
    },
  )

  // 数字が巨大でも，形式に合わなければ換算後の範囲検証へは進まない．
  it('reports only the format problem for an invalid duration containing a large number', () => {
    const duration = 'PT' + '9'.repeat(400) + 'Sextra'
    const error = expectFailure(createResponse({ contentDetails: { duration } }))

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

describe('parseVideoInfo multiple validation problems', () => {
  // 一つの項目で失敗しても，検証できる別の項目の問題を同じ詳細一覧へ集める．
  // 列挙順に依存せず，問題の位置と説明，件数を確認する．
  it('reports problems across the video ID, snippet, thumbnails, and duration', () => {
    const error = expectFailure(
      createResponse({
        id: 123,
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
        { path: '$.items.0.id', message: 'Expected an 11-character video ID' },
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
    expect(error.params.details).toHaveLength(7)
  })

  // 親の型が不正なら内部の項目は調べられないが，独立した別の親は検証できる．
  it('reports an invalid parent and an independent sibling field without inventing child issues', () => {
    const error = expectFailure(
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

  // 件数超過と動画要素の不正が同居していても，どちらか一方へ情報を絞らない．
  it('reports both excessive item count and invalid video data', () => {
    const error = expectFailure({ items: [{ id: 123 }, { id: YTF.VIDEO_ID.DEFAULT }] })

    expect(error.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items', message: 'Expected at most one video' },
        { path: '$.items.0.id', message: 'Expected an 11-character video ID' },
      ]),
    )
    expect(error.params.details).toHaveLength(2)
  })
})

describe('parseVideoInfo unexpected exceptions', () => {
  // getter 自体の失敗は，入力の型・値の不正とは区別する．
  // 応答の入口と，ネストした変換対象の両方で，同じ例外を呼び出し元へ伝える．
  it('propagates property access errors without replacing them with validation failures', () => {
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
        parseVideoInfo(data)
      } catch (error) {
        caught = error
      }

      // メッセージの一致だけではなく，元例外と同一の参照であることを確認する．
      expect(caught).toBe(cause)
    }
  })
})

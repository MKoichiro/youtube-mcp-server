import { describe, expect, it } from 'vitest'
import { thumbnailsSchema } from '../../../src/youtube/schemas.ts'
import { YTH } from '../../helpers/youtube.ts'

const url = 'https://example.com/default.jpg'

// safeParse の失敗を確認し，検証する相対パスと説明だけを取り出す．
// AppError への変換とレスポンス全体からのパスは，parseVideoInfo のテストで確認する．
const expectFailure = (thumbnailsField: unknown) => {
  const result = thumbnailsSchema.safeParse(thumbnailsField)

  expect(result.success).toBe(false)
  if (result.success) throw new Error('Expected invalid thumbnails')

  expect(result.error.issues.length).toBeGreaterThan(0)
  for (const issue of result.error.issues) {
    expect(issue.message).toMatch(/\S/)
  }

  return result.error.issues.map(({ path, message }) => ({ path, message }))
}

describe('thumbnailsSchema', () => {
  // 正常：複数のサムネイル候補を渡した場合に，すべて配列へ変換できることを確認する．
  it('converts all thumbnail candidates into an array', () => {
    const thumbnailsField = YTH.API.THUMBNAILS()

    const result = thumbnailsSchema.safeParse(thumbnailsField)

    // 各候補の URL・幅・高さを保持した 2 要素の配列を，成功結果として返す．
    expect(result).toEqual({
      success: true,
      data: [
        { url: 'https://example.com/default.jpg', width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
    })
  })

  // 準正常：入力が undefined・null・空オブジェクトの場合の扱いを確認する．
  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an empty object', input: {} },
  ])('returns an empty array for $label', ({ input }) => {
    const result = thumbnailsSchema.safeParse(input)

    // success が true となり，サムネイルの空配列を返す．
    expect(result).toEqual({ success: true, data: [] })
  })

  // 準正常：幅と高さの両方が欠落しているサムネイルを補完できることを確認する．
  it('sets both dimensions to null when they are missing', () => {
    const result = thumbnailsSchema.safeParse({ default: { url } })

    // URL を保持し，幅と高さを両方とも null にした成功結果を返す．
    expect(result).toEqual({
      success: true,
      data: [{ url, width: null, height: null }],
    })
  })

  // 異常：サムネイル全体に配列・文字列・数値・真偽値を渡した場合の拒否を確認する．
  it.each([
    { label: 'an array', input: [] },
    { label: 'a string', input: 'invalid' },
    { label: 'a number', input: 0 },
    { label: 'a boolean', input: false },
  ])('returns a failure result when the entire input is $label', ({ input }) => {
    // success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(input)
  })

  // 異常：個々のサムネイル候補が undefined や null，配列などの不正な値の場合の拒否を確認する．
  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an array', input: [] },
    { label: 'a string', input: 'invalid' },
    { label: 'a number', input: 0 },
    { label: 'a boolean', input: false },
  ])('returns a failure result when a candidate is $label', ({ input }) => {
    // 不正な候補に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: input })
  })

  // 異常：候補に URL が存在しない場合の拒否を確認する．
  it('returns a failure result when the URL is missing', () => {
    // URL の欠落に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: { width: 120, height: 90 } })
  })

  // 異常：候補の URL が未定義・null・空文字・文字列以外の場合の拒否を確認する．
  it.each([
    { label: 'undefined', input: undefined },
    { label: 'null', input: null },
    { label: 'an empty string', input: '' },
    { label: 'a number', input: 123 },
    { label: 'a boolean', input: true },
    { label: 'an array', input: [] },
    { label: 'an object', input: {} },
  ])('returns a failure result when the URL is $label', ({ input }) => {
    // 不正な URL に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: { url: input, width: 120, height: 90 } })
  })

  describe.each(['width', 'height'])('%s', (dimension) => {
    // 準正常：幅または高さの片方が欠落している場合に，その項目だけを補完することを確認する．
    it('normalizes a missing value to null', () => {
      const thumbnail = dimension === 'width' ? { url, height: 90 } : { url, width: 120 }

      const result = thumbnailsSchema.safeParse({ default: thumbnail })

      // URL ともう片方の寸法を保持し，欠落した寸法だけを null にした成功結果を返す．
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // 準正常：幅または高さが undefined または null の場合の正規化を確認する．
    it.each([
      { label: 'undefined', input: undefined },
      { label: 'null', input: null },
    ])('normalizes $label to null', ({ input }) => {
      const result = thumbnailsSchema.safeParse({
        default: { url, width: 120, height: 90, [dimension]: input },
      })

      // URL ともう片方の寸法を保持し，対象の寸法を null にした成功結果を返す．
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // 準正常：幅または高さが 0 または安全な整数の最大値の場合に，境界値を受け付けることを確認する．
    it.each([0, Number.MAX_SAFE_INTEGER])('preserves the boundary value %s', (value) => {
      const result = thumbnailsSchema.safeParse({
        default: { url, width: 120, height: 90, [dimension]: value },
      })

      // 対象の寸法を 0 または Number.MAX_SAFE_INTEGER のまま保持した成功結果を返す．
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: value }],
      })
    })

    // 異常：幅または高さに範囲外の数値や数値文字列などの不正値を渡した場合の拒否を確認する．
    it.each([
      { label: 'a negative number', input: -1 },
      { label: 'a fractional number', input: 0.5 },
      { label: 'NaN', input: NaN },
      { label: 'positive infinity', input: Infinity },
      { label: 'negative infinity', input: -Infinity },
      { label: 'an unsafe integer', input: Number.MAX_SAFE_INTEGER + 1 },
      { label: 'a numeric string', input: '120' },
      { label: 'a boolean', input: true },
      { label: 'an array', input: [] },
      { label: 'an object', input: {} },
    ])('returns a failure result for $label', ({ input }) => {
      // 不正な寸法に対して success が false となり，空白だけではないエラーメッセージを返す．
      expectFailure({ default: { url, width: 120, height: 90, [dimension]: input } })
    })
  })

  // 異常：有効な候補の後に不正な候補がある場合も，全体を失敗として扱うことを確認する．
  it('returns a failure result when an invalid candidate follows a valid candidate', () => {
    // 有効な候補が先にあっても success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({
      default: { url, width: 120, height: 90 },
      high: { url: '', width: 480, height: 360 },
    })
  })
})

describe('thumbnailsSchema error details', () => {
  // 期待するパスと説明はテスト側で定義する．
  // 製品のスキーマから生成せず，この部品スキーマを起点とする相対パスを検証する．
  it.each([
    {
      label: 'the entire input',
      input: [],
      path: [],
      message: 'Expected an object',
    },
    {
      label: 'a candidate',
      input: { default: null },
      path: [0],
      message: 'Expected a thumbnail object',
    },
    {
      label: 'a missing URL',
      input: { default: {} },
      path: [0, 'url'],
      message: 'Expected a string',
    },
    {
      label: 'an empty URL',
      input: { default: { url: '' } },
      path: [0, 'url'],
      message: 'Expected a non-empty string',
    },
    {
      label: 'a numeric string as width',
      input: { default: { url, width: '120' } },
      path: [0, 'width'],
      message: 'Expected a finite number',
    },
    {
      label: 'a fractional width',
      input: { default: { url, width: 0.5 } },
      path: [0, 'width'],
      message: 'Expected an integer',
    },
    {
      label: 'an unsafe integer as width',
      input: { default: { url, width: Number.MAX_SAFE_INTEGER + 1 } },
      path: [0, 'width'],
      message: 'Expected a value within the safe integer range',
    },
    {
      label: 'a negative width',
      input: { default: { url, width: -1 } },
      path: [0, 'width'],
      message: 'Expected a non-negative value',
    },
    {
      label: 'a negative height',
      input: { default: { url, height: -1 } },
      path: [0, 'height'],
      message: 'Expected a non-negative value',
    },
  ])('reports the explanation and location for $label', ({ input, path, message }) => {
    const details = expectFailure(input)

    // 一覧全体の不正は []，候補や項目の不正は候補番号を先頭に持つパスになる．
    expect(details).toEqual([{ path, message }])
  })

  // 候補名を配列番号へ置き換え，不正な入力値を説明へ埋め込まないことを確認する．
  it('reports an indexed field path without copying an external candidate name or value', () => {
    const details = expectFailure({
      'private-candidate-name': { url, width: 'private-width-value' },
    })

    expect(details).toEqual([
      {
        path: [0, 'width'],
        message: 'Expected a finite number',
      },
    ])
    expect(JSON.stringify(details)).not.toContain('private-')
  })

  // 複数の候補・項目が不正でも，最初の問題だけでなく全件を保持する．
  it('reports all invalid fields across multiple candidates', () => {
    const details = expectFailure({
      default: { url, width: -1, height: -1 },
      high: { url: '' },
    })

    // 同じ説明の幅・高さも別の問題として残す．
    // 1 は Object.values() 後の候補番号であり，元の候補名 high ではない．
    // 問題の有無と件数を検証し，項目間の報告順序までは固定しない．
    expect(details).toEqual(
      expect.arrayContaining([
        {
          path: [0, 'width'],
          message: 'Expected a non-negative value',
        },
        {
          path: [0, 'height'],
          message: 'Expected a non-negative value',
        },
        {
          path: [1, 'url'],
          message: 'Expected a non-empty string',
        },
      ]),
    )
    expect(details).toHaveLength(3)
  })

  // 負の小数は「整数でない」と「負数である」の両方に該当する．
  // 同じパスだからといって，片方の説明が失われないことを確認する．
  it('preserves multiple explanations for the same field', () => {
    const details = expectFailure({
      default: { url, width: -0.5 },
    })

    expect(details).toEqual(
      expect.arrayContaining([
        {
          path: [0, 'width'],
          message: 'Expected an integer',
        },
        {
          path: [0, 'width'],
          message: 'Expected a non-negative value',
        },
      ]),
    )
    expect(details).toHaveLength(2)
  })
})

describe('thumbnailsSchema validation boundaries', () => {
  // URL の構文確認や trim は行わず，空ではない文字列をそのまま保持する．
  // 空白だけの文字列も，長さが 1 以上なら受理する．
  it.each(['relative-thumbnail.jpg', 'not a URL', 'ftp://example.com/thumbnail.jpg', '   '])(
    'preserves a non-empty URL string without validating its syntax: %s',
    (thumbnailUrl) => {
      expect(thumbnailsSchema.safeParse({ default: { url: thumbnailUrl } })).toEqual({
        success: true,
        data: [{ url: thumbnailUrl, width: null, height: null }],
      })
    },
  )

  // API が未知の候補名・項目を追加しても，列挙順と必要な値を保ち，入力を書き換えない．
  it('ignores unknown entry fields and preserves candidate order without mutating the input', () => {
    const thumbnails = {
      futureSize: { url: 'https://example.com/future.jpg', height: 720, extra: 'ignored' },
      default: { url, width: 120, height: 90, extra: 'also ignored' },
    }
    const original = structuredClone(thumbnails)

    expect(thumbnailsSchema.safeParse(thumbnails)).toEqual({
      success: true,
      data: [
        { url: 'https://example.com/future.jpg', width: null, height: 720 },
        { url, width: 120, height: 90 },
      ],
    })
    expect(thumbnails).toEqual(original)
  })

  // JSON の "__proto__" は列挙可能な自分自身のプロパティになる．
  // 候補名だけを理由に読み飛ばさず，通常の候補と同様に保持する．
  it('preserves a thumbnail candidate named __proto__ in a JSON object', () => {
    const thumbnails: unknown = JSON.parse('{"__proto__":{"url":"https://example.com/proto.jpg"}}')

    expect(thumbnailsSchema.safeParse(thumbnails)).toEqual({
      success: true,
      data: [
        {
          url: 'https://example.com/proto.jpg',
          width: null,
          height: null,
        },
      ],
    })
  })

  // 特殊な候補名でも，中身の検証を省略して成功にしてしまわないことを確認する．
  it('rejects an invalid candidate named __proto__ in a JSON object', () => {
    const thumbnails: unknown = JSON.parse('{"__proto__":{"url":""}}')
    const details = expectFailure(thumbnails)

    expect(details).toEqual([
      {
        path: [0, 'url'],
        message: 'Expected a non-empty string',
      },
    ])
  })

  // プロパティ取得中の例外は，通常の検証失敗に変換せず呼び出し元へ伝える．
  it('propagates the original exception from candidate and field getters', () => {
    const cause = new Error('Property access failed')
    const thumbnailsFields = [
      {
        get default() {
          throw cause
        },
      },
      {
        default: {
          url,
          get width() {
            throw cause
          },
        },
      },
    ]

    for (const thumbnailsField of thumbnailsFields) {
      let caught: unknown

      try {
        thumbnailsSchema.safeParse(thumbnailsField)
      } catch (error) {
        caught = error
      }

      // メッセージの一致だけでなく，同じ例外オブジェクトが伝わったことを確認する．
      // 例外が出なかった場合も，caught が undefined なので失敗する．
      expect(caught).toBe(cause)
    }
  })
})

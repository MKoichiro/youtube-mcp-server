import { describe, expect, it } from 'vitest'
import { parseThumbnails } from '../../../src/youtube/parseThumbnails.ts'
import { expectFailureResult } from '../../helpers/resultAssertions.ts'
import { YTH } from '../../helpers/youtube.ts'

const url = 'https://example.com/default.jpg'

const expectFailure = (thumbnailsField: unknown): void => {
  const result = parseThumbnails(thumbnailsField)

  expectFailureResult(result)
  expect(result).toMatchObject({
    ok: false,
    error: { name: 'THUMBNAILS_INVALID', code: 3007 },
  })
}

describe('parseThumbnails', () => {
  // 正常：複数のサムネイル候補を渡した場合に，すべて配列へ変換できることを確認する．
  it('converts all thumbnail candidates into an array', () => {
    const thumbnailsField = YTH.API.THUMBNAILS()

    const result = parseThumbnails(thumbnailsField)

    // 各候補の URL・幅・高さを保持した 2 要素の配列を，成功結果として返す．
    expect(result).toEqual({
      ok: true,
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
    const result = parseThumbnails(input)

    // ok が true となり，サムネイルの空配列を返す．
    expect(result).toEqual({ ok: true, data: [] })
  })

  // 準正常：幅と高さの両方が欠落しているサムネイルを補完できることを確認する．
  it('sets both dimensions to null when they are missing', () => {
    const result = parseThumbnails({ default: { url } })

    // URL を保持し，幅と高さを両方とも null にした成功結果を返す．
    expect(result).toEqual({
      ok: true,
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
    // ok が false となり，空白だけではないエラーメッセージを返す．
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
    // 不正な候補に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: input })
  })

  // 異常：候補に URL が存在しない場合の拒否を確認する．
  it('returns a failure result when the URL is missing', () => {
    // URL の欠落に対して ok が false となり，空白だけではないエラーメッセージを返す．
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
    // 不正な URL に対して ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: { url: input, width: 120, height: 90 } })
  })

  describe.each(['width', 'height'])('%s', (dimension) => {
    // 準正常：幅または高さの片方が欠落している場合に，その項目だけを補完することを確認する．
    it('normalizes a missing value to null', () => {
      const thumbnail = dimension === 'width' ? { url, height: 90 } : { url, width: 120 }

      const result = parseThumbnails({ default: thumbnail })

      // URL ともう片方の寸法を保持し，欠落した寸法だけを null にした成功結果を返す．
      expect(result).toEqual({
        ok: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // 準正常：幅または高さが undefined または null の場合の正規化を確認する．
    it.each([
      { label: 'undefined', input: undefined },
      { label: 'null', input: null },
    ])('normalizes $label to null', ({ input }) => {
      const result = parseThumbnails({
        default: { url, width: 120, height: 90, [dimension]: input },
      })

      // URL ともう片方の寸法を保持し，対象の寸法を null にした成功結果を返す．
      expect(result).toEqual({
        ok: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // 準正常：幅または高さが 0 または安全な整数の最大値の場合に，境界値を受け付けることを確認する．
    it.each([0, Number.MAX_SAFE_INTEGER])('preserves the boundary value %s', (value) => {
      const result = parseThumbnails({
        default: { url, width: 120, height: 90, [dimension]: value },
      })

      // 対象の寸法を 0 または Number.MAX_SAFE_INTEGER のまま保持した成功結果を返す．
      expect(result).toEqual({
        ok: true,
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
      // 不正な寸法に対して ok が false となり，空白だけではないエラーメッセージを返す．
      expectFailure({ default: { url, width: 120, height: 90, [dimension]: input } })
    })
  })

  // 異常：有効な候補の後に不正な候補がある場合も，全体を失敗として扱うことを確認する．
  it('returns a failure result when an invalid candidate follows a valid candidate', () => {
    // 有効な候補が先にあっても ok が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({
      default: { url, width: 120, height: 90 },
      high: { url: '', width: 480, height: 360 },
    })
  })
})

describe('parseThumbnails error details', () => {
  // 異常：外部の候補名や値を公開せず，管理されたフィールドの位置だけを返す．
  it('reports a fixed field path without copying an external candidate name or value', () => {
    const result = parseThumbnails({
      'private-candidate-name': { url, width: 'private-width-value' },
    })

    expect(result).toMatchObject({
      ok: false,
      error: {
        name: 'THUMBNAILS_INVALID',
        code: 3007,
        params: {
          path: 'items[0].snippet.thumbnails.<entry>.width',
          expected: 'a non-negative safe integer or null',
        },
      },
    })
    if (result.ok) throw new Error('Expected invalid thumbnails')
    expect(result.error.message).not.toContain('private-candidate-name')
    expect(result.error.message).not.toContain('private-width-value')
    expect(JSON.stringify(result.error.params)).not.toContain('private-')
  })
})

describe('parseThumbnails validation boundaries', () => {
  // URL の構文確認は行わず，空ではない文字列をそのまま候補に保持する．
  it.each(['relative-thumbnail.jpg', 'not a URL', 'ftp://example.com/thumbnail.jpg'])(
    'preserves a non-empty URL string without validating its syntax: %s',
    (thumbnailUrl) => {
      expect(parseThumbnails({ default: { url: thumbnailUrl } })).toEqual({
        ok: true,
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

    expect(parseThumbnails(thumbnails)).toEqual({
      ok: true,
      data: [
        { url: 'https://example.com/future.jpg', width: null, height: 720 },
        { url, width: 120, height: 90 },
      ],
    })
    expect(thumbnails).toEqual(original)
  })

  // 失敗した階層に対応するパスと必要な型を返すため，API 応答の不備を診断できる．
  it.each([
    { input: [], path: '', expected: 'an object, null, or undefined' },
    { input: { default: null }, path: '.<entry>', expected: 'an object' },
    { input: { default: {} }, path: '.<entry>.url', expected: 'a non-empty string' },
    {
      input: { default: { url, width: -1 } },
      path: '.<entry>.width',
      expected: 'a non-negative safe integer or null',
    },
    {
      input: { default: { url, height: -1 } },
      path: '.<entry>.height',
      expected: 'a non-negative safe integer or null',
    },
  ])('reports the invalid thumbnail path $path', ({ input, path, expected }) => {
    expect(parseThumbnails(input)).toMatchObject({
      ok: false,
      error: {
        name: 'THUMBNAILS_INVALID',
        params: { path: `items[0].snippet.thumbnails${path}`, expected },
      },
    })
  })
})

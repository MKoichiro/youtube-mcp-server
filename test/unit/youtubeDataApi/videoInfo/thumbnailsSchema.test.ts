import { describe, expect, it } from 'vitest'

import { thumbnailsSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { thumbnailsSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/thumbnailsSchema'
import { createApiThumbnails } from '#test/helpers/youtube'

const cases = thumbnailsSchemaSuite.cases

const url = 'https://example.com/default.jpg'

// safeParse の失敗を確認し，検証する相対パスと説明だけを取り出す．
// AppError への変換とレスポンス全体からのパスは，parseVideosResponse のテストで確認する．
const expectFailure = (thumbnailsField: unknown) => {
  const result = thumbnailsSchema.safeParse(thumbnailsField)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected invalid thumbnails')
  }

  expect(result.error.issues.length).toBeGreaterThan(0)
  for (const issue of result.error.issues) {
    expect(issue.message).toMatch(/\S/)
  }

  return result.error.issues.map(({ path, message }) => ({ path, message }))
}

describe('thumbnailsSchema', () => {
  // 正常：複数のサムネイル候補を渡した場合に，すべて配列へ変換できることを確認する．
  it(caseTitle(cases.allCandidates), () => {
    const thumbnailsField = createApiThumbnails()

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
  it.each(
    caseRows(cases.absentCandidates, {
      undefined: { input: undefined },
      null: { input: null },
      emptyObject: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    const result = thumbnailsSchema.safeParse(input)

    // success が true となり，サムネイルの空配列を返す．
    expect(result).toEqual({ success: true, data: [] })
  })

  // 準正常：幅と高さの両方が欠落しているサムネイルを補完できることを確認する．
  it(caseTitle(cases.missingDimensions), () => {
    const result = thumbnailsSchema.safeParse({ default: { url } })

    // URL を保持し，幅と高さを両方とも null にした成功結果を返す．
    expect(result).toEqual({
      success: true,
      data: [{ url, width: null, height: null }],
    })
  })

  // 異常：サムネイル全体に配列・文字列・数値・真偽値を渡した場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidCollection, {
      array: { input: [] },
      string: { input: 'invalid' },
      number: { input: 0 },
      boolean: { input: false },
    }),
  )('$name', ({ data: { input } }) => {
    // success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure(input)
  })

  // 異常：個々のサムネイル候補が undefined や null，配列などの不正な値の場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidCandidate, {
      undefined: { input: undefined },
      null: { input: null },
      array: { input: [] },
      string: { input: 'invalid' },
      number: { input: 0 },
      boolean: { input: false },
    }),
  )('$name', ({ data: { input } }) => {
    // 不正な候補に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: input })
  })

  // 異常：候補に URL が存在しない場合の拒否を確認する．
  it(caseTitle(cases.missingUrl), () => {
    // URL の欠落に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: { width: 120, height: 90 } })
  })

  // 異常：候補の URL が未定義・null・空文字・文字列以外の場合の拒否を確認する．
  it.each(
    caseRows(cases.invalidUrl, {
      undefined: { input: undefined },
      null: { input: null },
      empty: { input: '' },
      number: { input: 123 },
      boolean: { input: true },
      array: { input: [] },
      object: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    // 不正な URL に対して success が false となり，空白だけではないエラーメッセージを返す．
    expectFailure({ default: { url: input, width: 120, height: 90 } })
  })

  describe.each(['width', 'height'] as const)('%s', (dimension) => {
    // 準正常：幅または高さの片方が欠落している場合に，その項目だけを補完することを確認する．
    it(caseTitle(cases.dimensionFields[dimension].missing), () => {
      const thumbnail = dimension === 'width' ? { url, height: 90 } : { url, width: 120 }

      const result = thumbnailsSchema.safeParse({ default: thumbnail })

      // URL ともう片方の寸法を保持し，欠落した寸法だけを null にした成功結果を返す．
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // 準正常：幅または高さが undefined または null の場合の正規化を確認する．
    it.each(
      caseRows(cases.dimensionFields[dimension].nullish, {
        undefined: { input: undefined },
        null: { input: null },
      }),
    )('$name', ({ data: { input } }) => {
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
    it.each(
      caseRows(cases.dimensionFields[dimension].boundary, {
        zero: 0,
        maximum: Number.MAX_SAFE_INTEGER,
      }),
    )('$name', ({ data: value }) => {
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
    it.each(
      caseRows(cases.dimensionFields[dimension].invalid, {
        negative: { input: -1 },
        fraction: { input: 0.5 },
        nan: { input: NaN },
        positiveInfinity: { input: Infinity },
        negativeInfinity: { input: -Infinity },
        unsafe: { input: Number.MAX_SAFE_INTEGER + 1 },
        numericString: { input: '120' },
        boolean: { input: true },
        array: { input: [] },
        object: { input: {} },
      }),
    )('$name', ({ data: { input } }) => {
      // 不正な寸法に対して success が false となり，空白だけではないエラーメッセージを返す．
      expectFailure({ default: { url, width: 120, height: 90, [dimension]: input } })
    })
  })

  // 異常：有効な候補の後に不正な候補がある場合も，全体を失敗として扱うことを確認する．
  it(caseTitle(cases.invalidFollowingCandidate), () => {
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
  it.each(
    caseRows(cases.errorDetails, {
      collection: {
        input: [],
        path: [],
        message: 'Expected an object',
      },
      candidate: {
        input: { default: null },
        path: [0],
        message: 'Expected a thumbnail object',
      },
      missingUrl: {
        input: { default: {} },
        path: [0, 'url'],
        message: 'Expected a string',
      },
      emptyUrl: {
        input: { default: { url: '' } },
        path: [0, 'url'],
        message: 'Expected a non-empty string',
      },
      numericWidth: {
        input: { default: { url, width: '120' } },
        path: [0, 'width'],
        message: 'Expected a finite number',
      },
      fractionalWidth: {
        input: { default: { url, width: 0.5 } },
        path: [0, 'width'],
        message: 'Expected an integer',
      },
      unsafeWidth: {
        input: { default: { url, width: Number.MAX_SAFE_INTEGER + 1 } },
        path: [0, 'width'],
        message: 'Expected a value within the safe integer range',
      },
      negativeWidth: {
        input: { default: { url, width: -1 } },
        path: [0, 'width'],
        message: 'Expected a non-negative value',
      },
      negativeHeight: {
        input: { default: { url, height: -1 } },
        path: [0, 'height'],
        message: 'Expected a non-negative value',
      },
    }),
  )('$name', ({ data: { input, path, message } }) => {
    const details = expectFailure(input)

    // 一覧全体の不正は []，候補や項目の不正は候補番号を先頭に持つパスになる．
    expect(details).toEqual([{ path, message }])
  })

  // 候補名を配列番号へ置き換え，不正な入力値を説明へ埋め込まないことを確認する．
  it(caseTitle(cases.privateCandidateData), () => {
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
  it(caseTitle(cases.multipleInvalidFields), () => {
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
  it(caseTitle(cases.sameFieldIssues), () => {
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
  it.each(
    caseRows(cases.urlSyntaxBoundary, {
      relative: 'relative-thumbnail.jpg',
      plainText: 'not a URL',
      ftp: 'ftp://example.com/thumbnail.jpg',
      whitespace: '   ',
    }),
  )('$name', ({ data: thumbnailUrl }) => {
    expect(thumbnailsSchema.safeParse({ default: { url: thumbnailUrl } })).toEqual({
      success: true,
      data: [{ url: thumbnailUrl, width: null, height: null }],
    })
  })

  // API が未知の候補名・項目を追加しても，列挙順と必要な値を保ち，入力を書き換えない．
  it(caseTitle(cases.unknownFieldsAndOrder), () => {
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
  it(caseTitle(cases.protoCandidate), () => {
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
  it(caseTitle(cases.invalidProtoCandidate), () => {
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
  it(caseTitle(cases.getterExceptions), () => {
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

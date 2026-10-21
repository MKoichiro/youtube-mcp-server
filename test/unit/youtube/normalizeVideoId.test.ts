import { describe, expect, it } from 'vitest'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { expectFailureResult } from '../../helpers/resultAssertions.ts'
import { normalizeVideoIdSuite } from '../../cases/unit/youtube/normalizeVideoId.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = normalizeVideoIdSuite.cases

const expectFailure = (video: string): void => {
  const result = normalizeVideoId(video)

  expectFailureResult(result)
}

describe('normalizeVideoId', () => {
  // success cases
  // 正常：有効な動画 ID を直接指定し，そのまま受け付けられることを確認する．
  it(caseTitle(cases.directVideoId), () => {
    const result = normalizeVideoId(YTF.VIDEO_ID.DEFAULT)

    // 成功し，入力した動画 ID がそのまま返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 正常：ハイフンやアンダースコアを含む動画 ID が，許可された文字として扱われることを確認する．
  it.each(
    caseRows(cases.allowedPunctuation, {
      hyphen: 'abc-defGhIJ',
      underscore: 'abc_defGhIJ',
      both: 'abc_def-GhI',
    }),
  )('$name', ({ data: video }) => {
    const result = normalizeVideoId(video)

    // 成功し，記号を含む動画 ID が変更されずに返ることを確認する．
    expect(result).toEqual({ ok: true, data: video })
  })

  // 正常：通常 URL の対応ホストごとに，クエリから動画 ID を取得できることを確認する．
  it.each(
    caseRows(cases.watchHost, {
      bare: 'youtube.com',
      www: 'www.youtube.com',
    }),
  )('$name', ({ data: hostname }) => {
    const result = normalizeVideoId(`https://${hostname}/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

    // 成功し，v パラメーターに指定した動画 ID が返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 正常：短縮 URL の対応ホストごとに，パスから動画 ID を取得できることを確認する．
  it.each(
    caseRows(cases.shortHost, {
      bare: 'youtu.be',
      www: 'www.youtu.be',
    }),
  )('$name', ({ data: hostname }) => {
    const result = normalizeVideoId(`https://${hostname}/${YTF.VIDEO_ID.DEFAULT}`)

    // 成功し，短縮 URL のパスに指定した動画 ID が返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 正常：HTTP と HTTPS の URL を指定し，どちらのプロトコルも受け付けることを確認する．
  it.each(
    caseRows(cases.webProtocol, {
      http: 'http',
      https: 'https',
    }),
  )('$name', ({ data: protocol }) => {
    const result = normalizeVideoId(`${protocol}://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

    // どちらのプロトコルでも成功し，同じ動画 ID が返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 準正常：再生時刻を含む URL で，追加クエリやその順序が動画 ID の取得に影響しないことを確認する．
  it.each(
    caseRows(cases.extraQuery, {
      afterVideo: `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&t=90`,
      beforeVideo: `https://youtube.com/watch?t=90&v=${YTF.VIDEO_ID.DEFAULT}`,
      shortUrl: `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}?t=90`,
    }),
  )('$name', ({ data: video }) => {
    const result = normalizeVideoId(video)

    // 成功し，追加クエリを含まない動画 ID だけが返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 準正常：URL にフラグメントを付けても，動画 ID の取得に影響しないことを確認する．
  it.each(
    caseRows(cases.fragment, {
      watch: `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}#t=90`,
      short: `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}#t=90`,
    }),
  )('$name', ({ data: video }) => {
    const result = normalizeVideoId(video)

    // 成功し，フラグメントを含まない動画 ID だけが返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // failure cases
  // 異常：空文字列を指定し，動画を識別できない入力を拒否することを確認する．
  it(caseTitle(cases.emptyInput), () => {
    // 失敗結果と，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure('')
  })

  // 異常：URL として解釈できない文字列を指定し，不正な入力を拒否することを確認する．
  it.each(
    caseRows(cases.invalidUrl, {
      malformed: 'not-a-url',
      missingProtocol: `youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // URL の解析に失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：HTTP と HTTPS 以外の URL を指定し，未対応のプロトコルを拒否することを確認する．
  it.each(
    caseRows(cases.unsupportedProtocol, {
      ftp: `ftp://youtu.be/${YTF.VIDEO_ID.DEFAULT}`,
      webSocket: `ws://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // 未対応のプロトコルで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：別サイトや紛らわしいホスト名を指定し，対応外のホストを拒否することを確認する．
  it.each(
    caseRows(cases.unsupportedHost, {
      unrelated: `https://example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      lookalike: `https://youtube.com.example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // 対応外のホストで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：YouTube の未対応パスを指定し，通常の動画 URL として受け付けないことを確認する．
  it.each(
    caseRows(cases.unsupportedPath, {
      idAsPath: `https://youtube.com/${YTF.VIDEO_ID.DEFAULT}`,
      shorts: `https://youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}`,
      embed: `https://youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // 未対応のパスで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：通常 URL から v パラメーターを省き，動画 ID が指定されていない入力を拒否することを確認する．
  it(caseTitle(cases.missingVideoQuery), () => {
    // 動画 ID を取得できず失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure('https://youtube.com/watch?t=90')
  })

  // 異常：通常 URL と短縮 URL の動画 ID を空にし，空の ID を拒否することを確認する．
  it.each(
    caseRows(cases.emptyVideoId, {
      watch: 'https://youtube.com/watch?v=',
      short: 'https://youtu.be/',
    }),
  )(
    '$name',
    // 空の動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：直接入力と URL 内の動画 ID に 10 文字または 12 文字を指定し，長さの違いを拒否することを確認する．
  it.each(
    caseRows(cases.invalidLength, {
      directShort: 'abcdefghij',
      directLong: 'abcdefghijkl',
      watchShort: 'https://youtube.com/watch?v=abcdefghij',
      watchLong: 'https://youtube.com/watch?v=abcdefghijkl',
      shortUrlShort: 'https://youtu.be/abcdefghij',
      shortUrlLong: 'https://youtu.be/abcdefghijkl',
    }),
  )(
    '$name',
    // 11 文字ではない動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：直接入力と URL 内の動画 ID に許可されない記号を含め，不正な文字を拒否することを確認する．
  it.each(
    caseRows(cases.invalidCharacters, {
      direct: 'abcdefghij!',
      watch: 'https://youtube.com/watch?v=abcdefghij!',
      short: 'https://youtu.be/abcdefghij!',
    }),
  )(
    '$name',
    // 不正な文字を含む動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    ({ data }) => expectFailure(data),
  )

  // 異常：短縮 URL の動画 ID の後ろに余分なパスを付け，その URL を拒否することを確認する．
  it(caseTitle(cases.extraShortPath), () => {
    // 余分なパスを含む入力で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure(`https://youtu.be/${YTF.VIDEO_ID.DEFAULT}/extra`)
  })
})

describe('normalizeVideoId error classification', () => {
  // 異常：ホスト・URL 形式・動画 ID の不備を区別し，入力自体は公開用の説明に含めない．
  it.each(
    caseRows(cases.errorClassification, {
      invalidInput: ['private input', 'INPUT_INVALID_VIDEO', 2001] as const,
      protocol: ['ftp://youtu.be/abcdefghijk', 'INPUT_UNSUPPORTED_PROTOCOL', 2002] as const,
      host: [
        'https://private.example/watch?v=abcdefghijk',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      hostInUserInfo: [
        'https://youtube.com@private.example/watch?v=abcdefghijk',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      mobileHost: [
        'https://m.youtube.com/watch?v=abcdefghijk',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      shortsPath: [
        'https://youtube.com/shorts/abcdefghijk',
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
      missingVideoQuery: ['https://youtube.com/watch?t=30', 'INPUT_UNSUPPORTED_URL', 2004] as const,
      watchTrailingSlash: [
        'https://youtube.com/watch/?v=abcdefghijk',
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
      emptyVideoQuery: ['https://youtube.com/watch?v=', 'INPUT_INVALID_VIDEO_ID', 2005] as const,
      invalidShortId: [
        'https://youtu.be/private-invalid-id',
        'INPUT_INVALID_VIDEO_ID',
        2005,
      ] as const,
      shortTrailingSlash: [
        'https://youtu.be/abcdefghijk/',
        'INPUT_INVALID_VIDEO_ID',
        2005,
      ] as const,
    }),
  )('$name', ({ data: [video, name, code] }) => {
    const result = normalizeVideoId(video)

    expect(result).toMatchObject({ ok: false, error: { name, code, level: 'info' } })
    if (result.ok) throw new Error('Expected an invalid input')
    expect(result.error.message).not.toContain(video)
    expect(result.error.params).toEqual({})
  })
})

import { describe, expect, it } from 'vitest'
import { normalizeVideoId } from '../../../src/youtube/normalizeVideoId.ts'
import { YTF } from '../../fixtures/youtube.ts'
import { expectFailureResult } from '../../helpers/resultAssertions.ts'

const expectFailure = (video: string): void => {
  const result = normalizeVideoId(video)

  expectFailureResult(result)
}

describe('normalizeVideoId', () => {
  // success cases
  // 正常：有効な動画 ID を直接指定し，そのまま受け付けられることを確認する．
  it('returns the video ID for a valid video ID input', () => {
    const result = normalizeVideoId(YTF.VIDEO_ID.DEFAULT)

    // 成功し，入力した動画 ID がそのまま返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 正常：ハイフンやアンダースコアを含む動画 ID が，許可された文字として扱われることを確認する．
  it.each(['abc-defGhIJ', 'abc_defGhIJ', 'abc_def-GhI'])(
    'accepts video IDs containing "-" and "_": %s',
    (video) => {
      const result = normalizeVideoId(video)

      // 成功し，記号を含む動画 ID が変更されずに返ることを確認する．
      expect(result).toEqual({ ok: true, data: video })
    },
  )

  // 正常：通常 URL の対応ホストごとに，クエリから動画 ID を取得できることを確認する．
  it.each(['youtube.com', 'www.youtube.com'])(
    'returns the video ID for a watch URL on %s',
    (hostname) => {
      const result = normalizeVideoId(`https://${hostname}/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

      // 成功し，v パラメーターに指定した動画 ID が返ることを確認する．
      expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
    },
  )

  // 正常：短縮 URL の対応ホストごとに，パスから動画 ID を取得できることを確認する．
  it.each(['youtu.be', 'www.youtu.be'])(
    'returns the video ID for a shortened URL on %s',
    (hostname) => {
      const result = normalizeVideoId(`https://${hostname}/${YTF.VIDEO_ID.DEFAULT}`)

      // 成功し，短縮 URL のパスに指定した動画 ID が返ることを確認する．
      expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
    },
  )

  // 正常：HTTP と HTTPS の URL を指定し，どちらのプロトコルも受け付けることを確認する．
  it.each(['http', 'https'])('accepts the %s protocol', (protocol) => {
    const result = normalizeVideoId(`${protocol}://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

    // どちらのプロトコルでも成功し，同じ動画 ID が返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 準正常：再生時刻を含む URL で，追加クエリやその順序が動画 ID の取得に影響しないことを確認する．
  it.each([
    `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&t=90`,
    `https://youtube.com/watch?t=90&v=${YTF.VIDEO_ID.DEFAULT}`,
    `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}?t=90`,
  ])('ignores additional query parameters: %s', (video) => {
    const result = normalizeVideoId(video)

    // 成功し，追加クエリを含まない動画 ID だけが返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 準正常：URL にフラグメントを付けても，動画 ID の取得に影響しないことを確認する．
  it.each([
    `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}#t=90`,
    `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}#t=90`,
  ])('ignores URL fragments: %s', (video) => {
    const result = normalizeVideoId(video)

    // 成功し，フラグメントを含まない動画 ID だけが返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // failure cases
  // 異常：空文字列を指定し，動画を識別できない入力を拒否することを確認する．
  it('returns a failure result for an empty input', () => {
    // 失敗結果と，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure('')
  })

  // 異常：URL として解釈できない文字列を指定し，不正な入力を拒否することを確認する．
  it.each(['not-a-url', `youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`])(
    'returns a failure result for an invalid URL: %s',
    // URL の解析に失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：HTTP と HTTPS 以外の URL を指定し，未対応のプロトコルを拒否することを確認する．
  it.each([
    `ftp://youtu.be/${YTF.VIDEO_ID.DEFAULT}`,
    `ws://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
  ])(
    'returns a failure result for a non-HTTP(S) URL: %s',
    // 未対応のプロトコルで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：別サイトや紛らわしいホスト名を指定し，対応外のホストを拒否することを確認する．
  it.each([
    `https://example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    `https://youtube.com.example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
  ])(
    'returns a failure result for a non-YouTube host: %s',
    // 対応外のホストで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：YouTube の未対応パスを指定し，通常の動画 URL として受け付けないことを確認する．
  it.each([
    `https://youtube.com/${YTF.VIDEO_ID.DEFAULT}`,
    `https://youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}`,
    `https://youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}`,
  ])(
    'returns a failure result for an unsupported YouTube URL path: %s',
    // 未対応のパスで失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：通常 URL から v パラメーターを省き，動画 ID が指定されていない入力を拒否することを確認する．
  it('returns a failure result when a watch URL has no "v" parameter', () => {
    // 動画 ID を取得できず失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure('https://youtube.com/watch?t=90')
  })

  // 異常：通常 URL と短縮 URL の動画 ID を空にし，空の ID を拒否することを確認する．
  it.each(['https://youtube.com/watch?v=', 'https://youtu.be/'])(
    'returns a failure result when the video ID is empty: %s',
    // 空の動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：直接入力と URL 内の動画 ID に 10 文字または 12 文字を指定し，長さの違いを拒否することを確認する．
  it.each([
    'abcdefghij',
    'abcdefghijkl',
    'https://youtube.com/watch?v=abcdefghij',
    'https://youtube.com/watch?v=abcdefghijkl',
    'https://youtu.be/abcdefghij',
    'https://youtu.be/abcdefghijkl',
  ])(
    'returns a failure result for an ID with an invalid length: %s',
    // 11 文字ではない動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：直接入力と URL 内の動画 ID に許可されない記号を含め，不正な文字を拒否することを確認する．
  it.each([
    'abcdefghij!',
    'https://youtube.com/watch?v=abcdefghij!',
    'https://youtu.be/abcdefghij!',
  ])(
    'returns a failure result for an ID containing invalid characters: %s',
    // 不正な文字を含む動画 ID で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：短縮 URL の動画 ID の後ろに余分なパスを付け，その URL を拒否することを確認する．
  it('returns a failure result for a shortened URL with extra path segments', () => {
    // 余分なパスを含む入力で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure(`https://youtu.be/${YTF.VIDEO_ID.DEFAULT}/extra`)
  })
})

describe('normalizeVideoId error classification', () => {
  // 異常：ホスト・URL 形式・動画 ID の不備を区別し，入力自体は公開用の説明に含めない．
  it.each([
    ['private input', 'INPUT_INVALID_VIDEO', 2001],
    ['ftp://youtu.be/abcdefghijk', 'INPUT_UNSUPPORTED_PROTOCOL', 2002],
    ['https://private.example/watch?v=abcdefghijk', 'INPUT_UNSUPPORTED_HOST', 2003],
    ['https://youtube.com@private.example/watch?v=abcdefghijk', 'INPUT_UNSUPPORTED_HOST', 2003],
    ['https://m.youtube.com/watch?v=abcdefghijk', 'INPUT_UNSUPPORTED_HOST', 2003],
    ['https://youtube.com/shorts/abcdefghijk', 'INPUT_UNSUPPORTED_URL', 2004],
    ['https://youtube.com/watch?t=30', 'INPUT_UNSUPPORTED_URL', 2004],
    ['https://youtube.com/watch/?v=abcdefghijk', 'INPUT_UNSUPPORTED_URL', 2004],
    ['https://youtube.com/watch?v=', 'INPUT_INVALID_VIDEO_ID', 2005],
    ['https://youtu.be/private-invalid-id', 'INPUT_INVALID_VIDEO_ID', 2005],
    ['https://youtu.be/abcdefghijk/', 'INPUT_INVALID_VIDEO_ID', 2005],
  ])('classifies %s without publishing the input', (video, name, code) => {
    const result = normalizeVideoId(video)

    expect(result).toMatchObject({ ok: false, error: { name, code, level: 'info' } })
    if (result.ok) throw new Error('Expected an invalid input')
    expect(result.error.message).not.toContain(video)
    expect(result.error.params).toEqual({})
  })
})

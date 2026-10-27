import { describe, expect, it } from 'vitest'

import { normalizeVideoId } from '#src/youtube/normalizeVideoId'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { normalizeVideoIdSuite } from '#test/cases/unit/youtube/normalizeVideoId'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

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
      mobile: 'm.youtube.com',
      music: 'music.youtube.com',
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
      shorts: `https://youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}?t=90&v=abcdefghijk`,
      live: `https://m.youtube.com/live/${YTF.VIDEO_ID.DEFAULT}?t=90&v=abcdefghijk`,
      embed: `https://www.youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}?t=90&v=abcdefghijk`,
      legacy: `https://youtube.com/v/${YTF.VIDEO_ID.DEFAULT}?t=90&v=abcdefghijk`,
      nocookie: `https://www.youtube-nocookie.com/embed/${YTF.VIDEO_ID.DEFAULT}?t=90&v=abcdefghijk`,
      music: `https://music.youtube.com/watch?t=90&v=${YTF.VIDEO_ID.DEFAULT}`,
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
      shorts: `https://youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}#t=90`,
      live: `https://m.youtube.com/live/${YTF.VIDEO_ID.DEFAULT}#t=90`,
      embed: `https://www.youtube.com/embed/${YTF.VIDEO_ID.DEFAULT}#t=90`,
      legacy: `https://youtube.com/v/${YTF.VIDEO_ID.DEFAULT}#t=90`,
      nocookie: `https://www.youtube-nocookie.com/embed/${YTF.VIDEO_ID.DEFAULT}#t=90`,
      music: `https://music.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}#t=90`,
    }),
  )('$name', ({ data: video }) => {
    const result = normalizeVideoId(video)

    // 成功し，フラグメントを含まない動画 ID だけが返ることを確認する．
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 正常：対応するホストとパスの組合せを，HTTP・HTTPS の双方で検証する．
  it.each(
    caseRows(cases.pathHost, {
      bareShorts: ['youtube.com', 'shorts'] as const,
      wwwShorts: ['www.youtube.com', 'shorts'] as const,
      mobileShorts: ['m.youtube.com', 'shorts'] as const,
      bareLive: ['youtube.com', 'live'] as const,
      wwwLive: ['www.youtube.com', 'live'] as const,
      mobileLive: ['m.youtube.com', 'live'] as const,
      bareEmbed: ['youtube.com', 'embed'] as const,
      wwwEmbed: ['www.youtube.com', 'embed'] as const,
      mobileEmbed: ['m.youtube.com', 'embed'] as const,
      bareLegacy: ['youtube.com', 'v'] as const,
      wwwLegacy: ['www.youtube.com', 'v'] as const,
      mobileLegacy: ['m.youtube.com', 'v'] as const,
      nocookieBareEmbed: ['youtube-nocookie.com', 'embed'] as const,
      nocookieWwwEmbed: ['www.youtube-nocookie.com', 'embed'] as const,
    }),
  )('$name', ({ data: [hostname, path] }) => {
    for (const protocol of ['http', 'https']) {
      const video = `${protocol}://${hostname}/${path}/${YTF.VIDEO_ID.DEFAULT}`

      expect(normalizeVideoId(video), video).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
    }
  })

  // 準正常：watch の v が複数ある場合も，既存どおり最初の値だけを使用する．
  it(caseTitle(cases.firstVideoQuery), () => {
    const video = `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&v=invalid`

    expect(normalizeVideoId(video)).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // 準正常：予約語の拒否を embed パスだけに限定し，ID 自体の書式検証を維持する．
  it.each(
    caseRows(cases.reservedNameAsId, {
      directPlaylist: ['videoseries', 'videoseries'] as const,
      directLive: ['live_stream', 'live_stream'] as const,
      watchPlaylist: ['https://youtube.com/watch?v=videoseries', 'videoseries'] as const,
      shortLive: ['https://youtu.be/live_stream', 'live_stream'] as const,
    }),
  )('$name', ({ data: [video, videoId] }) => {
    expect(normalizeVideoId(video)).toEqual({ ok: true, data: videoId })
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

describe('normalizeVideoId URL boundaries', () => {
  // 異常：ホストごとの許可形式と完全一致しないパスを，ID の不正と区別する．
  it.each(
    caseRows(cases.unsupportedUrlFormat, {
      shortsMissingId: 'https://youtube.com/shorts/',
      liveMissingId: 'https://youtube.com/live/',
      embedMissingId: 'https://youtube.com/embed/',
      legacyMissingId: 'https://youtube.com/v/',
      shortsTrailingSlash: 'https://youtube.com/shorts/dQw4w9WgXcQ/',
      embedExtraPath: 'https://youtube.com/embed/dQw4w9WgXcQ/extra',
      lookalikePrefix: 'https://youtube.com/liveabcdefg',
      nestedWatch: 'https://youtube.com/prefix/watch?v=dQw4w9WgXcQ',
      watchSuffix: 'https://youtube.com/watch_popup?v=dQw4w9WgXcQ',
      musicShorts: 'https://music.youtube.com/shorts/dQw4w9WgXcQ',
      musicLive: 'https://music.youtube.com/live/dQw4w9WgXcQ',
      musicEmbed: 'https://music.youtube.com/embed/dQw4w9WgXcQ',
      musicLegacy: 'https://music.youtube.com/v/dQw4w9WgXcQ',
      musicWatchTrailingSlash: 'https://music.youtube.com/watch/?v=dQw4w9WgXcQ',
      nocookieWatch: 'https://youtube-nocookie.com/watch?v=dQw4w9WgXcQ',
      nocookieShorts: 'https://www.youtube-nocookie.com/shorts/dQw4w9WgXcQ',
      nocookieLive: 'https://youtube-nocookie.com/live/dQw4w9WgXcQ',
      nocookieLegacy: 'https://www.youtube-nocookie.com/v/dQw4w9WgXcQ',
      clip: 'https://youtube.com/clip/UgkxExampleClip',
      playlist: 'https://youtube.com/playlist?list=PLexample',
      attribution: 'https://youtube.com/attribution_link?u=%2Fwatch%3Fv%3DdQw4w9WgXcQ',
      redirect:
        'https://youtube.com/redirect?q=https%3A%2F%2Fyoutube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ',
    }),
  )('$name', ({ data: video }) => {
    expect(normalizeVideoId(video)).toMatchObject({
      ok: false,
      error: { name: 'INPUT_UNSUPPORTED_URL', code: 2004, level: 'info' },
    })
  })

  // 異常：対応パスから得た不正な ID を，別の v クエリや独自デコードで救済しない．
  it.each(
    caseRows(cases.invalidPathVideoId, {
      shortsShortId: 'https://youtube.com/shorts/abc',
      liveLongId: 'https://m.youtube.com/live/abcdefghijkl',
      embedCharacters: 'https://youtube.com/embed/abcdefghij!',
      legacyShortId: 'https://youtube.com/v/abc',
      encodedId: 'https://youtube.com/embed/%64Qw4w9WgXcQ',
      nocookieShortId: 'https://www.youtube-nocookie.com/embed/abc',
      mixedShortsWatch: 'https://youtube.com/shorts/watch?v=dQw4w9WgXcQ',
      mixedLiveWatch: 'https://youtube.com/live/watch?v=dQw4w9WgXcQ',
      mixedEmbedWatch: 'https://youtube.com/embed/watch?v=dQw4w9WgXcQ',
    }),
  )('$name', ({ data: video }) => {
    expect(normalizeVideoId(video)).toMatchObject({
      ok: false,
      error: { name: 'INPUT_INVALID_VIDEO_ID', code: 2005, level: 'info' },
    })
  })

  // 異常：11 文字の予約語でも，動画を直接指定しない embed 形式は全対応ホストで拒否する．
  it.each(
    caseRows(cases.reservedEmbedPath, {
      playlist: 'videoseries?list=PLexample',
      channelLive: 'live_stream?channel=UCexample',
    }),
  )('$name', ({ data: path }) => {
    for (const hostname of [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtube-nocookie.com',
      'www.youtube-nocookie.com',
    ]) {
      const video = `https://${hostname}/embed/${path}`

      expect(normalizeVideoId(video), video).toMatchObject({
        ok: false,
        error: { name: 'INPUT_UNSUPPORTED_URL', code: 2004, level: 'info' },
      })
    }
  })
})

describe('normalizeVideoId error classification', () => {
  // 異常：ホスト・URL 形式・動画 ID の不備を区別し，入力自体は公開用の説明に含めない．
  it.each(
    caseRows(cases.errorClassification, {
      invalidInput: ['private input', 'INPUT_INVALID_VIDEO', 2001] as const,
      plainIdWhitespace: [' dQw4w9WgXcQ ', 'INPUT_INVALID_VIDEO', 2001] as const,
      unlistedSubdomain: [
        'https://studio.youtube.com/watch?v=dQw4w9WgXcQ',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      musicLookalikeHost: [
        'https://music.youtube.com.example.com/watch?v=dQw4w9WgXcQ',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      nocookieLookalikeHost: [
        'https://youtube-nocookie.com.example.com/embed/dQw4w9WgXcQ',
        'INPUT_UNSUPPORTED_HOST',
        2003,
      ] as const,
      emptyFirstVideoQuery: [
        'https://youtube.com/watch?v=&v=dQw4w9WgXcQ',
        'INPUT_INVALID_VIDEO_ID',
        2005,
      ] as const,
      musicMissingQuery: [
        'https://music.youtube.com/watch?t=90',
        'INPUT_UNSUPPORTED_URL',
        2004,
      ] as const,
      musicEmptyQuery: [
        'https://music.youtube.com/watch?v=',
        'INPUT_INVALID_VIDEO_ID',
        2005,
      ] as const,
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
    if (result.ok) {
      throw new Error('Expected an invalid input')
    }
    expect(result.error.message).not.toContain(video)
    expect(result.error.params).toEqual({})
  })
})

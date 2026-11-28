import { describe, expect, it } from 'vitest'

import { normalizeVideoId } from '#src/videoId'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { normalizeVideoIdSuite } from '#test/cases/unit/normalizeVideoId'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = normalizeVideoIdSuite.cases

/**
 * Checks that normalization rejects the supplied video reference.
 *
 * @param video - Candidate ID or URL to reject.
 * @returns No value.
 * @throws An assertion error if the result succeeds.
 */
const expectFailure = (video: string): void => {
  const result = normalizeVideoId(video)

  expectFailureResult(result)
}

describe('normalizeVideoId', () => {
  // success cases
  // Accept a valid video ID supplied directly.
  it(caseTitle(cases.directVideoId), () => {
    const result = normalizeVideoId(YTF.VIDEO_ID.DEFAULT)

    // Return the input video ID unchanged.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Accept hyphens and underscores in video IDs.
  it.each(
    caseRows(cases.allowedPunctuation, {
      hyphen: 'abc-defGhIJ',
      underscore: 'abc_defGhIJ',
      both: 'abc_def-GhI',
    }),
  )('$name', ({ data: video }) => {
    const result = normalizeVideoId(video)

    // Preserve the punctuation in the returned video ID.
    expect(result).toEqual({ ok: true, data: video })
  })

  // Extract the query's video ID on each supported regular URL host.
  it.each(
    caseRows(cases.watchHost, {
      bare: 'youtube.com',
      www: 'www.youtube.com',
      mobile: 'm.youtube.com',
      music: 'music.youtube.com',
    }),
  )('$name', ({ data: hostname }) => {
    const result = normalizeVideoId(`https://${hostname}/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

    // Return the video ID from the v parameter.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Extract the video ID from the path on each supported short URL host.
  it.each(
    caseRows(cases.shortHost, {
      bare: 'youtu.be',
      www: 'www.youtu.be',
    }),
  )('$name', ({ data: hostname }) => {
    const result = normalizeVideoId(`https://${hostname}/${YTF.VIDEO_ID.DEFAULT}`)

    // Return the ID given in the short URL path.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Accept video URLs using either HTTP or HTTPS.
  it.each(
    caseRows(cases.webProtocol, {
      http: 'http',
      https: 'https',
    }),
  )('$name', ({ data: protocol }) => {
    const result = normalizeVideoId(`${protocol}://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`)

    // Return the same ID for either supported protocol.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Include playback times to check that extra parameters and their order do not affect extraction.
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

    // Return just the video ID without additional query parameters.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Append a fragment to check that it does not affect extraction.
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

    // Return the video ID without the fragment.
    expect(result).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Check each supported combination of host and path under HTTP and HTTPS.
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

  // For repeated v parameters on watch URLs, retain the first value.
  it(caseTitle(cases.firstVideoQuery), () => {
    const video = `https://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}&v=invalid`

    expect(normalizeVideoId(video)).toEqual({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  })

  // Reject reserved words specifically on embed paths and preserve the normal ID syntax rules.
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
  // Reject an empty string because it cannot identify a video.
  it(caseTitle(cases.emptyInput), () => {
    // Return a failure with a non-blank error message.
    expectFailure('')
  })

  // Reject a string that cannot be parsed as a URL.
  it.each(
    caseRows(cases.invalidUrl, {
      malformed: 'not-a-url',
      missingProtocol: `youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // Expect URL parsing failure with a non-blank message.
    ({ data }) => expectFailure(data),
  )

  // Reject protocols other than HTTP and HTTPS.
  it.each(
    caseRows(cases.unsupportedProtocol, {
      ftp: `ftp://youtu.be/${YTF.VIDEO_ID.DEFAULT}`,
      webSocket: `ws://youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // Return a non-blank error message for the unsupported protocol.
    ({ data }) => expectFailure(data),
  )

  // Reject unrelated sites and lookalike hostnames.
  it.each(
    caseRows(cases.unsupportedHost, {
      unrelated: `https://example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      lookalike: `https://youtube.com.example.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // Return a non-blank error message for the unsupported host.
    ({ data }) => expectFailure(data),
  )

  // Reject a YouTube path outside the supported video URL forms.
  it.each(
    caseRows(cases.unsupportedPath, {
      idAsPath: `https://youtube.com/${YTF.VIDEO_ID.DEFAULT}`,
    }),
  )(
    '$name',
    // Return a non-blank error message for the unsupported path.
    ({ data }) => expectFailure(data),
  )

  // Reject a regular video URL without the required v parameter.
  it(caseTitle(cases.missingVideoQuery), () => {
    // Return a non-blank error message when no video ID can be extracted.
    expectFailure('https://youtube.com/watch?t=90')
  })

  // Reject empty IDs in regular and short URLs.
  it.each(
    caseRows(cases.emptyVideoId, {
      watch: 'https://youtube.com/watch?v=',
      short: 'https://youtu.be/',
    }),
  )(
    '$name',
    // Return a non-blank error message for the empty ID.
    ({ data }) => expectFailure(data),
  )

  // Reject 10- and 12-character IDs supplied directly or inside a URL.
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
    // Return a non-blank error message for IDs whose length differs from 11.
    ({ data }) => expectFailure(data),
  )

  // Reject disallowed symbols in direct IDs and IDs embedded in URLs.
  it.each(
    caseRows(cases.invalidCharacters, {
      direct: 'abcdefghij!',
      watch: 'https://youtube.com/watch?v=abcdefghij!',
      short: 'https://youtu.be/abcdefghij!',
    }),
  )(
    '$name',
    // Return a non-blank error message for an invalid ID character.
    ({ data }) => expectFailure(data),
  )

  // Reject a short URL with extra path segments after the video ID.
  it(caseTitle(cases.extraShortPath), () => {
    // Return a non-blank error message for the extra path.
    expectFailure(`https://youtu.be/${YTF.VIDEO_ID.DEFAULT}/extra`)
  })
})

describe('normalizeVideoId URL boundaries', () => {
  // Distinguish an unsupported host-specific path from an invalid ID.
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

  // Reject an invalid ID extracted from a supported path without substituting a v query or decoding it again.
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

  // Reject embed forms that identify no video on all supported hosts, even for an 11-character reserved word.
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
  // Distinguish host, URL format and ID errors while keeping the input out of public messages.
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

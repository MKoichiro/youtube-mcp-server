import { describe, expect, it } from 'vitest'

import { normalizeChannelReference } from '#src/channelReference'
import { caseRows } from '#test/cases/helpers'
import { normalizeChannelReferenceSuite } from '#test/cases/unit/normalizeChannelReference'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = normalizeChannelReferenceSuite.cases
const id = 'UC01234567890123456789_-'
const handle = '@日本語'

describe('normalizeChannelReference', () => {
  it.each(
    caseRows(cases.id, {
      direct: id,
      home: `https://www.youtube.com/channel/${id}`,
      playlists: `youtube.com/channel/${id}/playlists/`,
      videos: `HTTPS://WWW.YOUTUBE.COM:443/channel/${id}/videos`,
      shorts: `https://youtube.com/channel/${id}/shorts?channel=other#section`,
      streams: `www.youtube.com/channel/%55${id.slice(1)}/streams`,
    }),
  )('$name', ({ data }) => {
    expect(normalizeChannelReference(data)).toEqual({
      ok: true,
      data: { kind: 'id', channelId: id },
    })
  })

  it.each(
    caseRows(cases.handle, {
      direct: { input: handle, expected: handle },
      ascii: { input: '@YouTubeCreators', expected: '@YouTubeCreators' },
      home: { input: `https://www.youtube.com/${handle}/`, expected: handle },
      playlists: {
        input: `youtube.com/@${encodeURIComponent(handle.slice(1))}/playlists`,
        expected: handle,
      },
      videos: { input: `www.youtube.com/${handle}/videos`, expected: handle },
      shorts: {
        input: `https://youtube.com/${encodeURIComponent(handle)}/shorts/`,
        expected: handle,
      },
      streams: {
        input: `https://youtube.com/${handle}/streams?watch=other#section`,
        expected: handle,
      },
    }),
  )('$name', ({ data }) => {
    expect(normalizeChannelReference(data.input)).toEqual({
      ok: true,
      data: { kind: 'handle', handle: data.expected },
    })
  })

  it.each(
    caseRows(cases.invalid, {
      empty: '',
      name: 'YouTube Creators',
      shortId: id.slice(0, -1),
      longId: `${id}0`,
      idPrefix: `uc${id.slice(2)}`,
      idCharacters: `${id.slice(0, -1)}字`,
      emptyHandle: '@',
      handleSpace: '@a b',
      handleControl: '@a\u007fb',
      invalidUnicode: '@a\ud800',
      rawEscape: '@%41',
      handleSlash: '@channel/videos',
      handleBackslash: '@a\\b',
      queryInHandle: '@a?b',
      fragmentInHandle: '@a#b',
      http: 'http://youtube.com/@channel',
      otherHost: 'https://youtube.com.example.org/@channel',
      credentials: 'https://user@youtube.com/@channel',
      port: 'https://youtube.com:444/@channel',
      noScheme: '//youtube.com/@channel',
      missingSchemeSlash: 'https:/youtube.com/@channel',
      urlBackslash: 'https://youtube.com\\@channel',
      video: 'youtube.com/shorts/video',
      unsupportedTab: 'youtube.com/@channel/about',
      extraSegment: 'youtube.com/@channel/videos/extra',
      emptySegment: 'youtube.com/@channel//videos',
      dotSegment: 'youtube.com/other/../@channel',
      idOnHandlePath: `youtube.com/${id}`,
      handleOnIdPath: 'youtube.com/channel/@channel',
      idInQuery: `youtube.com/?channel=${id}`,
      escapedTab: 'youtube.com/@channel/video%73',
      badEscape: 'youtube.com/@a%',
      badUtf: 'youtube.com/@a%FF',
      decodedSlash: 'youtube.com/@a%2Fb',
      decodedBackslash: 'youtube.com/@a%5Cb',
      decodedControl: 'youtube.com/@a%00b',
      decodedSpace: 'youtube.com/@a%20b',
      doubleEscape: 'youtube.com/@a%252Fb',
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(normalizeChannelReference(data))
    expect(error.name).toBe('INPUT_INVALID_CHANNEL_REFERENCE')
    expect(error.code).toBe(2009)
  })
})

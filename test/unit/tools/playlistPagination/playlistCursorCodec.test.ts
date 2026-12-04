import { assert, describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import {
  decodePlaylistCursor,
  encodePlaylistCursor,
  type PlaylistCursorPayload,
} from '#src/tools/playlistPagination/playlistCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { playlistCursorCodecSuite } from '#test/cases/unit/tools/playlistPagination/playlistCursorCodec'

const cases = playlistCursorCodecSuite.cases
const playlists = {
  version: 1,
  channelId: 'UC123',
  pageSize: 3,
  pageToken: 'next-page',
  tool: 'list-my-playlists',
} as const
const items = { ...playlists, tool: 'list-playlist-items', playlistId: 'PL123' } as const
const liked = { ...playlists, tool: 'list-my-liked-videos', playlistId: 'LL123' } as const

const publicChannel = {
  version: 1,
  channelId: null,
  pageSize: 20,
  pageToken: 'from-youtube',
  tool: 'list-channel-playlists',
  targetChannelId: 'UCabcdefghijklmnopqrstuv',
} as const

// Fixed outputs of encodePlaylistCursor from the v1.1.0 tag (818a65d).
const releasedCursors = {
  playlists:
    'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOiJVQzEyMyIsInBhZ2VTaXplIjozLCJwYWdlVG9rZW4iOiJuZXh0LXBhZ2UiLCJ0b29sIjoibGlzdC1teS1wbGF5bGlzdHMifQ',
  items:
    'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOiJVQzEyMyIsInBhZ2VTaXplIjozLCJwYWdlVG9rZW4iOiJuZXh0LXBhZ2UiLCJ0b29sIjoibGlzdC1wbGF5bGlzdC1pdGVtcyIsInBsYXlsaXN0SWQiOiJQTDEyMyJ9',
  apiKeyItems:
    'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOm51bGwsInBhZ2VTaXplIjozLCJwYWdlVG9rZW4iOiJuZXh0LXBhZ2UiLCJ0b29sIjoibGlzdC1wbGF5bGlzdC1pdGVtcyIsInBsYXlsaXN0SWQiOiJQTDEyMyJ9',
  liked:
    'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOiJVQzEyMyIsInBhZ2VTaXplIjozLCJwYWdlVG9rZW4iOiJuZXh0LXBhZ2UiLCJ0b29sIjoibGlzdC1teS1saWtlZC12aWRlb3MiLCJwbGF5bGlzdElkIjoiTEwxMjMifQ',
} as const

// Build malformed representations independently of the production encoder.
const commonJson = '{"version":1,"channelId":"UC123","pageSize":3,"pageToken":"next-page",'
const playlistsJson = commonJson + '"tool":"list-my-playlists"}'
/**
 * Encodes test input without validating its contents.
 *
 * @param text - Text or bytes to encode.
 * @returns The base64url representation without padding.
 */
const base64url = (text: string | Buffer): string => Buffer.from(text).toString('base64url')

/**
 * Verify encode validates invalid runtime values from internal callers.
 *
 * @param value - Untyped candidate cursor fields.
 * @returns No value.
 * @throws Fails if encoding accepts the value or decoding produces a payload.
 */
const expectInvalidPayload = (value: unknown): void => {
  expect(() => encodePlaylistCursor(value as PlaylistCursorPayload)).toThrow(ZodError)
  expect(decodePlaylistCursor(base64url(JSON.stringify(value)))).toBeNull()
}

describe('playlistCursorCodec', () => {
  it.each(
    caseRows(cases.examples, {
      playlists: { payload: playlists, cursor: releasedCursors.playlists },
      items: { payload: items, cursor: releasedCursors.items },
      apiKeyItems: { payload: { ...items, channelId: null }, cursor: releasedCursors.apiKeyItems },
      liked: { payload: liked, cursor: releasedCursors.liked },
    }),
  )('$name', ({ data }) => {
    expect(encodePlaylistCursor(data.payload)).toBe(data.cursor)
    expect(data.cursor).toMatch(/^[A-Za-z0-9_-]+$/)
    const restored = decodePlaylistCursor(data.cursor)
    assert.isNotNull(restored)
    expect(restored).toStrictEqual(data.payload)
    expect(encodePlaylistCursor(restored)).toBe(data.cursor)
  })

  it(caseTitle(cases.publicChannel), () => {
    const canonicalJson =
      '{"version":1,"channelId":null,"pageSize":20,"pageToken":"from-youtube",' +
      '"tool":"list-channel-playlists","targetChannelId":"UCabcdefghijklmnopqrstuv"}'
    const cursor = base64url(canonicalJson)
    const { targetChannelId, ...otherFields } = publicChannel
    const reordered = { targetChannelId, ...otherFields }
    expect(encodePlaylistCursor(reordered)).toBe(cursor)
    expect(decodePlaylistCursor(cursor)).toStrictEqual(publicChannel)
    expect(decodePlaylistCursor(base64url(JSON.stringify(reordered)))).toBeNull()
  })

  it.each(
    caseRows(cases.validValues, {
      minimum: { ...playlists, channelId: 'A', pageSize: 1 },
      maximum: { ...items, pageSize: 50, playlistId: 'PL_12-3' },
      token: { ...items, pageToken: ' +/日本語=\n' },
      longToken: { ...playlists, pageToken: 'x'.repeat(1_024) },
      publicTarget: { ...publicChannel, targetChannelId: 'UC' + '_-'.repeat(11) },
    }),
  )('$name', ({ data }) => {
    expect(decodePlaylistCursor(encodePlaylistCursor(data))).toStrictEqual(data)
  })

  it(caseTitle(cases.independent), () => {
    const first = decodePlaylistCursor(releasedCursors.items)
    expect(first).toStrictEqual(items)
    if (first === null) {
      throw new Error('Expected a valid cursor')
    }
    first.pageToken = 'consumed'
    expect(decodePlaylistCursor(releasedCursors.items)).toStrictEqual(items)
  })

  it(caseTitle(cases.stableOrder), () => {
    const reordered = {
      tool: playlists.tool,
      channelId: playlists.channelId,
      pageToken: playlists.pageToken,
      pageSize: playlists.pageSize,
      version: playlists.version,
    }
    expect(encodePlaylistCursor(reordered)).toBe(releasedCursors.playlists)
  })

  it.each(
    caseRows(cases.missing, {
      version: 'version',
      channelId: 'channelId',
      pageSize: 'pageSize',
      pageToken: 'pageToken',
      tool: 'tool',
      playlistId: 'playlistId',
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload(Object.fromEntries(Object.entries(items).filter(([key]) => key !== data)))
  })

  it.each(
    caseRows(cases.invalidPayload, {
      nullRoot: null,
      array: [],
      version: { ...playlists, version: 2 },
      stringVersion: { ...playlists, version: '1' },
      tool: { ...playlists, tool: 'other' },
      emptyChannel: { ...playlists, channelId: '' },
      spaceChannel: { ...playlists, channelId: 'UC 123' },
      channelType: { ...playlists, channelId: 123 },
      nullOwnedChannel: { ...playlists, channelId: null },
      undefinedItemsChannel: { ...items, channelId: undefined },
      missingLikedChannel: Object.fromEntries(
        Object.entries(liked).filter(([key]) => key !== 'channelId'),
      ),
      missingLikedPlaylist: { ...playlists, tool: liked.tool },
      nullLikedChannel: { ...liked, channelId: null },
      nullLikedPlaylist: { ...liked, playlistId: null },
      spaceLikedChannel: { ...liked, channelId: 'UC 123' },
      invalidLikedPlaylist: { ...liked, playlistId: 'LL/123' },
      extraLikedField: { ...liked, extra: true },
      missingPublicTarget: { ...publicChannel, targetChannelId: undefined },
      missingPublicAuth: { ...publicChannel, channelId: undefined },
      publicWithOAuth: { ...publicChannel, channelId: publicChannel.targetChannelId },
      nullPublicTarget: { ...publicChannel, targetChannelId: null },
      shortPublicTarget: { ...publicChannel, targetChannelId: 'UC123' },
      handlePublicTarget: { ...publicChannel, targetChannelId: '@channel' },
      malformedPublicTarget: { ...publicChannel, targetChannelId: 'UC' + 'a'.repeat(21) + '/' },
      playlistOnPublic: { ...publicChannel, playlistId: 'PL123' },
      targetOnOwned: { ...playlists, targetChannelId: publicChannel.targetChannelId },
      targetOnItems: { ...items, channelId: null, targetChannelId: publicChannel.targetChannelId },
      targetOnLiked: { ...liked, targetChannelId: publicChannel.targetChannelId },
      zero: { ...playlists, pageSize: 0 },
      large: { ...playlists, pageSize: 51 },
      fraction: { ...playlists, pageSize: 1.5 },
      stringSize: { ...playlists, pageSize: '3' },
      emptyToken: { ...playlists, pageToken: '' },
      numericToken: { ...playlists, pageToken: 42 },
      extra: { ...items, extra: true },
      unexpectedPlaylist: { ...playlists, playlistId: 'PL123' },
      emptyPlaylist: { ...items, playlistId: '' },
      playlistUrl: { ...items, playlistId: 'https://www.youtube.com/playlist?list=PL123' },
      playlistType: { ...items, playlistId: 123 },
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload(data)
  })

  const invalidBytes = Buffer.from(playlistsJson, 'utf8')
  invalidBytes[invalidBytes.indexOf('next-page')] = 0xff
  it.each(
    caseRows(cases.invalidText, {
      empty: '',
      alphabet: '/' + releasedCursors.playlists,
      padding: releasedCursors.playlists + '==',
      // Replacing the final Q with R preserves the decoded bytes but leaves the unused bits nonzero.
      tailBits: releasedCursors.playlists.slice(0, -1) + 'R',
      newline: releasedCursors.playlists + '\n',
      truncated: base64url(playlistsJson.slice(0, -1)),
      reordered: base64url('{"tool":"list-my-playlists",' + commonJson.slice(1, -1) + '}'),
      spaced: base64url(' ' + playlistsJson),
      duplicate: base64url(playlistsJson.replace('{"version":1', '{"version":2,"version":1')),
      invalidUtf8: base64url(invalidBytes),
    }),
  )('$name', ({ data }) => {
    expect(decodePlaylistCursor(data)).toBeNull()
  })
})

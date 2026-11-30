import { describe, expect, it } from 'vitest'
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

// Build the expected representation from known JSON independently of the production encoder.
const commonJson = '{"version":1,"channelId":"UC123","pageSize":3,"pageToken":"next-page",'
const playlistsJson = commonJson + '"tool":"list-my-playlists"}'
const itemsJson = commonJson + '"tool":"list-playlist-items","playlistId":"PL123"}'
const likedJson = commonJson + '"tool":"list-my-liked-videos","playlistId":"LL123"}'
const apiKeyItemsJson =
  '{"version":1,"channelId":null,"pageSize":3,"pageToken":"next-page",' +
  '"tool":"list-playlist-items","playlistId":"PL123"}'
/**
 * Encodes test input without validating its contents.
 *
 * @param text - Text or bytes to encode.
 * @returns The base64url representation without padding.
 */
const base64url = (text: string | Buffer): string => Buffer.from(text).toString('base64url')
const playlistsCursor = base64url(playlistsJson)
const itemsCursor = base64url(itemsJson)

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
      playlists: { payload: playlists, cursor: playlistsCursor },
      items: { payload: items, cursor: itemsCursor },
      apiKeyItems: { payload: { ...items, channelId: null }, cursor: base64url(apiKeyItemsJson) },
      liked: { payload: liked, cursor: base64url(likedJson) },
    }),
  )('$name', ({ data }) => {
    expect(encodePlaylistCursor(data.payload)).toBe(data.cursor)
    expect(data.cursor).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodePlaylistCursor(data.cursor)).toStrictEqual(data.payload)
  })

  it.each(
    caseRows(cases.validValues, {
      minimum: { ...playlists, channelId: 'A', pageSize: 1 },
      maximum: { ...items, pageSize: 50, playlistId: 'PL_12-3' },
      token: { ...items, pageToken: ' +/日本語=\n' },
      longToken: { ...playlists, pageToken: 'x'.repeat(1_024) },
    }),
  )('$name', ({ data }) => {
    expect(decodePlaylistCursor(encodePlaylistCursor(data))).toStrictEqual(data)
  })

  it(caseTitle(cases.independent), () => {
    const first = decodePlaylistCursor(itemsCursor)
    expect(first).toStrictEqual(items)
    if (first === null) {
      throw new Error('Expected a valid cursor')
    }
    first.pageToken = 'consumed'
    expect(decodePlaylistCursor(itemsCursor)).toStrictEqual(items)
  })

  it(caseTitle(cases.stableOrder), () => {
    const reordered = {
      tool: playlists.tool,
      channelId: playlists.channelId,
      pageToken: playlists.pageToken,
      pageSize: playlists.pageSize,
      version: playlists.version,
    }
    expect(encodePlaylistCursor(reordered)).toBe(playlistsCursor)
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
      alphabet: '/' + playlistsCursor,
      padding: playlistsCursor + '==',
      // Replacing the final Q with R preserves the decoded bytes but leaves the unused bits nonzero.
      tailBits: playlistsCursor.slice(0, -1) + 'R',
      newline: playlistsCursor + '\n',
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

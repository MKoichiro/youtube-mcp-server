import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import {
  decodePlaylistCursor,
  encodePlaylistCursor,
} from '#src/tools/playlistPagination/playlistCursorCodec'
import {
  decodeSearchCursor,
  encodeSearchCursor,
  type SearchCursorPayload,
} from '#src/tools/searchYoutube/searchCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { searchCursorCodecSuite } from '#test/cases/unit/tools/searchYoutube/searchCursorCodec'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = searchCursorCodecSuite.cases
const channelId = 'UC' + '_-'.repeat(11)
const page = {
  version: 1,
  tool: 'search-youtube',
  conditions: { type: ['video'] },
  pageSize: 1,
  pageToken: 'next',
} satisfies SearchCursorPayload

/**
 * Encodes test data independently of the search cursor schema.
 *
 * @param value - JSON text or raw bytes to place in a cursor.
 * @returns The base64url representation without padding.
 */
const base64url = (value: string | Buffer): string => Buffer.from(value).toString('base64url')

/**
 * Checks both internal validation and the error returned to a client.
 *
 * @param payload - Invalid fields supplied directly and as encoded JSON.
 * @returns No value.
 * @throws If the encoder accepts the payload or the decoder fails to return error 2015.
 */
const expectInvalidPayload = (payload: unknown): void => {
  expect(() => encodeSearchCursor(payload as SearchCursorPayload)).toThrow(ZodError)
  const result = decodeSearchCursor(base64url(JSON.stringify(payload)))
  expect(expectFailureResult(result).code).toBe(2015)
}

describe('searchCursorCodec', () => {
  it.each(
    caseRows(cases.valid, {
      minimum: page,
      mixed: {
        ...page,
        conditions: { type: ['playlist', 'video', 'channel'], q: '京都 | 散歩 -雨', order: 'date' },
        pageSize: 50,
        pageToken: ' +/次=\n',
      },
      video: {
        ...page,
        conditions: {
          type: ['video'],
          channelId,
          videoCaption: 'closedCaption',
          location: '34.9858,135.7588',
          locationRadius: '5km',
          publishedAfter: '2026-10-01T00:00:00+09:00',
          regionCode: 'JP',
        },
      },
      channel: { ...page, conditions: { type: ['channel'], channelType: 'show' } },
    } satisfies Record<string, SearchCursorPayload>),
  )('$name', ({ data }) => {
    const cursor = encodeSearchCursor(data)
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))).toStrictEqual(data)
    expect(decodeSearchCursor(cursor)).toStrictEqual({ ok: true, data })
  })

  it(caseTitle(cases.otherTool), () => {
    const playlistCursor = encodePlaylistCursor({
      version: 1,
      tool: 'list-channel-playlists',
      channelId: null,
      targetChannelId: channelId,
      pageSize: 1,
      pageToken: 'next',
    })
    expect(expectFailureResult(decodeSearchCursor(playlistCursor)).code).toBe(2015)
    expect(decodePlaylistCursor(encodeSearchCursor(page))).toBeNull()
  })

  it.each(
    caseRows(cases.invalidPayload, {
      nullRoot: null,
      version: { ...page, version: 2 },
      tool: { ...page, tool: 'list-channel-playlists' },
      missingConditions: { ...page, conditions: undefined },
      missingSize: { ...page, pageSize: undefined },
      zero: { ...page, pageSize: 0 },
      overLimit: { ...page, pageSize: 51 },
      fraction: { ...page, pageSize: 1.5 },
      stringSize: { ...page, pageSize: '1' },
      missingToken: { ...page, pageToken: undefined },
      emptyToken: { ...page, pageToken: '' },
      numericToken: { ...page, pageToken: 1 },
      unknown: { ...page, key: 'unexpected' },
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload(data)
  })

  it.each(
    caseRows(cases.invalidConditions, {
      missingType: { q: '京都' },
      emptyType: { type: [] },
      scalarType: { type: 'video' },
      unknownType: { type: ['other'] },
      duplicate: { type: ['video', 'video'] },
      blank: { type: ['video'], q: ' \t　' },
      nullQuery: { type: ['video'], q: null },
      shortId: { type: ['video'], channelId: 'UC123' },
      handle: { type: ['video'], channelId: '@channel' },
      wrongOrder: { type: ['video'], order: 'popular' },
      numericRadius: { type: ['video'], locationRadius: 5 },
      mixed: { type: ['video', 'playlist'], videoCaption: 'closedCaption' },
      channelOnly: { type: ['video'], channelType: 'show' },
      videoOnly: { type: ['channel'], videoDuration: 'any' },
      conflicting: { type: ['channel'], channelType: 'show', eventType: 'live' },
      unknown: { type: ['video'], forMine: true },
      unresolved: { type: ['video'], channel: '@channel' },
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload({ ...page, conditions: data })
  })

  const json = JSON.stringify(page)
  const canonical = base64url(json)
  const { pageToken, ...rest } = page
  const reordered = { pageToken, ...rest }
  const invalidBytes = Buffer.from(json)
  invalidBytes[invalidBytes.indexOf('next')] = 0xff

  it(caseTitle(cases.stableOrder), () => {
    expect(encodeSearchCursor(reordered)).toBe(canonical)
    expect(decodeSearchCursor(canonical)).toStrictEqual({ ok: true, data: page })
  })

  it.each(
    caseRows(cases.wire, {
      empty: '',
      alphabet: canonical + '/',
      padding: canonical + '=',
      // Replacing the final 0 with 1 sets an unused bit without changing the decoded bytes.
      tailBits: canonical.slice(0, -1) + '1',
      newline: canonical + '\n',
      invalidJson: base64url(json.slice(0, -1)),
      jsonSpace: base64url(' ' + json),
      duplicate: base64url(json.replace('"version":1', '"version":2,"version":1')),
      reordered: base64url(JSON.stringify(reordered)),
      invalidUtf8: base64url(invalidBytes),
    }),
  )('$name', ({ data }) => {
    expect(expectFailureResult(decodeSearchCursor(data)).code).toBe(2015)
  })
})

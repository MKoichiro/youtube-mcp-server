import { describe, expect, it, vi } from 'vitest'

import { parseChannelPlaylistRow } from '#src/youtubeDataApi/playlists/parseChannelPlaylistRow'
import { caseRows } from '#test/cases/helpers'
import { parseChannelPlaylistRowSuite } from '#test/cases/unit/youtubeDataApi/playlists/parseChannelPlaylistRow'

const cases = parseChannelPlaylistRowSuite.cases
const status = { privacyStatus: 'public' }
const valid = { id: 'PLstudy-1_A', snippet: { title: '入門編' }, contentDetails: { itemCount: 3 } }
const playlist = { playlistId: valid.id, title: '入門編', itemCount: 3 }
const unavailable = { playlistId: null, title: null, itemCount: null }

describe('parseChannelPlaylistRow', () => {
  it.each(
    caseRows(cases.visible, {
      complete: { fields: { ...valid, extra: 'extra metadata' }, expected: playlist },
      empty: {
        fields: { id: valid.id, snippet: { title: '' }, contentDetails: { itemCount: 0 } },
        expected: { playlistId: valid.id, title: '', itemCount: 0 },
      },
      omitted: { fields: {}, expected: unavailable },
      nullFields: {
        fields: { id: null, snippet: { title: null }, contentDetails: { itemCount: null } },
        expected: unavailable,
      },
    }),
  )('$name', ({ data: { fields, expected } }) => {
    expect(parseChannelPlaylistRow({ status, ...fields })).toStrictEqual({
      kind: 'public',
      playlist: expected,
    })
  })

  it.each(
    caseRows(cases.malformed, {
      emptyId: { fields: { id: '' }, key: 'playlistId' },
      invalidId: { fields: { id: 'PL/study' }, key: 'playlistId' },
      numericId: { fields: { id: 42 }, key: 'playlistId' },
      missingTitle: { fields: { snippet: {} }, key: 'title' },
      numericTitle: { fields: { snippet: { title: 0 } }, key: 'title' },
      badSnippet: { fields: { snippet: 'invalid' }, key: 'title' },
      missingCount: { fields: { contentDetails: {} }, key: 'itemCount' },
      stringCount: { fields: { contentDetails: { itemCount: '8' } }, key: 'itemCount' },
      negativeCount: { fields: { contentDetails: { itemCount: -1 } }, key: 'itemCount' },
      fractionalCount: { fields: { contentDetails: { itemCount: 1.5 } }, key: 'itemCount' },
      unsafeCount: {
        fields: { contentDetails: { itemCount: Number.MAX_SAFE_INTEGER + 1 } },
        key: 'itemCount',
      },
      badDetails: { fields: { contentDetails: [] }, key: 'itemCount' },
    } as const),
  )('$name', ({ data: { fields, key } }) => {
    expect(parseChannelPlaylistRow({ status, ...valid, ...fields })).toStrictEqual({
      kind: 'public',
      playlist: { ...playlist, [key]: null },
    })
  })

  it.each(
    caseRows(cases.undisclosed, {
      private: { privacyStatus: 'private', kind: 'excluded' },
      unlisted: { privacyStatus: 'unlisted', kind: 'excluded' },
      unrecognized: { privacyStatus: 'unknown', kind: 'unknownPrivacy' },
    }),
  )('$name', ({ data: { privacyStatus, kind } }) => {
    const read = vi.fn()
    const field = { enumerable: true, get: read }
    const row = Object.defineProperties(
      { status: { privacyStatus } },
      {
        id: field,
        snippet: field,
        contentDetails: field,
      },
    )

    expect(parseChannelPlaylistRow(row)).toStrictEqual({ kind })
    expect(read).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unverified, {
      nullRow: null,
      arrayRow: [],
      primitiveRow: 'public',
      missingStatus: { id: valid.id },
      nullStatus: { status: null },
      primitiveStatus: { status: 'public' },
      missingPrivacy: { status: {} },
      nullPrivacy: { status: { privacyStatus: null } },
      numericPrivacy: { status: { privacyStatus: 1 } },
      uppercasePrivacy: { status: { privacyStatus: 'PUBLIC' } },
    }),
  )('$name', ({ data }) => {
    expect(parseChannelPlaylistRow(data)).toStrictEqual({ kind: 'unknownPrivacy' })
  })
})

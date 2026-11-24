import { describe, expect, it } from 'vitest'

import { failure, success } from '#lib/result/index'
import { parseLoginChannel } from '#src/auth/parseLoginChannel'
import { caseRows } from '#test/cases/helpers'
import { parseLoginChannelSuite } from '#test/cases/unit/auth/parseLoginChannel'

const cases = parseLoginChannelSuite.cases
const item = { id: 'channel-one', snippet: { title: ' Display name ' }, etag: 'private-tag' }

describe('parseLoginChannel', () => {
  it.each(
    caseRows(cases.metadata, {
      omitted: {},
      pageSize: { pageInfo: { totalResults: 1, resultsPerPage: 2 } },
      absentTotal: { pageInfo: {} },
      nullTotal: { pageInfo: { totalResults: null }, nextPageToken: '', prevPageToken: null },
    }),
  )('$name', ({ data }) => {
    expect(
      parseLoginChannel({ ...data, items: [item], privateValue: 'private-detail' }),
    ).toStrictEqual(success({ channelId: item.id, displayName: item.snippet.title }))
  })

  it.each(
    caseRows(cases.unknownName, {
      omitted: {},
      null: { snippet: null },
      malformed: { snippet: 42 },
      noTitle: { snippet: {} },
      nonText: { snippet: { title: 42 } },
      blank: { snippet: { title: ' \t' } },
    }),
  )('$name', ({ data }) => {
    expect(parseLoginChannel({ items: [{ id: item.id, ...data }] })).toStrictEqual(
      success({ channelId: item.id, displayName: null }),
    )
  })

  it.each(
    caseRows(cases.unconfirmed, {
      none: { items: [] },
      multiple: { items: [item, { ...item, id: 'channel-two' }] },
      duplicate: { items: [item, item], pageInfo: { totalResults: 1 } },
      next: { items: [item], nextPageToken: 'private-next' },
      previous: { items: [item], prevPageToken: 'private-previous' },
      zeroTotal: { items: [item], pageInfo: { totalResults: 0 } },
      largerTotal: { items: [item], pageInfo: { totalResults: 2 } },
      noId: { items: [{ snippet: item.snippet }] },
      blankId: { items: [{ ...item, id: '' }] },
      whitespaceId: { items: [{ ...item, id: 'channel one' }] },
      numericId: { items: [{ ...item, id: 1 }] },
    }),
  )('$name', ({ data }) => {
    expect(parseLoginChannel(data)).toStrictEqual(failure('login-channel-unconfirmed'))
  })

  it.each(
    caseRows(cases.malformed, {
      nullBody: null,
      missingItems: { diagnostic: 'private-detail' },
      invalidItems: { items: item },
      invalidNext: { items: [item], nextPageToken: 1 },
      invalidPrevious: { items: [item], prevPageToken: {} },
      invalidPageInfo: { items: [item], pageInfo: null },
      nonInteger: { items: [item], pageInfo: { totalResults: 1.5 } },
      negative: { items: [item], pageInfo: { totalResults: -1 } },
      stringTotal: { items: [item], pageInfo: { totalResults: '1' } },
    }),
  )('$name', ({ data }) => {
    expect(parseLoginChannel(data)).toStrictEqual(failure('invalid-channel-response'))
  })
})

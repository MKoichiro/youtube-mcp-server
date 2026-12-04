import { describe, expect, it } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { parseChannelHandleResponse } from '#src/youtubeDataApi/channels/parseChannelHandleResponse'
import { caseRows } from '#test/cases/helpers'
import { parseChannelHandleResponseSuite } from '#test/cases/unit/youtubeDataApi/channels/parseChannelHandleResponse'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseChannelHandleResponseSuite.cases
const channel = { id: 'UC01234567890123456789_-' }

describe('parseChannelHandleResponse', () => {
  it.each(
    caseRows(cases.matched, {
      idOnly: { items: [channel] },
      totalOne: { items: [channel], pageInfo: { totalResults: 1 } },
      metadataOmitted: { items: [{ ...channel, snippet: { title: 'Other' } }], pageInfo: {} },
      emptyNext: {
        items: [channel],
        nextPageToken: '',
        prevPageToken: null,
        pageInfo: { totalResults: null },
      },
    }),
  )('$name', ({ data }) => {
    expect(parseChannelHandleResponse(data)).toStrictEqual(success(channel.id))
  })

  it.each(
    caseRows(cases.empty, {
      itemsOnly: { items: [] },
      zeroTotal: { items: [], pageInfo: { totalResults: 0 } },
      omittedItemsWithZero: { pageInfo: { totalResults: 0 } },
      emptyPrevious: { items: [], prevPageToken: '', nextPageToken: null },
      nullTotal: { items: [], pageInfo: { totalResults: null } },
    }),
  )('$name', ({ data }) => {
    expect(parseChannelHandleResponse(data)).toStrictEqual(success(null))
  })

  it.each(
    caseRows(cases.malformed, {
      nullBody: { value: null, path: '$' },
      missingItems: { value: {}, path: '$.items' },
      nullItems: { value: { items: null }, path: '$.items' },
      nullItemsWithZero: { value: { items: null, pageInfo: { totalResults: 0 } }, path: '$.items' },
      omittedItemsWithMatch: { value: { pageInfo: { totalResults: 1 } }, path: '$.items' },
      omittedItemsWithNext: {
        value: { pageInfo: { totalResults: 0 }, nextPageToken: 'page-two' },
        path: ['$.items', '$.nextPageToken'],
      },
      objectItems: { value: { items: channel }, path: '$.items' },
      duplicate: { value: { items: [channel, channel] }, path: '$.items' },
      several: { value: { items: [channel, { id: 'UCabcdefghijklmnopqrstuv' }] }, path: '$.items' },
      noItem: { value: { items: [null] }, path: '$.items.0' },
      missingId: { value: { items: [{}] }, path: '$.items.0.id' },
      numericId: { value: { items: [{ id: 7 }] }, path: '$.items.0.id' },
      shortId: { value: { items: [{ id: channel.id.slice(0, -1) }] }, path: '$.items.0.id' },
      wrongPrefix: { value: { items: [{ id: channel.id.toLowerCase() }] }, path: '$.items.0.id' },
      next: { value: { items: [], nextPageToken: 'page-two' }, path: '$.nextPageToken' },
      previous: { value: { items: [channel], prevPageToken: 'page-one' }, path: '$.prevPageToken' },
      numericToken: { value: { items: [], nextPageToken: 1 }, path: '$.nextPageToken' },
      invalidPageInfo: { value: { items: [], pageInfo: null }, path: '$.pageInfo' },
      negativeTotal: {
        value: { items: [], pageInfo: { totalResults: -1 } },
        path: '$.pageInfo.totalResults',
      },
      fractionalTotal: {
        value: { items: [channel], pageInfo: { totalResults: 1.5 } },
        path: '$.pageInfo.totalResults',
      },
      stringTotal: {
        value: { items: [], pageInfo: { totalResults: '0' } },
        path: '$.pageInfo.totalResults',
      },
    }),
  )('$name', ({ data: { value, path } }) => {
    const error = expectFailureResult(parseChannelHandleResponse(value))
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    const paths = typeof path === 'string' ? [path] : path
    expect(error.params.details).toMatchObject(paths.map((issuePath) => ({ path: issuePath })))
    for (const index of paths.keys()) {
      expect(error.params.details).toHaveProperty([index, 'message'], expect.stringMatching(/\S/))
    }
  })

  it.each(
    caseRows(cases.inconsistent, {
      hiddenMatch: { items: [], pageInfo: { totalResults: 1 } },
      zero: { items: [channel], pageInfo: { totalResults: 0 } },
      multiple: { items: [channel], pageInfo: { totalResults: 2 } },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(parseChannelHandleResponse(data))
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params).toStrictEqual({})
  })
})

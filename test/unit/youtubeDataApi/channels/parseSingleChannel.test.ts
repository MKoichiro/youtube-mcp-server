import { describe, expect, it } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { parseSingleChannel } from '#src/youtubeDataApi/channels/parseSingleChannel'
import { caseRows } from '#test/cases/helpers'
import { parseSingleChannelSuite } from '#test/cases/unit/youtubeDataApi/channels/parseSingleChannel'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseSingleChannelSuite.cases
const channel = { id: 'channel-one' }

describe('parseSingleChannel', () => {
  it.each(
    caseRows(cases.success, {
      idOnly: { item: channel, metadata: {} },
      details: {
        item: {
          ...channel,
          snippet: { title: ' Display name ' },
          contentDetails: { relatedPlaylists: { likes: 'LL123' } },
        },
        metadata: { pageInfo: { totalResults: 1, resultsPerPage: 2 } },
      },
      unknownFields: {
        item: { ...channel, snippet: 42, extra: ['value'] },
        metadata: { pageInfo: {} },
      },
      nullMetadata: {
        item: channel,
        metadata: { pageInfo: { totalResults: null }, nextPageToken: '', prevPageToken: null },
      },
    }),
  )('$name', ({ data: { item, metadata } }) => {
    expect(parseSingleChannel({ items: [item], ...metadata })).toStrictEqual(success(item))
  })

  it.each(
    caseRows(cases.unconfirmed, {
      empty: { items: [] },
      duplicate: { items: [channel, channel], pageInfo: { totalResults: 1 } },
      next: { items: [channel], nextPageToken: 'another-page' },
      previous: { items: [channel], prevPageToken: 'earlier-page' },
      zeroTotal: { items: [channel], pageInfo: { totalResults: 0 } },
      largerTotal: { items: [channel], pageInfo: { totalResults: 2 } },
      noItem: { items: [null] },
      noId: { items: [{}] },
      emptyId: { items: [{ id: '' }] },
      whitespaceId: { items: [{ id: 'channel one' }] },
      numericId: { items: [{ id: 1 }] },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(parseSingleChannel(data))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_CHANNEL_UNCONFIRMED)
    expect(error.code).toBe(3205)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
  })

  it.each(
    caseRows(cases.malformed, {
      missingItems: {},
      invalidItems: { items: channel },
      invalidNext: { items: [channel], nextPageToken: 42 },
      invalidPrevious: { items: [channel], prevPageToken: {} },
      invalidPageInfo: { items: [channel], pageInfo: null },
      fractionalTotal: { items: [channel], pageInfo: { totalResults: 1.5 } },
      negativeTotal: { items: [channel], pageInfo: { totalResults: -1 } },
      stringTotal: { items: [channel], pageInfo: { totalResults: '1' } },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(parseSingleChannel(data))
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params).toStrictEqual({})
    expect(error).not.toHaveProperty('cause')
  })
})

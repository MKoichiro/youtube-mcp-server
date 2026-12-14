import { assert, describe, expect, it } from 'vitest'

import { success } from '#src/result/index'
import type { SearchFilters } from '#src/searchConditions'
import { resolveSearchPageRequest } from '#src/tools/searchYoutube/resolveSearchPageRequest'
import { searchYoutubeInputSchema } from '#src/tools/searchYoutube/schema/inputSchema'
import { encodeSearchCursor } from '#src/tools/searchYoutube/searchCursorCodec'
import { createSearchListParams } from '#src/youtubeDataApi/search/createSearchListParams'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveSearchPageRequestSuite } from '#test/cases/unit/tools/searchYoutube/resolveSearchPageRequest'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = resolveSearchPageRequestSuite.cases
const all = ['video', 'channel', 'playlist']
const q = '  字幕付き 京都|散歩 -雨  '

describe('resolveSearchPageRequest', () => {
  it.each(
    caseRows(cases.targets, {
      query: { input: { q }, conditions: { q, type: all }, pageSize: 50 },
      order: { input: { order: 'date' }, conditions: { order: 'date', type: all }, pageSize: 50 },
      videoCount: {
        input: { order: 'videoCount' },
        conditions: { order: 'videoCount', type: all },
        pageSize: 50,
      },
      repeated: {
        input: { types: ['playlist', 'video', 'playlist'], pageSize: 1 },
        conditions: { type: ['playlist', 'video'] },
        pageSize: 1,
      },
      repeatedVideo: {
        input: { types: ['video', 'video'], videoCaption: 'none' },
        conditions: { type: ['video'], videoCaption: 'none' },
        pageSize: 50,
      },
      channel: {
        input: { channelType: 'show' },
        conditions: { type: ['channel'], channelType: 'show' },
        pageSize: 50,
      },
      channelAny: {
        input: { channelType: 'any' },
        conditions: { type: ['channel'], channelType: 'any' },
        pageSize: 50,
      },
      date: {
        input: { publishedAfter: '昨日' },
        conditions: { type: all, publishedAfter: '昨日' },
        pageSize: 50,
      },
    }),
  )('$name', ({ data: { input, conditions, pageSize } }) => {
    expect(resolveSearchPageRequest(searchYoutubeInputSchema.parse(input))).toStrictEqual(
      success({ request: { conditions, pageSize } }),
    )
  })

  it.each(
    caseRows(cases.videoFilters, {
      location: { location: '34.9858,135.7588' },
      locationRadius: { locationRadius: '5km' },
      videoCategoryId: { videoCategoryId: '10' },
      videoDuration: { videoDuration: 'any' },
      videoDefinition: { videoDefinition: 'high' },
      videoDimension: { videoDimension: '3d' },
      videoCaption: { videoCaption: 'closedCaption' },
      eventType: { eventType: 'live' },
      videoType: { videoType: 'episode' },
      videoLicense: { videoLicense: 'creativeCommon' },
      videoEmbeddable: { videoEmbeddable: 'true' },
      videoSyndicated: { videoSyndicated: 'true' },
      videoPaidProductPlacement: { videoPaidProductPlacement: 'true' },
    } satisfies Record<string, SearchFilters>),
  )('$name', ({ data }) => {
    const result = resolveSearchPageRequest(searchYoutubeInputSchema.parse(data))
    expect(result).toStrictEqual(
      success({ request: { conditions: { type: ['video'], ...data }, pageSize: 50 } }),
    )
  })

  it.each(
    caseRows(cases.invalid, {
      empty: { input: {}, fields: ['q', 'types', 'order'] },
      size: { input: { pageSize: 10 }, fields: ['q', 'types', 'order'] },
      emptyQuery: { input: { q: '' }, fields: ['q'] },
      whitespace: { input: { q: ' \t　', channel: '@private', order: 'date' }, fields: ['q'] },
      playlist: {
        input: { types: ['playlist'], videoCaption: 'closedCaption' },
        fields: ['types', 'videoCaption'],
      },
      mixed: {
        input: { q, types: ['video', 'playlist'], videoCaption: 'closedCaption' },
        fields: ['types', 'videoCaption'],
      },
      channelOnly: {
        input: { types: ['video'], channelType: 'any' },
        fields: ['types', 'channelType'],
      },
      conflicting: {
        input: { q, location: '34.9858,135.7588', channelType: 'show', channel: '@private' },
        fields: ['location', 'channelType'],
      },
    }),
  )('$name', ({ data: { input, fields } }) => {
    const error = expectFailureResult(
      resolveSearchPageRequest(searchYoutubeInputSchema.parse(input)),
    )
    expect(error.code).toBe(2014)
    for (const field of fields) {
      expect(error.message).toContain(field)
    }
    expect(error.message).not.toMatch(/京都|34\.9858|@private/u)
  })

  it(caseTitle(cases.channel), () => {
    const channel = 'https://www.youtube.com/@YouTubeCreators'
    expect(resolveSearchPageRequest({ channel })).toStrictEqual(
      success({
        channel,
        request: { conditions: { type: all }, pageSize: 50 },
      }),
    )
  })

  it(caseTitle(cases.continuation), () => {
    const first = resolveSearchPageRequest({
      q,
      channel: '@YouTubeCreators',
      videoCaption: 'closedCaption',
      pageSize: 10,
    })
    assert(first.ok)
    const { conditions, pageSize } = first.data.request
    const request = { conditions: { ...conditions, channelId: 'UC' + 'a'.repeat(22) }, pageSize }
    const pageToken = 'next-page'
    const cursor = encodeSearchCursor({ version: 1, tool: 'search-youtube', ...request, pageToken })
    const next = resolveSearchPageRequest({ cursor })
    assert(next.ok)
    expect(next.data).toStrictEqual({ request: { ...request, pageToken } })
    expect(createSearchListParams(next.data.request)).toStrictEqual({
      ...createSearchListParams(request),
      pageToken,
    })
  })

  it(caseTitle(cases.invalidCursor), () => {
    expect(expectFailureResult(resolveSearchPageRequest({ cursor: '' })).code).toBe(2015)
  })
})

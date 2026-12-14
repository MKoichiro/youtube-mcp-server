import { describe, expect, it } from 'vitest'

import type { SearchConditions } from '#src/searchConditions'
import { createSearchListParams } from '#src/youtubeDataApi/search/createSearchListParams'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createSearchListParamsSuite } from '#test/cases/unit/youtubeDataApi/search/createSearchListParams'

const cases = createSearchListParamsSuite.cases

describe('createSearchListParams', () => {
  it.each(
    caseRows(cases.filters, {
      common: {
        type: ['video', 'channel', 'playlist'],
        q: '京都|散歩 -雨',
        order: 'relevance',
        safeSearch: 'moderate',
        regionCode: 'JP',
        relevanceLanguage: 'zh-Hant',
        topicId: '/m/1234',
        publishedAfter: '2026-10-01T00:00:00+09:00',
        publishedBefore: '2026-11-01T00:00:00-07:00',
      },
      video: {
        type: ['video'],
        location: '34.9858,135.7588',
        locationRadius: '5km',
        videoCategoryId: '10',
        videoDuration: 'short',
        videoDefinition: 'standard',
        videoDimension: '2d',
        videoCaption: 'closedCaption',
        eventType: 'completed',
        videoType: 'movie',
        videoLicense: 'youtube',
        videoEmbeddable: 'true',
        videoSyndicated: 'any',
        videoPaidProductPlacement: 'true',
      },
      channel: { type: ['channel'], channelId: 'UC' + 'a'.repeat(22), channelType: 'show' },
      order: { type: ['video', 'channel', 'playlist'], order: 'date' },
    } satisfies Record<string, SearchConditions>),
  )('$name', ({ data: conditions }) => {
    const params = createSearchListParams({ conditions, pageSize: 10 })
    expect(params).toStrictEqual({ part: ['snippet'], ...conditions, maxResults: 10 })
    expect(params.type).not.toBe(conditions.type)
  })

  it(caseTitle(cases.next), () => {
    const pageToken = ' +/次=\n'
    expect(
      createSearchListParams({
        conditions: { type: ['playlist', 'video'] },
        pageSize: 1,
        pageToken,
      }),
    ).toStrictEqual({
      part: ['snippet'],
      type: ['playlist', 'video'],
      maxResults: 1,
      pageToken,
    })
  })

  it(caseTitle(cases.restricted), () => {
    const conditions = {
      type: ['video'],
      key: 'secret',
      channel: '@private',
      cursor: 'previous',
      part: ['id'],
      maxResults: 99,
      pageToken: 'invalid',
      forMine: true,
      forDeveloper: true,
      forContentOwner: true,
      onBehalfOfContentOwner: 'owner',
    } as const
    expect(createSearchListParams({ conditions, pageSize: 50 })).toStrictEqual({
      part: ['snippet'],
      type: ['video'],
      maxResults: 50,
    })
  })
})

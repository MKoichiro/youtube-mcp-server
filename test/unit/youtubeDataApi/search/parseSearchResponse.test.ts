import { describe, expect, it } from 'vitest'

import { parseSearchResponse } from '#src/youtubeDataApi/search/parseSearchResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseSearchResponseSuite } from '#test/cases/unit/youtubeDataApi/search/parseSearchResponse'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseSearchResponseSuite.cases
const channelId = 'UC' + 'a'.repeat(22)
const video = { id: { kind: 'youtube#video', videoId: 'KyotoWalk01' } }
const token = ' +/次=\n'
const image = 'https://example.com/image.jpg'
const missingDetails = {
  title: null,
  description: null,
  channelId: null,
  channelTitle: null,
  publishedAt: null,
  liveBroadcastContent: null,
  thumbnails: {},
}

describe('parseSearchResponse', () => {
  it(caseTitle(cases.mixed), () => {
    const result = parseSearchResponse({
      etag: 'page',
      items: [
        {
          kind: 'youtube#searchResult',
          id: { kind: 'youtube#channel', channelId },
          snippet: {
            title: '京都',
            thumbnails: { default: { url: image }, custom: { url: image, width: 0 } },
          },
        },
        {
          id: { kind: 'youtube#playlist', playlistId: 'PL_walk' },
          snippet: { channelId, channelTitle: '京都', description: null },
        },
        {
          ...video,
          etag: 'item',
          snippet: {
            title: '朝の散歩',
            description: '',
            channelId,
            channelTitle: '京都',
            publishedAt: '2026-10-01T06:00:00+09:00',
            liveBroadcastContent: 'none',
            thumbnails: { medium: { url: image, width: 320, height: 180 } },
          },
        },
      ],
      regionCode: 'JP',
      pageInfo: { totalResults: 1000, resultsPerPage: 5 },
      nextPageToken: token,
    })

    expect(result).toStrictEqual({
      ok: true,
      data: {
        items: [
          {
            ...missingDetails,
            type: 'channel',
            id: channelId,
            url: `https://www.youtube.com/channel/${channelId}`,
            title: '京都',
            thumbnails: {
              default: { url: image, width: null, height: null },
              custom: { url: image, width: 0, height: null },
            },
          },
          {
            ...missingDetails,
            type: 'playlist',
            id: 'PL_walk',
            url: 'https://www.youtube.com/playlist?list=PL_walk',
            channelId,
            channelTitle: '京都',
          },
          {
            type: 'video',
            id: 'KyotoWalk01',
            url: 'https://www.youtube.com/watch?v=KyotoWalk01',
            title: '朝の散歩',
            description: '',
            channelId,
            channelTitle: '京都',
            publishedAt: '2026-10-01T06:00:00+09:00',
            liveBroadcastContent: 'none',
            thumbnails: { medium: { url: image, width: 320, height: 180 } },
          },
        ],
        regionCode: 'JP',
        pageInfo: { totalResults: 1000, resultsPerPage: 5 },
        nextPageToken: token,
      },
    })
  })

  it(caseTitle(cases.missing), () => {
    expect(parseSearchResponse({ items: [video] })).toStrictEqual({
      ok: true,
      data: {
        items: [
          {
            ...missingDetails,
            type: 'video',
            id: 'KyotoWalk01',
            url: 'https://www.youtube.com/watch?v=KyotoWalk01',
          },
        ],
        regionCode: null,
        pageInfo: { totalResults: null, resultsPerPage: null },
        nextPageToken: null,
      },
    })
  })

  it(caseTitle(cases.broadcasts), () => {
    const states = ['upcoming', 'live', 'completed', 'other']
    const items = states.map((liveBroadcastContent) => ({
      ...video,
      snippet: { liveBroadcastContent },
    }))
    expect(parseSearchResponse({ items })).toMatchObject({
      ok: true,
      data: {
        items: [
          { liveBroadcastContent: 'upcoming' },
          { liveBroadcastContent: 'live' },
          { liveBroadcastContent: 'completed' },
          { liveBroadcastContent: null },
        ],
      },
    })
  })

  it.each(
    caseRows(cases.empty, {
      last: {
        nextPageToken: null,
        pageInfo: { totalResults: 0 },
        expected: { totalResults: 0, resultsPerPage: null },
      },
      more: {
        nextPageToken: token,
        pageInfo: { resultsPerPage: 0 },
        expected: { totalResults: null, resultsPerPage: 0 },
      },
    }),
  )('$name', ({ data: { nextPageToken, pageInfo, expected } }) => {
    expect(parseSearchResponse({ items: [], nextPageToken, pageInfo })).toStrictEqual({
      ok: true,
      data: { items: [], regionCode: null, pageInfo: expected, nextPageToken },
    })
  })

  it.each(
    caseRows(cases.invalidPage, {
      missingItems: {},
      invalidItems: { items: {} },
      region: { items: [], regionCode: 1 },
      total: { items: [], pageInfo: { totalResults: -1 } },
      perPage: { items: [], pageInfo: { resultsPerPage: 1.5 } },
      emptyToken: { items: [video], nextPageToken: '' },
      numericToken: { items: [], nextPageToken: 1 },
    }),
  )('$name', ({ data }) => {
    const result = parseSearchResponse(data)
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.invalidItem, {
      missingKind: { id: { videoId: 'KyotoWalk01' } },
      unknownKind: { id: { kind: 'youtube#other', videoId: 'KyotoWalk01' } },
      wrongId: { id: { kind: 'youtube#video', channelId } },
      videoId: { id: { kind: 'youtube#video', videoId: 'short' } },
      channelId: { id: { kind: 'youtube#channel', channelId: 'short' } },
      playlistId: { id: { kind: 'youtube#playlist', playlistId: 'bad/id' } },
      description: { ...video, snippet: { description: 1 } },
      publisher: { ...video, snippet: { channelId: 'short' } },
      publishedAt: { ...video, snippet: { publishedAt: '2026-10-01T06:00:00' } },
      broadcast: { ...video, snippet: { liveBroadcastContent: 1 } },
      missingUrl: { ...video, snippet: { thumbnails: { medium: { width: 320 } } } },
      emptyUrl: { ...video, snippet: { thumbnails: { medium: { url: '' } } } },
      width: { ...video, snippet: { thumbnails: { medium: { url: image, width: -1 } } } },
      height: { ...video, snippet: { thumbnails: { medium: { url: image, height: 1.5 } } } },
    }),
  )('$name', ({ data }) => {
    const result = parseSearchResponse({ items: [video, data], nextPageToken: token })
    const error = expectFailureResult(result)
    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.code).toBe(3006)
    expect(result).not.toHaveProperty('data')
  })
})

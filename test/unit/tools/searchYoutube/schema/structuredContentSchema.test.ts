import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  searchYoutubeOutputSchema,
  type SearchYoutubePage,
} from '#src/tools/searchYoutube/schema/structuredContentSchema'
import type { SearchApiPage } from '#src/youtubeDataApi/search/parseSearchResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { searchYoutubeOutputSchemaSuite } from '#test/cases/unit/tools/searchYoutube/schema/structuredContentSchema'

const cases = searchYoutubeOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  searchYoutubeOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const emptyPage = {
  items: [],
  regionCode: null,
  pageInfo: { totalResults: null, resultsPerPage: null },
  nextCursor: null,
}
const channelId = 'UCabcdefghijklmnopqrstuv'
const image = { url: 'https://example.com/image.jpg', width: null, height: null }
const video = {
  type: 'video',
  id: 'KyotoWalk01',
  url: 'https://www.youtube.com/watch?v=KyotoWalk01',
  title: null,
  description: '',
  channelId: null,
  channelTitle: null,
  publishedAt: null,
  liveBroadcastContent: 'none',
  thumbnails: {},
}
const channel = {
  ...video,
  type: 'channel',
  id: channelId,
  url: `https://www.youtube.com/channel/${channelId}`,
  title: 'Walks',
  description: null,
  liveBroadcastContent: null,
  thumbnails: { default: image, large: { ...image, width: 640, height: 360 } },
}
const playlist = {
  ...video,
  type: 'playlist',
  id: 'PL_walk',
  url: 'https://www.youtube.com/playlist?list=PL_walk',
  channelId,
  channelTitle: 'Walks',
  publishedAt: '2026-10-01T06:00:00+09:00',
  liveBroadcastContent: null,
}
const mixedPage = {
  items: [video, channel, playlist],
  regionCode: 'JP',
  pageInfo: { totalResults: 100, resultsPerPage: 3 },
  nextCursor: 'next-search-page',
}

describe('searchYoutubeOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      final: emptyPage,
      continuation: { ...emptyPage, nextCursor: 'next-search-page' },
      mixed: mixedPage,
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(searchYoutubeOutputSchema.parse(data)).toStrictEqual(data)
  })

  it(caseTitle(cases.required), () => {
    const item = structuredClone(channel)
    const page = { ...emptyPage, pageInfo: { ...emptyPage.pageInfo }, items: [item] }
    const sections: Record<string, unknown>[] = [page, page.pageInfo, item, item.thumbnails.default]
    for (const fields of sections) {
      for (const [key, value] of Object.entries(fields)) {
        delete fields[key]
        expect(validatePublicOutput(page).valid, key).toBe(false)
        expect(searchYoutubeOutputSchema.safeParse(page).success, key).toBe(false)
        fields[key] = value
      }
    }
  })

  it.each(
    caseRows(cases.invalidPage, {
      token: { ...emptyPage, nextPageToken: 'raw-token' },
      etag: { ...emptyPage, etag: 'abc' },
      cursor: { ...emptyPage, nextCursor: '' },
      region: { ...emptyPage, regionCode: 0 },
      info: { ...emptyPage, pageInfo: null },
      negative: { ...emptyPage, pageInfo: { totalResults: -1, resultsPerPage: 0 } },
      fraction: { ...emptyPage, pageInfo: { totalResults: null, resultsPerPage: 0.5 } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(searchYoutubeOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidItem, {
      type: { ...video, type: 'other' },
      videoId: { ...video, id: 'short' },
      channelId: { ...channel, id: video.id },
      playlistId: { ...playlist, id: 'bad/id' },
      publisher: { ...playlist, channelId: 'short' },
      etag: { ...video, etag: 'abc' },
      state: { ...video, liveBroadcastContent: 'other' },
      images: { ...video, thumbnails: [] },
      url: { ...video, thumbnails: { medium: { ...image, url: '' } } },
      width: { ...video, thumbnails: { medium: { ...image, width: -1 } } },
    }),
  )('$name', ({ data }) => {
    const page = { ...emptyPage, items: [data] }
    expect(validatePublicOutput(page).valid).toBe(false)
    expect(searchYoutubeOutputSchema.safeParse(page).success).toBe(false)
  })

  it(caseTitle(cases.url), () => {
    for (const item of [video, channel, playlist]) {
      const page = { ...emptyPage, items: [{ ...item, url: item.url + 'X' }] }
      const parsed = searchYoutubeOutputSchema.safeParse(page)
      expect(parsed.error?.issues.map((issue) => issue.path)).toContainEqual(['items', 0, 'url'])
    }
  })

  it(caseTitle(cases.pageTypes), () => {
    type PublicData = Omit<SearchYoutubePage, 'nextCursor'>
    type ApiData = Omit<SearchApiPage, 'nextPageToken'>
    expectTypeOf<ApiData>().toEqualTypeOf<PublicData>()
  })
})

import { describe, expect, it } from 'vitest'

import type { Result } from '#src/result/index'
import {
  parseMyPlaylistsResponse,
  parsePlaylistItemsResponse,
} from '#src/youtubeDataApi/playlists/parsePlaylistResponses'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parsePlaylistResponsesSuite } from '#test/cases/unit/youtubeDataApi/playlists/parsePlaylistResponses'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parsePlaylistResponsesSuite.cases
const pageToken = ' +/次=\n'
const videoId = YTF.VIDEO_ID.DEFAULT

/**
 * Check that response validation produces error 3006 with the issue's location and description.
 *
 * @param result - Result from passing a malformed response to a list parser.
 * @param path - Display path from the response root ($) to the invalid field.
 * @returns Nothing.
 * @throws If the result succeeds or the error category, path or description differs from the expectation.
 */
const expectInvalidResponse = (result: Result<unknown>, path: string) => {
  const error = expectFailureResult(result)
  expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
  expect(error.code).toBe(3006)
  expect(error.params.details).toMatchObject([{ path }])
  expect(error.params.details).toHaveProperty([0, 'message'], expect.stringMatching(/\S/))
}

describe('parseMyPlaylistsResponse', () => {
  it(caseTitle(cases.playlists), () => {
    const first = { id: 'PL_a-b', snippet: { title: '演習' }, contentDetails: { itemCount: 0 } }
    const listed = { playlistId: 'PL_a-b', title: '演習', itemCount: 0 }
    const empty = { playlistId: null, title: null, itemCount: null }

    expect(
      parseMyPlaylistsResponse({
        items: [
          first,
          {},
          { id: '2', snippet: null, contentDetails: { itemCount: 4 } },
          { id: null, snippet: { title: '' }, contentDetails: null },
          { snippet: { title: null }, contentDetails: { itemCount: null } },
          first,
        ],
        nextPageToken: pageToken,
        pageInfo: { totalResults: 0 },
      }),
    ).toStrictEqual({
      ok: true,
      data: {
        playlists: [
          listed,
          empty,
          { playlistId: '2', title: null, itemCount: 4 },
          { playlistId: null, title: '', itemCount: null },
          empty,
          listed,
        ],
        nextPageToken: pageToken,
      },
    })
  })

  it.each(
    caseRows(cases.invalidPlaylist, {
      idCharacters: { item: { id: ' PL_a-b' }, field: 'id' },
      idType: { item: { id: 42 }, field: 'id' },
      title: { item: { snippet: { title: 3 } }, field: 'snippet.title' },
      countString: {
        item: { contentDetails: { itemCount: '0' } },
        field: 'contentDetails.itemCount',
      },
      countNegative: {
        item: { contentDetails: { itemCount: -1 } },
        field: 'contentDetails.itemCount',
      },
      countFraction: {
        item: { contentDetails: { itemCount: 1.5 } },
        field: 'contentDetails.itemCount',
      },
      details: { item: { contentDetails: 'broken' }, field: 'contentDetails' },
    }),
  )('$name', ({ data: { item, field } }) => {
    expectInvalidResponse(parseMyPlaylistsResponse({ items: [{}, item] }), '$.items.1.' + field)
  })
})

describe('parsePlaylistItemsResponse', () => {
  it(caseTitle(cases.items), () => {
    const first = {
      id: 'item.C_12-xy',
      snippet: { position: 0, title: '演習', resourceId: { videoId } },
    }
    const listed = { playlistItemId: 'item.C_12-xy', playlistPosition: 1, videoId, title: '演習' }
    const empty = { playlistItemId: null, playlistPosition: null, videoId: null, title: null }

    expect(
      parsePlaylistItemsResponse({
        items: [
          first,
          {
            id: videoId,
            contentDetails: { videoId },
            snippet: { title: '題名', resourceId: null },
          },
          { snippet: { position: 9, resourceId: { videoId } } },
          { id: null, snippet: { position: 14, title: '', resourceId: { videoId: null } } },
          { id: 'item-B', snippet: { position: null } },
          { id: null, snippet: { position: null } },
          { snippet: null },
          {},
          first,
        ],
        pageInfo: { totalResults: 1000 },
      }),
    ).toStrictEqual({
      ok: true,
      data: {
        items: [
          listed,
          { ...empty, playlistItemId: videoId, title: '題名' },
          { ...empty, playlistPosition: 10, videoId },
          { ...empty, playlistPosition: 15, title: '' },
          { ...empty, playlistItemId: 'item-B' },
          empty,
          empty,
          empty,
          listed,
        ],
        nextPageToken: null,
      },
    })
  })

  it(caseTitle(cases.largestPosition), () => {
    expect(
      parsePlaylistItemsResponse({
        items: [{ snippet: { position: Number.MAX_SAFE_INTEGER - 1 } }],
        nextPageToken: pageToken,
      }),
    ).toStrictEqual({
      ok: true,
      data: {
        items: [
          {
            playlistItemId: null,
            playlistPosition: Number.MAX_SAFE_INTEGER,
            videoId: null,
            title: null,
          },
        ],
        nextPageToken: pageToken,
      },
    })
  })

  it.each(
    caseRows(cases.invalidItem, {
      idLength: {
        item: { snippet: { resourceId: { videoId: 'short' } } },
        field: 'snippet.resourceId.videoId',
      },
      idCharacters: {
        item: { snippet: { resourceId: { videoId: '1234567890/' } } },
        field: 'snippet.resourceId.videoId',
      },
      idType: {
        item: { snippet: { resourceId: { videoId: 42 } } },
        field: 'snippet.resourceId.videoId',
      },
      title: { item: { snippet: { title: false } }, field: 'snippet.title' },
      resource: { item: { snippet: { resourceId: 42 } }, field: 'snippet.resourceId' },
      itemIdEmpty: { item: { id: '' }, field: 'id' },
      itemIdType: { item: { id: 42 }, field: 'id' },
      positionNegative: { item: { snippet: { position: -1 } }, field: 'snippet.position' },
      positionFraction: { item: { snippet: { position: 0.5 } }, field: 'snippet.position' },
      positionString: { item: { snippet: { position: '0' } }, field: 'snippet.position' },
      positionOverflow: {
        item: { snippet: { position: Number.MAX_SAFE_INTEGER } },
        field: 'snippet.position',
      },
    }),
  )('$name', ({ data: { item, field } }) => {
    expectInvalidResponse(parsePlaylistItemsResponse({ items: [{}, item] }), '$.items.1.' + field)
  })
})

describe('playlist response pages', () => {
  it.each(
    caseRows(cases.emptyPage, {
      absent: { token: {}, expected: null },
      undefined: { token: { nextPageToken: undefined }, expected: null },
      null: { token: { nextPageToken: null }, expected: null },
      continued: { token: { nextPageToken: pageToken }, expected: pageToken },
    }),
  )('$name', ({ data: { token, expected } }) => {
    const input = { items: [], ...token, pageInfo: { totalResults: 123 } }
    expect(parseMyPlaylistsResponse(input)).toStrictEqual({
      ok: true,
      data: { playlists: [], nextPageToken: expected },
    })
    expect(parsePlaylistItemsResponse(input)).toStrictEqual({
      ok: true,
      data: { items: [], nextPageToken: expected },
    })
  })

  it.each(
    caseRows(cases.invalidPage, {
      root: { input: null, path: '$' },
      absentItems: { input: {}, path: '$.items' },
      nullItems: { input: { items: null }, path: '$.items' },
      objectItems: { input: { items: {} }, path: '$.items' },
      nullItem: { input: { items: [{}, null] }, path: '$.items.1' },
      emptyToken: { input: { items: [], nextPageToken: '' }, path: '$.nextPageToken' },
      tokenType: { input: { items: [], nextPageToken: 2 }, path: '$.nextPageToken' },
    }),
  )('$name', ({ data: { input, path } }) => {
    expectInvalidResponse(parseMyPlaylistsResponse(input), path)
    expectInvalidResponse(parsePlaylistItemsResponse(input), path)
  })

  it.each(
    caseRows(cases.getter, {
      playlists: parseMyPlaylistsResponse,
      items: parsePlaylistItemsResponse,
    }),
  )('$name', ({ data: parse }) => {
    const failure = new Error('Cannot read the items.')
    const input = {
      /**
       * Simulates an unexpected exception when the response items are read.
       *
       * @returns Never returns normally.
       * @throws Throws the fixture's parsing exception.
       */
      get items(): never {
        throw failure
      },
    }

    expect.assertions(1)
    try {
      parse(input)
    } catch (error) {
      expect(error).toBe(failure)
    }
  })
})

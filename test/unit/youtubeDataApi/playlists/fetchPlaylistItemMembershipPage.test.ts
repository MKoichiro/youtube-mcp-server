import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistItemMembershipPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage'
import { requestYoutubeApi, type YoutubeApiCall } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistItemMembershipPageSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi', { spy: true })

const cases = fetchPlaylistItemMembershipPageSuite.cases
const requestApi = vi.mocked(requestYoutubeApi)
const client = youtube({ version: 'v3' })
const streamingItems: {
  list: (
    params: youtube_v3.Params$Resource$Playlistitems$List,
    options: StreamMethodOptions,
  ) => ReturnType<YoutubeApiCall>
} = client.playlistItems
const listItems = vi
  .spyOn(streamingItems, 'list')
  .mockRejectedValue(new Error('Unexpected request'))
const signal = new AbortController().signal
const pageToken = ' 次 +/='
const firstItem = { id: 'item.C_12-xy', snippet: { playlistId: 'PLstudy' } }
const lastItem = { id: 'entry-50', snippet: { playlistId: 'PLother' } }
const fiftyIds = [firstItem.id, ...Array.from({ length: 49 }, (_, index) => 'entry-' + (index + 2))]

beforeEach(() => {
  vi.clearAllMocks()
})

describe('fetchPlaylistItemMembershipPage', () => {
  it.each(
    caseRows(cases.request, {
      one: { ids: [firstItem.id], token: undefined, rows: [firstItem] },
      fifty: { ids: fiftyIds, token: pageToken, rows: [lastItem, firstItem] },
    }),
  )('$name', async ({ data: { ids, token, rows } }) => {
    const raw = { items: rows, nextPageToken: 'next' }
    listItems.mockResolvedValueOnce({ status: 200, data: Readable.from([JSON.stringify(raw)]) })

    const result = await fetchPlaylistItemMembershipPage(ids, token, client, signal)

    expect(result).toStrictEqual(success(raw))
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlistItems.list',
      authMethod: 'oauth',
      hasPageToken: token !== undefined,
    })
    expect(listItems).toHaveBeenCalledTimes(1)
    const [params, options] = listItems.mock.calls[0]!
    expect(params).toStrictEqual({
      id: ids,
      part: ['snippet'],
      maxResults: 50,
      fields: 'nextPageToken,items(id,snippet/playlistId)',
      ...(token === undefined ? {} : { pageToken: token }),
    })
    expect(options).toMatchObject({ redirect: 'error', retry: false, responseType: 'stream' })
  })

  it.each(
    caseRows(cases.batchSize, {
      empty: [],
      tooMany: [...fiftyIds, 'entry-51'],
    }),
  )('$name', async ({ data: ids }) => {
    await expect(fetchPlaylistItemMembershipPage(ids, undefined, client, signal)).rejects.toThrow(
      RangeError,
    )
    expect(requestApi).not.toHaveBeenCalled()
    expect(listItems).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.emptyPage, {
      omitted: { items: [] },
      nullToken: { items: [], nextPageToken: null },
      continuation: { items: [], nextPageToken: pageToken },
    }),
  )('$name', async ({ data: raw }) => {
    requestApi.mockResolvedValueOnce(success(raw))
    expect(
      await fetchPlaylistItemMembershipPage([firstItem.id], undefined, client, signal),
    ).toStrictEqual(success(raw))
    expect(requestApi).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.invalidPage, {
      missingItems: { raw: {}, path: '$.items' },
      nullItems: { raw: { items: null }, path: '$.items' },
      emptyToken: { raw: { items: [firstItem], nextPageToken: '' }, path: '$.nextPageToken' },
      tokenType: { raw: { items: [firstItem], nextPageToken: 2 }, path: '$.nextPageToken' },
    }),
  )('$name', async ({ data: { raw, path } }) => {
    requestApi.mockResolvedValueOnce(success(raw))
    const result = await fetchPlaylistItemMembershipPage([firstItem.id], pageToken, client, signal)
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.invalidRow, {
      missingId: { row: { snippet: lastItem.snippet }, path: 'id' },
      emptyId: { row: { ...lastItem, id: '' }, path: 'id' },
      numericId: { row: { ...lastItem, id: 5 }, path: 'id' },
      missingSnippet: { row: { id: lastItem.id }, path: 'snippet' },
      missingPlaylist: { row: { id: lastItem.id, snippet: {} }, path: 'snippet.playlistId' },
      nullPlaylist: {
        row: { id: lastItem.id, snippet: { playlistId: null } },
        path: 'snippet.playlistId',
      },
      invalidPlaylist: {
        row: { id: lastItem.id, snippet: { playlistId: 'invalid/list' } },
        path: 'snippet.playlistId',
      },
    }),
  )('$name', async ({ data: { row, path } }) => {
    requestApi.mockResolvedValueOnce(success({ items: [firstItem, row] }))
    const result = await fetchPlaylistItemMembershipPage(
      [firstItem.id, lastItem.id],
      undefined,
      client,
      signal,
    )
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items.1.' + path }])
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.unexpectedItem, {
      outsideBatch: { ...lastItem, id: 'another-item' },
      repeated: { ...lastItem, id: firstItem.id },
    }),
  )('$name', async ({ data: row }) => {
    requestApi.mockResolvedValueOnce(success({ items: [firstItem, row] }))
    const result = await fetchPlaylistItemMembershipPage(
      [firstItem.id, lastItem.id],
      undefined,
      client,
      signal,
    )
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toBeUndefined()
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.invalidToken), async () => {
    const raw = { error: { errors: [{ reason: 'invalidPageToken' }] } }
    listItems.mockResolvedValueOnce({ status: 400, data: Readable.from([JSON.stringify(raw)]) })
    const result = await fetchPlaylistItemMembershipPage([firstItem.id], pageToken, client, signal)
    const settled = requestApi.mock.settledResults[0]
    assert(settled?.type === 'fulfilled')
    const upstream = expectFailureResult(settled.value)
    const error = expectFailureResult(result)
    expect(upstream.code).toBe(2008)
    expect(error.code).toBe(3006)
    expect(error.cause).toBe(upstream)
    expect(listItems).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.readFailure), async () => {
    const original = failure(EN.YOUTUBE_NETWORK_ERROR)
    requestApi.mockResolvedValueOnce(original)
    expect(await fetchPlaylistItemMembershipPage([firstItem.id], pageToken, client, signal)).toBe(
      original,
    )
    expect(requestApi).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.preAborted), async () => {
    const reason = new Error('Cancelled before membership lookup')
    await expect(
      fetchPlaylistItemMembershipPage([firstItem.id], undefined, client, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(requestApi).not.toHaveBeenCalled()
    expect(listItems).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      success: success({ items: [firstItem] }),
      failure: failure(EN.INPUT_INVALID_PLAYLIST_CURSOR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during membership lookup')
    requestApi.mockResolvedValueOnce(data)
    const pending = fetchPlaylistItemMembershipPage(
      [firstItem.id],
      pageToken,
      client,
      controller.signal,
    )
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(requestApi).toHaveBeenCalledTimes(1)
  })
})

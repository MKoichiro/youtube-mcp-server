import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistItemCandidatesPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage'
import { requestYoutubeApi, type YoutubeApiCall } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistItemCandidatesPageSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi', { spy: true })

const cases = fetchPlaylistItemCandidatesPageSuite.cases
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
const request = { playlistId: 'PLstudy', videoId: YTF.VIDEO_ID.DEFAULT }
const pageToken = ' 次 +/='
const resourceId = { kind: 'youtube#video', videoId: request.videoId }
const snippet = { playlistId: request.playlistId, position: 0, resourceId }
const first = { id: 'item-A', snippet }
const signal = new AbortController().signal

beforeEach(() => {
  vi.clearAllMocks()
})

describe('fetchPlaylistItemCandidatesPage', () => {
  it.each(
    caseRows(cases.request, {
      keyFirst: { authMethod: 'api-key', token: undefined },
      oauthFirst: { authMethod: 'oauth', token: undefined },
      keyNext: { authMethod: 'api-key', token: pageToken },
      oauthNext: { authMethod: 'oauth', token: pageToken },
    } as const),
  )('$name', async ({ data: { authMethod, token } }) => {
    const tokenParams = token === undefined ? {} : { pageToken: token }
    const raw = {
      items: [
        {
          id: 'item-Z',
          snippet: { ...snippet, title: 'Practice', position: Number.MAX_SAFE_INTEGER - 1 },
        },
        first,
        { id: 'item-C', snippet: { ...snippet, title: null, position: 8 } },
      ],
      nextPageToken: 'next',
    }
    listItems.mockResolvedValueOnce({ status: 200, data: Readable.from([JSON.stringify(raw)]) })

    const result = await fetchPlaylistItemCandidatesPage(
      { ...request, ...tokenParams },
      client,
      authMethod,
      signal,
    )
    expect(result).toStrictEqual(
      success({
        items: [
          {
            playlistItemId: 'item-Z',
            playlistPosition: Number.MAX_SAFE_INTEGER,
            videoId: request.videoId,
            title: 'Practice',
          },
          { playlistItemId: 'item-A', playlistPosition: 1, videoId: request.videoId, title: null },
          { playlistItemId: 'item-C', playlistPosition: 9, videoId: request.videoId, title: null },
        ],
        nextPageToken: 'next',
      }),
    )
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlistItems.list',
      authMethod,
      hasPageToken: token !== undefined,
    })
    expect(listItems).toHaveBeenCalledTimes(1)
    const [params, options] = listItems.mock.calls[0]!
    expect(params).toStrictEqual({
      ...request,
      ...tokenParams,
      part: ['snippet'],
      maxResults: 50,
      fields: 'nextPageToken,items(id,snippet(playlistId,position,title,resourceId(kind,videoId)))',
    })
    expect(options).toMatchObject({ redirect: 'error', retry: false, responseType: 'stream' })
  })

  it.each(
    caseRows(cases.empty, {
      missingToken: { body: { items: [] }, nextPageToken: null },
      nullToken: { body: { items: [], nextPageToken: null }, nextPageToken: null },
      nextToken: { body: { items: [], nextPageToken: pageToken }, nextPageToken: pageToken },
    }),
  )('$name', async ({ data: { body, nextPageToken } }) => {
    requestApi.mockResolvedValueOnce(success(body))
    expect(await fetchPlaylistItemCandidatesPage(request, client, 'api-key', signal)).toStrictEqual(
      success({ items: [], nextPageToken }),
    )
    expect(requestApi).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.invalidPage, {
      missingItems: { body: {}, path: '$.items' },
      nullItems: { body: { items: null }, path: '$.items' },
      emptyToken: { body: { items: [first], nextPageToken: '' }, path: '$.nextPageToken' },
      numericToken: { body: { items: [first], nextPageToken: 1 }, path: '$.nextPageToken' },
    }),
  )('$name', async ({ data: { body, path } }) => {
    requestApi.mockResolvedValueOnce(success(body))
    const result = await fetchPlaylistItemCandidatesPage(request, client, 'api-key', signal)
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
  })

  it.each(
    caseRows(cases.invalidRow, {
      missingId: { row: { snippet }, path: 'id' },
      emptyId: { row: { id: '', snippet }, path: 'id' },
      missingSnippet: { row: { id: 'item-B' }, path: 'snippet' },
      missingPlaylist: {
        row: { id: 'item-B', snippet: { resourceId, position: 1 } },
        path: 'snippet.playlistId',
      },
      missingResource: {
        row: { id: 'item-B', snippet: { playlistId: request.playlistId, position: 1 } },
        path: 'snippet.resourceId',
      },
      wrongKind: {
        row: {
          id: 'item-B',
          snippet: { ...snippet, resourceId: { ...resourceId, kind: 'youtube#channel' } },
        },
        path: 'snippet.resourceId.kind',
      },
      missingVideo: {
        row: { id: 'item-B', snippet: { ...snippet, resourceId: { kind: 'youtube#video' } } },
        path: 'snippet.resourceId.videoId',
      },
      missingPosition: {
        row: { id: 'item-B', snippet: { playlistId: request.playlistId, resourceId } },
        path: 'snippet.position',
      },
      negativePosition: {
        row: { id: 'item-B', snippet: { ...snippet, position: -1 } },
        path: 'snippet.position',
      },
      fractionalPosition: {
        row: { id: 'item-B', snippet: { ...snippet, position: 1.5 } },
        path: 'snippet.position',
      },
      unsafePosition: {
        row: { id: 'item-B', snippet: { ...snippet, position: Number.MAX_SAFE_INTEGER } },
        path: 'snippet.position',
      },
      invalidTitle: {
        row: { id: 'item-B', snippet: { ...snippet, title: 42 } },
        path: 'snippet.title',
      },
    }),
  )('$name', async ({ data: { row, path } }) => {
    requestApi.mockResolvedValueOnce(success({ items: [first, row] }))
    const result = await fetchPlaylistItemCandidatesPage(request, client, 'oauth', signal)
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items.1.' + path }])
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.mismatch, {
      playlist: { ...snippet, playlistId: 'PLother' },
      video: { ...snippet, resourceId: { ...resourceId, videoId: YTF.VIDEO_ID.MISSING } },
    }),
  )('$name', async ({ data }) => {
    requestApi.mockResolvedValueOnce(success({ items: [first, { id: 'item-B', snippet: data }] }))
    const result = await fetchPlaylistItemCandidatesPage(request, client, 'api-key', signal)
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.tokenFailure), async () => {
    const raw = { error: { errors: [{ reason: 'invalidPageToken' }] } }
    listItems.mockResolvedValueOnce({ status: 400, data: Readable.from([JSON.stringify(raw)]) })
    const result = await fetchPlaylistItemCandidatesPage(
      { ...request, pageToken },
      client,
      'oauth',
      signal,
    )
    const settled = requestApi.mock.settledResults[0]
    assert(settled?.type === 'fulfilled')
    const upstream = expectFailureResult(settled.value)
    const error = expectFailureResult(result)
    expect(upstream.code).toBe(2008)
    expect(error.code).toBe(3006)
    expect(error.cause).toBe(upstream)
    expect(listItems).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.otherFailure), async () => {
    const original = failure(EN.PLAYLIST_UNAVAILABLE, {
      params: { httpStatus: 403, reason: 'access-denied' },
    })
    requestApi.mockResolvedValueOnce(original)
    expect(await fetchPlaylistItemCandidatesPage(request, client, 'api-key', signal)).toBe(original)
    expect(requestApi).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before dispatch')
    await expect(
      fetchPlaylistItemCandidatesPage(request, client, 'api-key', AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(requestApi).not.toHaveBeenCalled()
    expect(listItems).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      success: success({ items: [] }),
      failure: failure(EN.INPUT_INVALID_PLAYLIST_CURSOR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during the request')
    requestApi.mockResolvedValueOnce(data)
    const pending = fetchPlaylistItemCandidatesPage(
      { ...request, pageToken },
      client,
      'api-key',
      controller.signal,
    )
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(requestApi).toHaveBeenCalledTimes(1)
  })
})

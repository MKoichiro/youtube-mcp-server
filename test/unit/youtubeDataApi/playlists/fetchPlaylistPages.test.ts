import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#src/result/index'
import {
  fetchMyPlaylistsPage,
  fetchPlaylistItemsPage,
  type PlaylistPageRequest,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import {
  parseMyPlaylistsResponse,
  parsePlaylistItemsResponse,
} from '#src/youtubeDataApi/playlists/parsePlaylistResponses'
import {
  requestYoutubeApi,
  type YoutubeApiStreamResponse,
} from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows } from '#test/cases/helpers'
import { fetchPlaylistPagesSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistPages'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi', { spy: true })
vi.mock('#src/youtubeDataApi/playlists/parsePlaylistResponses', { spy: true })

const cases = fetchPlaylistPagesSuite.cases
const requestApi = vi.mocked(requestYoutubeApi)
const parsePlaylists = vi.mocked(parseMyPlaylistsResponse)
const parseItems = vi.mocked(parsePlaylistItemsResponse)
const methods = { playlists: 'playlists.list', items: 'playlistItems.list' } as const
type Method = (typeof methods)[keyof typeof methods]

const playlistId = 'PL_a-b'
const pageToken = ' +/次=\n'
const videoId = YTF.VIDEO_ID.DEFAULT
const client = youtube({ version: 'v3' })
type StreamList<Params> = (
  params: Params,
  options: StreamMethodOptions,
) => Promise<YoutubeApiStreamResponse>
const playlists: { list: StreamList<youtube_v3.Params$Resource$Playlists$List> } = client.playlists
const items: { list: StreamList<youtube_v3.Params$Resource$Playlistitems$List> } =
  client.playlistItems
const unexpected = new Error('Unexpected SDK request')
const listPlaylists = vi.spyOn(playlists, 'list').mockRejectedValue(unexpected)
const listItems = vi.spyOn(items, 'list').mockRejectedValue(unexpected)
const listVideos = vi.spyOn(client.videos, 'list').mockImplementation(() => {
  throw unexpected
})

/**
 * テストで指定した API に対応するページ取得関数を呼ぶ．
 *
 * @param method - 取得する一覧の SDK メソッド名．
 * @param request - ページサイズと続きの場合のページトークン．
 * @param signal - その要求を中止するシグナル．
 * @returns 対応する取得関数の結果で解決する Promise．
 * @throws 要求を中止した場合は中止理由で Promise が拒否される．
 */
const fetchPage = (method: Method, request: PlaylistPageRequest, signal: AbortSignal) =>
  method === 'playlists.list'
    ? fetchMyPlaylistsPage(request, client, signal)
    : fetchPlaylistItemsPage({ ...request, playlistId }, client, signal)

beforeEach(() => {
  vi.clearAllMocks()
})

describe('fetchPlaylistPages', () => {
  it.each(
    caseRows(cases.fetch, {
      firstPlaylists: { method: methods.playlists, continued: false },
      nextPlaylists: { method: methods.playlists, continued: true },
      firstItems: { method: methods.items, continued: false },
      nextItems: { method: methods.items, continued: true },
    }),
  )('$name', async ({ data: { method, continued } }) => {
    const isMine = method === methods.playlists
    const tokenParams = continued ? { pageToken } : {}
    const signal = new AbortController().signal
    const sdkSignal = new AbortController().signal
    const sdkOptions: StreamMethodOptions = {
      signal: sdkSignal,
      retry: false,
      responseType: 'stream',
      validateStatus: () => true,
      redirect: 'follow',
    }
    const sdkResponse = { status: 200, data: Readable.from([]) }
    const sdk = isMine ? listPlaylists : listItems
    sdk.mockResolvedValueOnce(sdkResponse)
    const raw = isMine
      ? { items: [{ id: playlistId, contentDetails: { itemCount: 0 } }], nextPageToken: 'next' }
      : { items: [{ id: 'entry', snippet: { title: '動画', resourceId: { videoId } } }] }
    requestApi.mockImplementationOnce(async (call) => {
      expect(await call(sdkOptions)).toBe(sdkResponse)
      return success(raw)
    })

    const result = await fetchPage(method, { pageSize: 3, ...tokenParams }, signal)

    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method,
      hasPageToken: continued,
    })
    expect(requestApi.mock.calls[0]?.[1]).toBe(signal)
    const params = isMine
      ? {
          mine: true,
          part: ['snippet', 'contentDetails'],
          fields: 'nextPageToken,items(id,snippet/title,contentDetails/itemCount)',
        }
      : {
          playlistId,
          part: ['snippet'],
          fields: 'nextPageToken,items(snippet(title,resourceId/videoId))',
        }
    expect(sdk.mock.calls).toStrictEqual([
      [
        { ...params, maxResults: 3, ...tokenParams },
        { ...sdkOptions, redirect: 'error' },
      ],
    ])
    expect(sdk.mock.calls[0]?.[1].signal).toBe(sdkSignal)
    expect(sdkOptions.redirect).toBe('follow')
    expect(isMine ? listItems : listPlaylists).not.toHaveBeenCalled()
    expect(listVideos).not.toHaveBeenCalled()

    const parser = isMine ? parsePlaylists : parseItems
    expect(parser).toHaveBeenCalledExactlyOnceWith(raw)
    expect(parser.mock.calls[0]?.[0]).toBe(raw)
    expect(isMine ? parseItems : parsePlaylists).not.toHaveBeenCalled()
    expect(result).toBe(parser.mock.results[0]?.value)
    expect(result).toStrictEqual({
      ok: true,
      data: isMine
        ? { playlists: [{ playlistId, title: null, itemCount: 0 }], nextPageToken: 'next' }
        : { items: [{ videoId, title: '動画' }], nextPageToken: null },
    })
  })

  it.each(caseRows(cases.fetchFailure, methods))('$name', async ({ data: method }) => {
    const result = failure('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 401 } })
    requestApi.mockResolvedValueOnce(result)
    await expect(fetchPage(method, { pageSize: 1 }, new AbortController().signal)).resolves.toBe(
      result,
    )
    expect(parsePlaylists).not.toHaveBeenCalled()
    expect(parseItems).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.invalidResponse, methods))('$name', async ({ data: method }) => {
    requestApi.mockResolvedValueOnce(success({ items: null }))
    const result = await fetchPage(method, { pageSize: 1 }, new AbortController().signal)
    const parser = method === methods.playlists ? parsePlaylists : parseItems
    expect(result).toBe(parser.mock.results[0]?.value)
    const error = expectFailureResult(result)
    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items' }])
  })

  it.each(caseRows(cases.preAborted, methods))('$name', async ({ data: method }) => {
    const reason = new Error('Already cancelled')
    await expect(fetchPage(method, { pageSize: 1 }, AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(listPlaylists).not.toHaveBeenCalled()
    expect(listItems).not.toHaveBeenCalled()
    expect(parsePlaylists).not.toHaveBeenCalled()
    expect(parseItems).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.completedFetch, {
      playlistsSuccess: { method: methods.playlists, response: success({ items: [] }) },
      playlistsFailure: { method: methods.playlists, response: failure('YOUTUBE_NETWORK_ERROR') },
      itemsSuccess: { method: methods.items, response: success({ items: [] }) },
      itemsFailure: { method: methods.items, response: failure('YOUTUBE_NETWORK_ERROR') },
    }),
  )('$name', async ({ data: { method, response } }) => {
    const controller = new AbortController()
    const reason = { operation: 'cancel' }
    requestApi.mockResolvedValueOnce(response)
    const pending = fetchPage(method, { pageSize: 1 }, controller.signal)
    // await の継続が実行される前に，解決済みの取得結果と中止を競合させる．
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(requestApi).toHaveBeenCalledTimes(1)
    expect(parsePlaylists).not.toHaveBeenCalled()
    expect(parseItems).not.toHaveBeenCalled()
  })
})

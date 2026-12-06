import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistItemForMove } from '#src/youtubeDataApi/playlists/fetchPlaylistItemForMove'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistItemForMoveSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistItemForMove'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi', { spy: true })

const cases = fetchPlaylistItemForMoveSuite.cases
const requestApi = vi.mocked(requestYoutubeApi)
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const playlistId = 'PLstudy'
const playlistItemId = 'item.B_2'
const resourceId = { kind: 'youtube#video', videoId: '01234567890' }
const snippet = { playlistId, resourceId }
const item = { id: playlistItemId, snippet }
const otherOccurrence = { id: 'item-A', snippet }
const signal = new AbortController().signal

beforeEach(() => {
  vi.clearAllMocks()
  send.mockReset()
})

describe('fetchPlaylistItemForMove', () => {
  it.each(
    caseRows(cases.lookup, {
      found: {
        body: { items: [{ ...item, snippet: { ...snippet, position: 4 }, etag: 'unused' }] },
        expected: { kind: 'found', item },
      },
      empty: { body: { items: [], nextPageToken: null }, expected: { kind: 'notFound' } },
      different: {
        body: { items: [{ ...item, snippet: { ...snippet, playlistId: 'PLother' } }] },
        expected: { kind: 'differentPlaylist' },
      },
    }),
  )('$name', async ({ data: { body, expected } }) => {
    send.mockResolvedValueOnce(Response.json(body))
    expect(
      await fetchPlaylistItemForMove(playlistId, playlistItemId, client, signal),
    ).toStrictEqual(success(expected))
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlistItems.list',
      authMethod: 'oauth',
      hasPageToken: false,
    })
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.pathname).toBe('/youtube/v3/playlistItems')
    expect(target.searchParams.getAll('id')).toStrictEqual([playlistItemId])
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
      id: playlistItemId,
      part: 'snippet',
      maxResults: '2',
      fields: 'nextPageToken,items(id,snippet(playlistId,resourceId(kind,videoId)))',
    })
    expect(options?.method).toBe('GET')
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it.each(
    caseRows(cases.invalidPage, {
      missingItems: { body: {}, path: '$.items' },
      multiple: { body: { items: [item, otherOccurrence] }, path: '$.items' },
      wrongOccurrence: { body: { items: [otherOccurrence] }, path: '$.items.0.id' },
      continuedMatch: { body: { items: [item], nextPageToken: 'next' }, path: '$.nextPageToken' },
      continuedEmpty: { body: { items: [], nextPageToken: 'next' }, path: '$.nextPageToken' },
    }),
  )('$name', async ({ data: { body, path } }) => {
    send.mockResolvedValueOnce(Response.json(body))
    const result = await fetchPlaylistItemForMove(playlistId, playlistItemId, client, signal)
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
    expect(result).not.toHaveProperty('data')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.invalidItem, {
      missingId: { row: { snippet }, path: 'id' },
      missingSnippet: { row: { id: playlistItemId }, path: 'snippet' },
      missingPlaylist: { row: { ...item, snippet: { resourceId } }, path: 'snippet.playlistId' },
      invalidPlaylist: {
        row: { ...item, snippet: { ...snippet, playlistId: 'bad/id' } },
        path: 'snippet.playlistId',
      },
      missingReference: { row: { ...item, snippet: { playlistId } }, path: 'snippet.resourceId' },
      missingKind: {
        row: { ...item, snippet: { playlistId, resourceId: { videoId: resourceId.videoId } } },
        path: 'snippet.resourceId.kind',
      },
      wrongKind: {
        row: {
          ...item,
          snippet: { playlistId, resourceId: { ...resourceId, kind: 'youtube#channel' } },
        },
        path: 'snippet.resourceId.kind',
      },
      missingVideo: {
        row: { ...item, snippet: { playlistId, resourceId: { kind: resourceId.kind } } },
        path: 'snippet.resourceId.videoId',
      },
      invalidVideo: {
        row: { ...item, snippet: { playlistId, resourceId: { ...resourceId, videoId: 'short' } } },
        path: 'snippet.resourceId.videoId',
      },
    }),
  )('$name', async ({ data: { row, path } }) => {
    send.mockResolvedValueOnce(Response.json({ items: [row] }))
    const result = await fetchPlaylistItemForMove(playlistId, playlistItemId, client, signal)
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items.0.' + path }])
    expect(result).not.toHaveProperty('data')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.requestFailure), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }),
    )
    const result = await fetchPlaylistItemForMove(playlistId, playlistItemId, client, signal)
    const settled = requestApi.mock.settledResults[0]
    assert(settled?.type === 'fulfilled')
    expect(result).toBe(settled.value)
    expect(expectFailureResult(result).name).toBe(EN.YOUTUBE_QUOTA_EXCEEDED)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before lookup')
    await expect(
      fetchPlaylistItemForMove(playlistId, playlistItemId, client, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(requestApi).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      success: success({ items: [item] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during lookup')
    requestApi.mockResolvedValueOnce(data)
    const pending = fetchPlaylistItemForMove(playlistId, playlistItemId, client, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(requestApi).toHaveBeenCalledTimes(1)
  })
})

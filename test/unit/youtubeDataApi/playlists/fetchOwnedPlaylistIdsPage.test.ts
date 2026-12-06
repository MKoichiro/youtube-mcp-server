import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchOwnedPlaylistIdsPage } from '#src/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchOwnedPlaylistIdsPageSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi', { spy: true })

const cases = fetchOwnedPlaylistIdsPageSuite.cases
const requestApi = vi.mocked(requestYoutubeApi)
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const continuation = 'next +/='

beforeEach(() => {
  vi.clearAllMocks()
  send.mockReset()
})

describe('fetchOwnedPlaylistIdsPage', () => {
  it.each(
    caseRows(cases.request, {
      first: {
        token: undefined,
        response: {
          items: [{ id: 'one_1', snippet: { title: 'extra' } }, { id: 'two-2' }],
          nextPageToken: continuation,
        },
        page: { items: [{ id: 'one_1' }, { id: 'two-2' }], nextPageToken: continuation },
      },
      next: { token: continuation, response: { items: [] }, page: { items: [] } },
      last: {
        token: continuation,
        response: { items: [{ id: 'last' }], nextPageToken: null },
        page: { items: [{ id: 'last' }], nextPageToken: null },
      },
    }),
  )('$name', async ({ data: { token, response, page } }) => {
    const signal = new AbortController().signal
    send.mockResolvedValueOnce(Response.json(response))

    expect(await fetchOwnedPlaylistIdsPage(token, client, signal)).toStrictEqual(success(page))
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlists.list',
      authMethod: 'oauth',
      hasPageToken: token !== undefined,
    })
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.pathname).toBe('/youtube/v3/playlists')
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
      mine: 'true',
      part: 'id',
      fields: 'nextPageToken,items(id)',
      maxResults: '50',
      ...(token === undefined ? {} : { pageToken: token }),
    })
    expect(options?.method).toBe('GET')
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it.each(
    caseRows(cases.countRequest, {
      first: { token: undefined, count: 0, nextPageToken: continuation },
      next: { token: continuation, count: 5, nextPageToken: null },
    }),
  )('$name', async ({ data: { token, count, nextPageToken } }) => {
    const item = { id: 'PLstudy', contentDetails: { itemCount: count } }
    send.mockResolvedValueOnce(
      Response.json({ items: [{ ...item, snippet: { title: 'extra' } }], nextPageToken }),
    )
    const signal = new AbortController().signal
    const result = await fetchOwnedPlaylistIdsPage(token, client, signal, 'itemCount')

    expect(result).toStrictEqual(success({ items: [item], nextPageToken }))
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlists.list',
      authMethod: 'oauth',
      hasPageToken: token !== undefined,
    })
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.pathname).toBe('/youtube/v3/playlists')
    expect(target.searchParams.getAll('part')).toStrictEqual(['id', 'contentDetails'])
    target.searchParams.delete('part')
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
      mine: 'true',
      fields: 'nextPageToken,items(id,contentDetails/itemCount)',
      maxResults: '50',
      ...(token === undefined ? {} : { pageToken: token }),
    })
    expect(options?.method).toBe('GET')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it.each(
    caseRows(cases.invalidCount, {
      missingDetails: { item: {}, path: '$.items.1.contentDetails' },
      nullDetails: { item: { contentDetails: null }, path: '$.items.1.contentDetails' },
      missingCount: { item: { contentDetails: {} }, path: '$.items.1.contentDetails.itemCount' },
      nullCount: {
        item: { contentDetails: { itemCount: null } },
        path: '$.items.1.contentDetails.itemCount',
      },
      stringCount: {
        item: { contentDetails: { itemCount: '5' } },
        path: '$.items.1.contentDetails.itemCount',
      },
      negative: {
        item: { contentDetails: { itemCount: -1 } },
        path: '$.items.1.contentDetails.itemCount',
      },
      fractional: {
        item: { contentDetails: { itemCount: 1.5 } },
        path: '$.items.1.contentDetails.itemCount',
      },
      unsafe: {
        item: { contentDetails: { itemCount: Number.MAX_SAFE_INTEGER + 1 } },
        path: '$.items.1.contentDetails.itemCount',
      },
    }),
  )('$name', async ({ data: { item, path } }) => {
    send.mockResolvedValueOnce(
      Response.json({
        items: [
          { id: 'one', contentDetails: { itemCount: 0 } },
          { id: 'two', ...item },
        ],
      }),
    )
    const result = await fetchOwnedPlaylistIdsPage(
      undefined,
      client,
      new AbortController().signal,
      'itemCount',
    )

    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.invalid, {
      noItems: { page: {}, path: '$.items' },
      missingId: { page: { items: [{ id: 'one' }, {}] }, path: '$.items.1.id' },
      nullId: { page: { items: [{ id: null }] }, path: '$.items.0.id' },
      invalidId: { page: { items: [{ id: 'not an ID' }] }, path: '$.items.0.id' },
      emptyToken: { page: { items: [], nextPageToken: '' }, path: '$.nextPageToken' },
      numericToken: { page: { items: [], nextPageToken: 10 }, path: '$.nextPageToken' },
    }),
  )('$name', async ({ data: { page, path } }) => {
    requestApi.mockResolvedValueOnce(success(page))
    const result = await fetchOwnedPlaylistIdsPage(undefined, client, new AbortController().signal)
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
  })

  it(caseTitle(cases.tokenFailure), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'invalidPageToken' }] } }, { status: 400 }),
    )

    const result = await fetchOwnedPlaylistIdsPage(
      continuation,
      client,
      new AbortController().signal,
    )
    const error = expectFailureResult(result)
    const settled = requestApi.mock.settledResults[0]
    assert(settled?.type === 'fulfilled')
    const upstream = expectFailureResult(settled.value)
    expect(upstream.name).toBe(EN.INPUT_INVALID_PLAYLIST_CURSOR)
    expect(upstream.code).toBe(2008)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(error.cause).toBe(upstream)
    expect(error.params).toStrictEqual({})
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.otherFailure), async () => {
    const original = failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } })
    requestApi.mockResolvedValueOnce(original)
    await expect(
      fetchOwnedPlaylistIdsPage(continuation, client, new AbortController().signal),
    ).resolves.toBe(original)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before dispatch')
    await expect(
      fetchOwnedPlaylistIdsPage(undefined, client, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      success: success({ items: [] }),
      failure: failure(EN.INPUT_INVALID_PLAYLIST_CURSOR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = { operation: 'cancel' }
    requestApi.mockResolvedValueOnce(data)
    const pending = fetchOwnedPlaylistIdsPage(continuation, client, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
  })
})

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchLikedPlaylistIdSuite } from '#test/cases/integration/youtubeDataApi/channels/fetchLikedPlaylistId'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = fetchLikedPlaylistIdSuite.cases
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const channelId = 'selected-channel'
const item = { id: channelId, contentDetails: { relatedPlaylists: { likes: 'LL123' } } }

beforeEach(() => {
  send.mockReset()
})

describe('fetchLikedPlaylistId', () => {
  it(caseTitle(cases.request), async () => {
    send.mockResolvedValueOnce(Response.json({ items: [item], pageInfo: { totalResults: 1 } }))

    const result = await fetchLikedPlaylistId(channelId, client, new AbortController().signal)

    expect(result).toStrictEqual(success('LL123'))
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.origin).toBe('https://youtube.googleapis.com')
    expect(target.pathname).toBe('/youtube/v3/channels')
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
      mine: 'true',
      part: 'contentDetails',
      maxResults: '2',
      fields:
        'items(id,contentDetails/relatedPlaylists/likes),nextPageToken,prevPageToken,pageInfo/totalResults',
    })
    expect(options?.method).toBe('GET')
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it.each(
    caseRows(cases.channel, {
      nextPage: {
        body: { items: [item], nextPageToken: 'more' },
        name: EN.AUTH_CHANNEL_UNCONFIRMED,
        code: 3205,
      },
      different: {
        body: { items: [{ ...item, id: 'other' }] },
        name: EN.AUTH_CHANNEL_TOKEN_MISMATCH,
        code: 3211,
      },
      missing: {
        body: { items: [{ id: channelId }] },
        name: EN.LIKED_PLAYLIST_ID_UNAVAILABLE,
        code: 3234,
      },
    }),
  )('$name', async ({ data: { body, name, code } }) => {
    send.mockResolvedValueOnce(Response.json(body))
    const result = await fetchLikedPlaylistId(channelId, client, new AbortController().signal)
    expectAuthFailure(result, name, code)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: { status: 401, reason: 'keyInvalid', name: EN.YOUTUBE_HTTP_ERROR, code: 3003 },
      invalidPageToken: {
        status: 400,
        reason: 'invalidPageToken',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
      },
      quota: { status: 403, reason: 'quotaExceeded', name: EN.YOUTUBE_QUOTA_EXCEEDED, code: 3007 },
    }),
  )('$name', async ({ data: { status, reason, name, code } }) => {
    send.mockResolvedValueOnce(Response.json({ error: { errors: [{ reason }] } }, { status }))
    const result = await fetchLikedPlaylistId(channelId, client, new AbortController().signal)
    expectAuthFailure(result, name, code, { httpStatus: status })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('cancelled before lookup')
    await expect(fetchLikedPlaylistId(channelId, client, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abortedDuringRequest), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during lookup')
    send.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(Response.json({ items: [item] }))
    })
    await expect(fetchLikedPlaylistId(channelId, client, controller.signal)).rejects.toBe(reason)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

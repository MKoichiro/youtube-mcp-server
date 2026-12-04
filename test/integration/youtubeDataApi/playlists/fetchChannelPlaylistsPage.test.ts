import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchChannelPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchChannelPlaylistsPageSuite } from '#test/cases/integration/youtubeDataApi/playlists/fetchChannelPlaylistsPage'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = fetchChannelPlaylistsPageSuite.cases
const page = { channelId: 'UC' + 'a'.repeat(22), pageSize: 4 }
const token = ' +/次='
const playlistPath = '/youtube/v3/playlists'
const publicRow = {
  id: 'PL_first',
  snippet: { title: 'Study' },
  contentDetails: { itemCount: 0 },
  status: { privacyStatus: 'public' },
}
const privateRow = { snippet: { title: 'private title' }, status: { privacyStatus: 'private' } }
const unlistedRow = { snippet: { title: 'unlisted title' }, status: { privacyStatus: 'unlisted' } }

/**
 * Point the API-key SDK client at a new loopback endpoint for this test.
 *
 * @param handler - Listener supplying the upstream response for each recorded request.
 * @returns The local server and its API-key client.
 * @throws Rejects if the server cannot listen.
 */
const startFixture = async (handler: RequestListener) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { server, client }
}

describe('fetchChannelPlaylistsPage', () => {
  it(caseTitle(cases.pages), async () => {
    const authorizationHeaders: (string | undefined)[] = []
    const { server, client } = await startFixture((request, response) => {
      authorizationHeaders.push(request.headers.authorization)
      const next = new URL(request.url ?? '/', 'http://localhost').searchParams.has('pageToken')
      const body = next
        ? { items: [publicRow, privateRow, { ...publicRow, id: 'PL_second' }] }
        : { items: [privateRow, unlistedRow], nextPageToken: token }
      response.end(JSON.stringify(body))
    })
    const signal = new AbortController().signal

    const first = await fetchChannelPlaylistsPage(page, client, signal)
    expect(first).toStrictEqual(success({ playlists: [], nextPageToken: token }))
    expect(server.requests).toHaveLength(1)

    const last = await fetchChannelPlaylistsPage({ ...page, pageToken: token }, client, signal)
    expect(last).toStrictEqual(
      success({
        playlists: [
          { playlistId: 'PL_first', title: 'Study', itemCount: 0 },
          { playlistId: 'PL_second', title: 'Study', itemCount: 0 },
        ],
        nextPageToken: null,
      }),
    )
    expect(authorizationHeaders).toStrictEqual([undefined, undefined])
    expect(server.requests).toHaveLength(2)
    for (const [index, { method, url }] of server.requests.entries()) {
      expect(method).toBe('GET')
      expect(url.pathname).toBe(playlistPath)
      const query = new URLSearchParams(url.search)
      expect(query.getAll('part')).toStrictEqual(['snippet', 'status', 'contentDetails'])
      query.delete('part')
      expect(query.size).toBe(index === 0 ? 4 : 5)
      expect(Object.fromEntries(query)).toStrictEqual({
        key: YTF.API_KEY.DUMMY,
        channelId: page.channelId,
        maxResults: '4',
        fields:
          'nextPageToken,items(id,snippet/title,status/privacyStatus,contentDetails/itemCount)',
        ...(index === 0 ? {} : { pageToken: token }),
      })
    }
  })

  it(caseTitle(cases.empty), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items: [] }))
    })
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    expect(result).toStrictEqual(success({ playlists: [], nextPageToken: null }))
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.unknownPrivacy), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(
        JSON.stringify({ items: [publicRow, { id: 'PL_unknown' }], nextPageToken: token }),
      )
    })
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    const error = expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006, {
      reason: 'unverified-playlist-privacy',
    })
    expect(error.message).toBe('Could not verify the privacy status of a playlist.')
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.unavailable, {
      missing: {
        status: 404,
        upstream: 'channelNotFound',
        reason: 'Channel not found. Check the channel ID, handle, or URL',
      },
      closed: { status: 403, upstream: 'channelClosed', reason: 'The requested channel is closed' },
      suspended: {
        status: 403,
        upstream: 'channelSuspended',
        reason: 'The requested channel is suspended',
      },
    }),
  )('$name', async ({ data: { status, upstream, reason } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status).end(JSON.stringify({ error: { errors: [{ reason: upstream }] } }))
    })
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    const error = expectAuthFailure(result, EN.PUBLIC_CHANNEL_UNAVAILABLE, 3235, { reason })
    expect(error.message).toBe(reason + '.')
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.rejection, {
      first: {
        request: page,
        status: 400,
        reason: 'invalidPageToken',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
        params: { httpStatus: 400 },
      },
      continuation: {
        request: { ...page, pageToken: token },
        status: 400,
        reason: 'invalidPageToken',
        name: EN.INPUT_INVALID_PLAYLIST_CURSOR,
        code: 2008,
        params: {},
      },
      quota: {
        request: page,
        status: 403,
        reason: 'quotaExceeded',
        name: EN.YOUTUBE_QUOTA_EXCEEDED,
        code: 3007,
        params: { httpStatus: 403 },
      },
    }),
  )('$name', async ({ data: { request, status, reason, name, code, params } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response
        .writeHead(status)
        .end(JSON.stringify({ error: { message: 'private failure', errors: [{ reason }] } }))
    })
    const result = await fetchChannelPlaylistsPage(request, client, new AbortController().signal)
    const error = expectAuthFailure(result, name, code, params)
    expect(error.message).not.toContain('private failure')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.invalidJson), async () => {
    const { server, client } = await startFixture((_request, response) => response.end('{'))
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_BODY_ERROR, 3004)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.network), async () => {
    const { server, client } = await startFixture((request) => request.socket.destroy())
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.redirect), async () => {
    const { server, client } = await startFixture((request, response) => {
      if (request.url === '/redirect-target') {
        response.end(JSON.stringify({ items: [] }))
        return
      }
      response.writeHead(307, { location: '/redirect-target' }).end()
    })
    const result = await fetchChannelPlaylistsPage(page, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual([playlistPath])
  })

  it(caseTitle(cases.beforeAbort), async () => {
    const { server, client } = await startFixture((_request, response) => response.end())
    const reason = new Error('cancelled before sending')
    await expect(fetchChannelPlaylistsPage(page, client, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.duringAbort), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during listing')
    const { server, client } = await startFixture((_request, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [] }))
    })
    await expect(fetchChannelPlaylistsPage(page, client, controller.signal)).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
  })
})

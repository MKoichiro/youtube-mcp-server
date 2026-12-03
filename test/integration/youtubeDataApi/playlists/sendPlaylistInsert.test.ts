import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { addVideoToPlaylist } from '#src/youtubeDataApi/playlists/addVideoToPlaylist'
import { createPlaylist } from '#src/youtubeDataApi/playlists/createPlaylist'
import {
  type PlaylistInsertRequest,
  sendPlaylistInsert,
} from '#src/youtubeDataApi/playlists/sendPlaylistInsert'
import { caseRows } from '#test/cases/helpers'
import { playlistInsertHttpSuite } from '#test/cases/integration/youtubeDataApi/playlists/sendPlaylistInsert'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = playlistInsertHttpSuite.cases
const requests = {
  playlist: {
    request: {
      method: 'playlists.insert',
      body: { snippet: { title: 'Test playlist' }, status: { privacyStatus: 'private' } },
    },
    path: '/youtube/v3/playlists',
  },
  item: {
    request: {
      method: 'playlistItems.insert',
      body: {
        snippet: {
          playlistId: 'PL_target',
          resourceId: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT },
        },
      },
    },
    path: '/youtube/v3/playlistItems',
  },
} as const satisfies Record<string, { request: PlaylistInsertRequest; path: string }>

const fixtures: YoutubeHttpServer[] = []

/**
 * Collect a loopback server for cleanup even if a subsequent assertion fails.
 *
 * @param handler - Listener controlling this fixture's response.
 * @returns A server with all requests recorded in arrival order.
 */
const startServer = async (handler: RequestListener): Promise<YoutubeHttpServer> => {
  const server = await createYoutubeHttpServer(handler)
  fixtures.push(server)
  return server
}

/**
 * Use the real OAuth and YouTube SDK clients against the supplied HTTP endpoint.
 *
 * @param server - Local server accepting requests in place of YouTube.
 * @returns The selected channel and a local token refresh callback observable by the test.
 */
const createChannel = (server: YoutubeHttpServer) => {
  const auth = new OAuth2Client({
    credentials: { access_token: 'test-access-token' },
    useAuthRequestParameters: false,
  })
  // A refresh-capable client exposes accidental authorization replays without contacting Google.
  const refresh = vi.fn(() =>
    Promise.resolve({ access_token: 'test-refreshed-token', expiry_date: Date.now() + 3_600_000 }),
  )
  auth.refreshHandler = refresh
  const channel: ActiveChannelClient = {
    channelId: 'test-channel',
    youtubeClient: youtube({ version: 'v3', auth, rootUrl: server.rootUrl }),
    confirmStillActive: () => Promise.resolve(success(undefined)),
  }
  return { channel, refresh }
}

/**
 * Assert that the receiver saw exactly one request, using the intended method and path.
 *
 * @param server - Local endpoint that recorded the requests.
 * @param path - Resource path used by this insert method.
 */
const expectOnePost = (server: YoutubeHttpServer, path: string): void => {
  expect(server.requests.map(({ method, url }) => [method, url.pathname])).toEqual([['POST', path]])
}

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((server) => server.close()))
})

describe('playlist insert HTTP requests', () => {
  it.each(caseRows(cases.channelChanged, requests))('$name', async ({ data: { request } }) => {
    const server = await startServer((_request, response) => response.end())
    const { channel } = createChannel(server)
    const changed = failure(EN.AUTH_REGISTRATION_CHANGED)
    const result = await sendPlaylistInsert(
      request,
      { ...channel, confirmStillActive: () => Promise.resolve(changed) },
      new AbortController().signal,
    )

    expect(result).toStrictEqual({ kind: 'notExecuted', error: changed.error })
    expect(server.requests).toHaveLength(0)
  })

  it.each(caseRows(cases.cancelledBeforeDispatch, requests))(
    '$name',
    async ({ data: { request } }) => {
      const server = await startServer((_request, response) => response.end())
      const { channel } = createChannel(server)
      const reason = new Error('cancelled before sending')

      await expect(sendPlaylistInsert(request, channel, AbortSignal.abort(reason))).rejects.toBe(
        reason,
      )
      expect(server.requests).toHaveLength(0)
    },
  )

  for (const [group, status] of [
    [cases.unauthorized, 401],
    [cases.forbidden, 403],
  ] as const) {
    it.each(caseRows(group, requests))('$name', async ({ data: { request, path } }) => {
      const body = { error: { code: status } }
      const server = await startServer((_request, response) => {
        response.writeHead(status, { 'content-type': 'application/json' })
        response.end(JSON.stringify(body))
      })
      const { channel, refresh } = createChannel(server)
      const result = await sendPlaylistInsert(request, channel, new AbortController().signal)

      expect(result).toStrictEqual({ kind: 'rejected', method: request.method, status, body })
      expectOnePost(server, path)
      expect(refresh).not.toHaveBeenCalled()
    })
  }

  it.each(caseRows(cases.noContent, requests))('$name', async ({ data: { request, path } }) => {
    const server = await startServer((_request, response) => {
      response.writeHead(204)
      response.end()
    })
    const { channel } = createChannel(server)
    const signal = new AbortController().signal
    const result =
      request.method === 'playlists.insert'
        ? await createPlaylist(
            { title: request.body.snippet.title, privacyStatus: request.body.status.privacyStatus },
            channel,
            signal,
          )
        : await addVideoToPlaylist(
            {
              playlistId: request.body.snippet.playlistId,
              videoId: request.body.snippet.resourceId.videoId,
            },
            channel,
            signal,
          )

    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expectOnePost(server, path)
  })

  it.each(caseRows(cases.disconnected, requests))('$name', async ({ data: { request, path } }) => {
    const server = await startServer((incoming) => incoming.socket.destroy())
    const { channel } = createChannel(server)
    const result = await sendPlaylistInsert(request, channel, new AbortController().signal)

    expect(result).toStrictEqual({ kind: 'unconfirmed', method: request.method })
    expectOnePost(server, path)
  })

  it.each(caseRows(cases.unavailable, requests))('$name', async ({ data: { request, path } }) => {
    const server = await startServer((_request, response) => {
      response.writeHead(503, { 'content-type': 'application/json' })
      response.end('{}')
    })
    const { channel } = createChannel(server)
    const result = await sendPlaylistInsert(request, channel, new AbortController().signal)

    expect(result).toStrictEqual({ kind: 'unconfirmed', method: request.method })
    expectOnePost(server, path)
  })

  for (const [group, status] of [
    [cases.temporaryRedirect, 307],
    [cases.permanentRedirect, 308],
  ] as const) {
    it.each(caseRows(group, requests))('$name', async ({ data: { request, path } }) => {
      const destination = await startServer((_request, response) =>
        response.end('{"id":"PL_redirect"}'),
      )
      const origin = await startServer((_request, response) => {
        response.writeHead(status, { location: destination.rootUrl })
        response.end()
      })
      const { channel } = createChannel(origin)
      const result = await sendPlaylistInsert(request, channel, new AbortController().signal)

      expect(result).toStrictEqual({ kind: 'unconfirmed', method: request.method })
      expectOnePost(origin, path)
      expect(destination.requests).toHaveLength(0)
    })
  }
})

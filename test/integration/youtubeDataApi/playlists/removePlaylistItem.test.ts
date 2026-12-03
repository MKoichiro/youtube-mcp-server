import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { confirmActiveChannel } from '#src/auth/channelAccess/confirmActiveChannel'
import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { removePlaylistItem } from '#src/youtubeDataApi/playlists/removePlaylistItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { removePlaylistItemSuite } from '#test/cases/integration/youtubeDataApi/playlists/removePlaylistItem'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = removePlaylistItemSuite.cases
const firstId = 'item.C_12-xy+/='
const secondId = 'item-B'
const token = 'access-for-channel-a'

/**
 * Record every request at a loopback endpoint before producing its response.
 *
 * @param handler - Defines the endpoint's response or closes its socket.
 * @returns The local root URL and an assertion for the complete sequence of received requests.
 */
const startEndpoint = async (handler: RequestListener) => {
  const received: { authorization: string | undefined; body: string }[] = []
  const server = await createYoutubeHttpServer((request, response) => {
    request.setEncoding('utf8')
    let body = ''
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.once('end', () => {
      received.push({ authorization: request.headers.authorization, body })
      handler(request, response)
    })
  })
  onTestFinished(server.close)
  return {
    rootUrl: server.rootUrl,
    /**
     * Check that each OAuth DELETE has an empty body and a single query parameter.
     *
     * @param ids - Expected item IDs in request order. Empty means no request.
     * @returns No value.
     */
    expectDeletes(...ids: string[]) {
      expect(
        server.requests.map(({ method, url }) => [method, url.pathname, [...url.searchParams]]),
      ).toStrictEqual(ids.map((id) => ['DELETE', '/youtube/v3/playlistItems', [['id', id]]]))
      expect(received).toStrictEqual(
        ids.map(() => ({ authorization: `Bearer ${token}`, body: '' })),
      )
    },
  }
}

/**
 * Prepare channel A's SDK client and a real selection check reading a mutable store record.
 *
 * @param rootUrl - Loopback endpoint for all YouTube calls.
 * @returns The fixed client, its signal, the selectable store state and a spy on token refreshes.
 */
const prepareChannel = (rootUrl: string) => {
  const state = {
    version: 1,
    status: 'ready',
    clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
    activeChannelId: 'channel-a',
    channels: [
      { channelId: 'channel-a', displayName: 'First', refreshToken: 'refresh-a' },
      { channelId: 'channel-b', displayName: 'Second', refreshToken: 'refresh-b' },
    ],
  } satisfies AuthStoreState
  const signal = new AbortController().signal
  const read = () => Promise.resolve(success(JSON.stringify(state)))
  const auth = new OAuth2Client({
    credentials: { access_token: token },
    useAuthRequestParameters: false,
  })
  const refresh = vi.fn(() =>
    Promise.resolve({ access_token: 'refreshed-token', expiry_date: Date.now() + 3_600_000 }),
  )
  auth.refreshHandler = refresh
  const channelId = state.activeChannelId
  const channel = {
    channelId,
    youtubeClient: youtube({ version: 'v3', auth, rootUrl, universeDomain: DEFAULT_UNIVERSE }),
    confirmStillActive: vi.fn(() => confirmActiveChannel(read, channelId, signal)),
  } satisfies ActiveChannelClient
  return { channel, state, signal, refresh }
}

describe('removePlaylistItem', () => {
  it.each(caseRows(cases.selection, { changed: false, restored: true }))(
    '$name',
    async ({ data: restored }) => {
      const endpoint = await startEndpoint((_request, response) => response.writeHead(204).end())
      const { channel, state, signal } = prepareChannel(endpoint.rootUrl)

      expect(await removePlaylistItem(firstId, channel, signal)).toStrictEqual({
        status: 'removed',
      })
      state.activeChannelId = 'channel-b'
      if (restored) {
        state.activeChannelId = 'channel-a'
      }

      const result = await removePlaylistItem(secondId, channel, signal)
      expect(channel.confirmStillActive).toHaveBeenCalledTimes(2)
      if (restored) {
        expect(result).toStrictEqual({ status: 'removed' })
        endpoint.expectDeletes(firstId, secondId)
      } else {
        expect(result).toMatchObject({
          status: 'notExecuted',
          error: { name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
          scope: 'operation',
        })
        endpoint.expectDeletes(firstId)
      }
    },
  )

  it(caseTitle(cases.changedAfterCheck), async () => {
    const endpoint = await startEndpoint((_request, response) => response.writeHead(204).end())
    const { channel, state, signal } = prepareChannel(endpoint.rootUrl)
    const check = channel.confirmStillActive.getMockImplementation()!
    channel.confirmStillActive.mockImplementationOnce(async () => {
      const result = await check()
      state.activeChannelId = 'channel-b'
      return result
    })

    expect(await removePlaylistItem(firstId, channel, signal)).toStrictEqual({ status: 'removed' })
    expect(await removePlaylistItem(secondId, channel, signal)).toMatchObject({
      status: 'notExecuted',
      error: { name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      scope: 'operation',
    })
    expect(channel.confirmStillActive).toHaveBeenCalledTimes(2)
    endpoint.expectDeletes(firstId)
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: {
        status: 401,
        reason: 'unauthorized',
        outcome: 'failed',
        code: 3003,
        scope: 'operation',
      },
      forbidden: {
        status: 403,
        reason: 'playlistItemsNotAccessible',
        outcome: 'failed',
        code: 3305,
        scope: 'operation',
      },
      missing: {
        status: 404,
        reason: 'playlistItemNotFound',
        outcome: 'failed',
        code: 3306,
        scope: 'item',
      },
      unavailable: {
        status: 503,
        reason: 'backendError',
        outcome: 'unconfirmed',
        code: 3304,
        scope: 'operation',
      },
    }),
  )('$name', async ({ data: { status, reason, outcome, code, scope } }) => {
    const endpoint = await startEndpoint((_request, response) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { errors: [{ reason }] } }))
    })
    const { channel, signal, refresh } = prepareChannel(endpoint.rootUrl)
    const result = await removePlaylistItem(firstId, channel, signal)
    expect(result).toMatchObject({ status: outcome, error: { code }, scope })
    endpoint.expectDeletes(firstId)
    expect(refresh).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.disconnected), async () => {
    const endpoint = await startEndpoint((request) => request.socket.destroy())
    const { channel, signal } = prepareChannel(endpoint.rootUrl)
    const result = await removePlaylistItem(firstId, channel, signal)
    expect(result).toMatchObject({
      status: 'unconfirmed',
      error: { code: 3304 },
      scope: 'operation',
    })
    endpoint.expectDeletes(firstId)
  })

  it.each(caseRows(cases.redirect, { temporary: 307, permanent: 308 }))(
    '$name',
    async ({ data: status }) => {
      const destination = await startEndpoint((_request, response) => response.writeHead(204).end())
      const origin = await startEndpoint((_request, response) => {
        response.writeHead(status, { location: destination.rootUrl })
        response.end()
      })
      const { channel, signal } = prepareChannel(origin.rootUrl)
      const result = await removePlaylistItem(firstId, channel, signal)
      expect(result).toMatchObject({
        status: 'unconfirmed',
        error: { code: 3304 },
        scope: 'operation',
      })
      origin.expectDeletes(firstId)
      destination.expectDeletes()
    },
  )
})

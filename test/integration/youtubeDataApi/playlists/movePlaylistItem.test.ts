import type { ServerResponse } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { movePlaylistItem } from '#src/youtubeDataApi/playlists/movePlaylistItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { movePlaylistItemSuite } from '#test/cases/integration/youtubeDataApi/playlists/movePlaylistItem'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = movePlaylistItemSuite.cases
const token = 'access-for-channel-a'
const item = {
  id: 'item.C_12-xy+/=',
  snippet: {
    playlistId: 'PL_study',
    resourceId: { kind: 'youtube#video', videoId: '01234567890' },
  },
} as const

/**
 * Point the original channel's SDK client at a loopback server that records completed request bodies.
 *
 * @param respond - Sends a response or cancels the caller after the entire request has arrived.
 * @returns The channel and an assertion for the OAuth updates received by its endpoint.
 */
const startEndpoint = async (respond: (response: ServerResponse) => void) => {
  const received: { authorization: string | undefined; body: string }[] = []
  const server = await createYoutubeHttpServer((request, response) => {
    let body = ''
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.once('end', () => {
      received.push({ authorization: request.headers.authorization, body })
      respond(response)
    })
  })
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: token },
    useAuthRequestParameters: false,
  })
  const channel = {
    channelId: 'channel-a',
    youtubeClient: youtube({
      version: 'v3',
      auth,
      rootUrl: server.rootUrl,
      universeDomain: DEFAULT_UNIVERSE,
    }),
    confirmStillActive: vi
      .fn<ActiveChannelClient['confirmStillActive']>()
      .mockResolvedValue(success(undefined)),
  } satisfies ActiveChannelClient

  return {
    channel,
    /**
     * Compare the entire HTTP history, including the method, query, credentials and item resource.
     *
     * @param positions - Expected zero-based positions in order. An empty list expects no requests.
     * @returns No value.
     */
    expectUpdates: (...positions: number[]) => {
      expect(server.requests).toHaveLength(positions.length)
      for (const { method, url } of server.requests) {
        expect(method).toBe('PUT')
        expect(url.pathname).toBe('/youtube/v3/playlistItems')
        const query = new URLSearchParams(url.search)
        query.sort()
        expect([...query]).toStrictEqual([
          ['fields', 'id,snippet(playlistId,position)'],
          ['part', 'snippet'],
        ])
      }
      expect(
        received.map(({ authorization, body }) => ({
          authorization,
          body: JSON.parse(body) as unknown,
        })),
      ).toStrictEqual(
        positions.map((position) => ({
          authorization: `Bearer ${token}`,
          body: { id: item.id, snippet: { ...item.snippet, position } },
        })),
      )
    },
  }
}

describe('movePlaylistItem', () => {
  it(caseTitle(cases.samePosition), async () => {
    const { channel, expectUpdates } = await startEndpoint((response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify({
          id: item.id,
          snippet: { playlistId: item.snippet.playlistId, position: 1 },
        }),
      )
    })
    const { signal } = new AbortController()

    expect(await movePlaylistItem(item, 2, channel, signal)).toStrictEqual({
      status: 'moved',
      playlistPosition: 2,
    })
    expectUpdates(1)
    expect(await movePlaylistItem(item, 2, channel, signal)).toStrictEqual({
      status: 'moved',
      playlistPosition: 2,
    })
    expectUpdates(1, 1)
  })

  it(caseTitle(cases.changedSelection), async () => {
    const { channel, expectUpdates } = await startEndpoint((response) =>
      response.writeHead(204).end(),
    )
    channel.confirmStillActive.mockResolvedValueOnce(failure(EN.AUTH_REGISTRATION_CHANGED))

    const outcome = await movePlaylistItem(item, 2, channel, new AbortController().signal)
    expect(outcome).toMatchObject({ status: 'notExecuted', error: { code: 3210 } })
    expectUpdates()
  })

  it.each(
    caseRows(cases.http, {
      refused: { status: 400, reason: 'manualSortRequired', outcome: 'failed', code: 3310 },
      unavailable: { status: 503, reason: 'backendError', outcome: 'unconfirmed', code: 3304 },
    }),
  )('$name', async ({ data: { status, reason, outcome, code } }) => {
    const { channel, expectUpdates } = await startEndpoint((response) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { errors: [{ reason }] } }))
    })

    const result = await movePlaylistItem(item, 1, channel, new AbortController().signal)
    expect(result).toMatchObject({ status: outcome, error: { code } })
    expectUpdates(0)
  })

  it(caseTitle(cases.redirect), async () => {
    const destination = await createYoutubeHttpServer((_request, response) =>
      response.writeHead(204).end(),
    )
    onTestFinished(destination.close)
    const { channel, expectUpdates } = await startEndpoint((response) => {
      response.writeHead(307, { location: destination.rootUrl }).end()
    })

    const result = await movePlaylistItem(item, 1, channel, new AbortController().signal)
    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expectUpdates(0)
    expect(destination.requests).toHaveLength(0)
  })

  it(caseTitle(cases.abortAfterDispatch), async () => {
    const controller = new AbortController()
    const reason = new Error('Move canceled after dispatch')
    const { channel, expectUpdates } = await startEndpoint((response) => {
      controller.abort(reason)
      response.end()
    })

    await expect(movePlaylistItem(item, 2, channel, controller.signal)).rejects.toBe(reason)
    expectUpdates(1)
  })
})

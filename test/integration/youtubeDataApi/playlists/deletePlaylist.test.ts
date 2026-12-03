import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'

import { success } from '#src/result/index'
import { deletePlaylist } from '#src/youtubeDataApi/playlists/deletePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { deletePlaylistSuite } from '#test/cases/integration/youtubeDataApi/playlists/deletePlaylist'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = deletePlaylistSuite.cases
const id = 'PL_study-42'
const token = 'access-for-channel-a'

/**
 * Deletes a playlist through the SDK and checks every request received by its loopback endpoint.
 *
 * @param handler - Produces a response or closes the connection after reading the request body.
 * @param signal - Cancels the deletion while the endpoint is handling the request.
 * @returns The result of one deletion with the selected channel's credentials.
 * @throws The caller's cancellation reason.
 */
const deleteAtEndpoint = async (
  handler: RequestListener,
  signal = new AbortController().signal,
) => {
  const received: {
    authorization: string | undefined
    ifMatch: string | undefined
    body: string
  }[] = []
  const endpoint = await createYoutubeHttpServer((request, response) => {
    request.setEncoding('utf8')
    let body = ''
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.once('end', () => {
      received.push({
        authorization: request.headers.authorization,
        ifMatch: request.headers['if-match'],
        body,
      })
      handler(request, response)
    })
  })
  onTestFinished(endpoint.close)

  const auth = new OAuth2Client({
    credentials: { access_token: token },
    useAuthRequestParameters: false,
  })
  const refresh = vi.fn(() =>
    Promise.resolve({ access_token: 'refreshed-token', expiry_date: Date.now() + 3_600_000 }),
  )
  auth.refreshHandler = refresh
  const channel = {
    channelId: 'channel-a',
    youtubeClient: youtube({
      version: 'v3',
      auth,
      rootUrl: endpoint.rootUrl,
      universeDomain: DEFAULT_UNIVERSE,
    }),
    confirmStillActive: () => Promise.resolve(success(undefined)),
  }
  try {
    return await deletePlaylist(id, channel, signal)
  } finally {
    expect(
      endpoint.requests.map(({ method, url }) => [method, url.pathname, [...url.searchParams]]),
    ).toStrictEqual([['DELETE', '/youtube/v3/playlists', [['id', id]]]])
    expect(received).toStrictEqual([
      { authorization: `Bearer ${token}`, ifMatch: undefined, body: '' },
    ])
    expect(refresh).not.toHaveBeenCalled()
  }
}

describe('deletePlaylist', () => {
  it(caseTitle(cases.deleted), async () => {
    const result = await deleteAtEndpoint((_request, response) => response.writeHead(204).end())
    expect(result).toStrictEqual({ status: 'deleted' })
  })

  it.each(
    caseRows(cases.rejected, {
      missing: {
        status: 404,
        reason: 'playlistNotFound',
        code: 3305,
        message: 'when deletion was requested',
      },
      forbidden: {
        status: 403,
        reason: 'playlistForbidden',
        code: 3305,
        message: 'YouTube denied this operation on the playlist',
      },
      quota: { status: 403, reason: 'quotaExceeded', code: 3007 },
      unauthorized: { status: 401, reason: 'unauthorized', code: 3003 },
    }),
  )('$name', async ({ data }) => {
    const result = await deleteAtEndpoint((_request, response) => {
      response.writeHead(data.status, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { errors: [{ reason: data.reason }] } }))
    })
    assert(result.status === 'failed')
    expect(result.error.code).toBe(data.code)
    if ('message' in data) {
      expect(result.error.message).toContain(data.message)
    }
  })

  it.each(caseRows(cases.unconfirmed, { unexpected: 200, timeout: 408, unavailable: 503 }))(
    '$name',
    async ({ data: status }) => {
      const result = await deleteAtEndpoint((_request, response) => {
        response.writeHead(status, { 'content-type': 'application/json' }).end('{}')
      })
      assert(result.status === 'unconfirmed')
      expect(result.error.code).toBe(3304)
      expect(result.error.message).toContain('Check your playlists on YouTube')
    },
  )

  it(caseTitle(cases.disconnected), async () => {
    const result = await deleteAtEndpoint((request) => request.socket.destroy())
    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
  })

  it.each(caseRows(cases.redirect, { temporary: 307, permanent: 308 }))(
    '$name',
    async ({ data: status }) => {
      const destination = await createYoutubeHttpServer((_request, response) =>
        response.writeHead(204).end(),
      )
      onTestFinished(destination.close)
      const result = await deleteAtEndpoint((_request, response) => {
        response.writeHead(status, { location: destination.rootUrl }).end()
      })
      expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
      expect(destination.requests).toHaveLength(0)
    },
  )

  it(caseTitle(cases.aborted), async () => {
    const controller = new AbortController()
    const reason = new Error('Caller cancelled')
    await expect(deleteAtEndpoint(() => controller.abort(reason), controller.signal)).rejects.toBe(
      reason,
    )
  })
})

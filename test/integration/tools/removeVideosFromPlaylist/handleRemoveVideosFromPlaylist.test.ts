import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { handleListPlaylistItems } from '#src/tools/listPlaylistItems/handleListPlaylistItems'
import { handleRemoveVideosFromPlaylist } from '#src/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist'
import { removeVideosFromPlaylistOutputSchema } from '#src/tools/removeVideosFromPlaylist/schema/structuredContentSchema'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleRemoveVideosFromPlaylistSuite } from '#test/cases/integration/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleRemoveVideosFromPlaylistSuite.cases
const playlistId = 'PLstudy'
const playlistUrl = 'https://www.youtube.com/playlist?list=PLstudy'
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn(() => Promise.resolve(success(undefined)))
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  send.mockReset()
  confirmStillActive.mockClear()
  getClient
    .mockReset()
    .mockResolvedValue(success({ channelId: 'channel-A', youtubeClient, confirmStillActive }))
})

/**
 * @param ids - Entry IDs supplied to the removal handler in their original order.
 * @param isError - Expected MCP error flag for the complete call.
 * @returns The public body after validating the schema, playlist ID, and JSON text.
 */
const remove = async (ids: string[], isError: boolean) => {
  const signal = new AbortController().signal
  const { runTool } = createToolRunner()
  const response = await runTool('remove-videos-from-playlist', signal, (requestSignal) =>
    handleRemoveVideosFromPlaylist(
      { playlist: playlistUrl, playlistItemIds: ids },
      getClient,
      requestSignal,
    ),
  )
  expect(getClient.mock.calls).toStrictEqual([['write', signal]])
  expect(response.isError).toBe(isError)
  const body = removeVideosFromPlaylistOutputSchema.parse(response.structuredContent)
  expect(body.playlistId).toBe(playlistId)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  return body
}

/** @returns The mocked server's OAuth request history with ordered IDs for each API call. */
const requestHistory = () =>
  send.mock.calls.map(([input, options]) => {
    const url = new URL(input instanceof Request ? input.url : input)
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer selected-channel-token')
    if (url.pathname === '/youtube/v3/playlists') {
      expect(url.searchParams.get('mine')).toBe('true')
    }
    return [options?.method, url.pathname, url.searchParams.getAll('id')]
  })

const ownedRequest = ['GET', '/youtube/v3/playlists', []]
const entriesPath = '/youtube/v3/playlistItems'

/** @returns An ownership response listing the fixture playlist. */
const owned = () => Response.json({ items: [{ id: playlistId }] })

/**
 * @param ids - Fixture entries that belong to the selected playlist.
 * @returns A page from the membership check.
 */
const members = (ids: string[]) =>
  Response.json({ items: ids.map((id) => ({ id, snippet: { playlistId } })) })

/**
 * @param status - Google HTTP response status.
 * @param reason - Google rejection reason. Omit for a response without a reason.
 * @returns A fresh API error response.
 */
const googleError = (status: number, reason?: string) =>
  Response.json({ error: { errors: reason === undefined ? [] : [{ reason }] } }, { status })

describe('handleRemoveVideosFromPlaylist with the YouTube SDK', () => {
  it(caseTitle(cases.searchThenRemove), async () => {
    const a = YTF.VIDEO_ID.DEFAULT
    const b = YTF.VIDEO_ID.HTTP_403
    const selectedId = 'item.C_12-xy'
    const entries = [
      { id: 'first-A', videoId: a },
      { id: 'entry-B', videoId: b },
      { id: selectedId, videoId: a },
      { id: 'other-video', videoId: YTF.VIDEO_ID.MISSING },
    ]
    const searchTransport = vi.fn<typeof fetch>((input) => {
      const url = new URL(input instanceof Request ? input.url : input)
      expect(url.pathname).toBe(entriesPath)
      expect(url.searchParams.get('playlistId')).toBe(playlistId)
      const items = entries.flatMap(({ id, videoId }, position) =>
        videoId === url.searchParams.get('videoId')
          ? [
              {
                id,
                snippet: { playlistId, position, resourceId: { kind: 'youtube#video', videoId } },
              },
            ]
          : [],
      )
      return Promise.resolve(Response.json({ items }))
    })
    const apiKeyClient = youtube({
      version: 'v3',
      auth: YTF.API_KEY.DUMMY,
      fetchImplementation: searchTransport,
    })
    const result = await handleListPlaylistItems(
      { playlist: playlistId, match: [a, b] },
      apiKeyClient,
      getClient,
      new AbortController().signal,
    )
    assert(result.ok)
    const found = result.data.items
    expect(
      found.map(({ playlistPosition, playlistItemId }) => [playlistPosition, playlistItemId]),
    ).toStrictEqual([
      [1, 'first-A'],
      [2, 'entry-B'],
      [3, selectedId],
    ])
    expect(searchTransport).toHaveBeenCalledTimes(2)
    expect(getClient).not.toHaveBeenCalled()
    const secondA = found[2]?.playlistItemId
    const onlyB = found[1]?.playlistItemId
    assert(secondA && onlyB)

    entries.reverse()
    send.mockResolvedValueOnce(owned()).mockResolvedValueOnce(members([onlyB, secondA]))
    send.mockImplementation((input, options) => {
      expect(options?.method).toBe('DELETE')
      const id = new URL(input instanceof Request ? input.url : input).searchParams.get('id')
      const index = entries.findIndex((entry) => entry.id === id)
      assert(index >= 0)
      entries.splice(index, 1)
      return Promise.resolve(new Response(null, { status: 204 }))
    })

    const body = await remove([secondA, onlyB, secondA], false)
    expect(body.items).toStrictEqual(
      [secondA, onlyB].map((playlistItemId) => ({
        playlistItemId,
        status: 'removed',
        error: null,
      })),
    )
    expect(body.stopReason).toBeNull()
    expect(requestHistory()).toStrictEqual([
      ownedRequest,
      ['GET', entriesPath, [selectedId, 'entry-B']],
      ['DELETE', entriesPath, [selectedId]],
      ['DELETE', entriesPath, ['entry-B']],
    ])
    expect(entries.map(({ id }) => id)).toStrictEqual(['other-video', 'first-A'])
  })

  it(caseTitle(cases.deletionRace), async () => {
    const ids = ['missing', 'first', 'other-list', 'last']
    send
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(
        Response.json({
          items: [
            { id: 'last', snippet: { playlistId } },
            { id: 'other-list', snippet: { playlistId: 'PLelsewhere' } },
            { id: 'first', snippet: { playlistId } },
          ],
        }),
      )
      .mockResolvedValueOnce(googleError(404, 'playlistItemNotFound'))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const body = await remove(ids, false)
    expect(body.items).toStrictEqual([
      { playlistItemId: 'missing', status: 'notFound', error: null },
      {
        playlistItemId: 'first',
        status: 'failed',
        error: { code: 3306, message: 'Playlist item not found at deletion time.' },
      },
      { playlistItemId: 'other-list', status: 'notFound', error: null },
      { playlistItemId: 'last', status: 'removed', error: null },
    ])
    expect(body.stopReason).toBeNull()
    expect(requestHistory()).toStrictEqual([
      ownedRequest,
      ['GET', entriesPath, ids],
      ['DELETE', entriesPath, ['first']],
      ['DELETE', entriesPath, ['last']],
    ])
  })

  it(caseTitle(cases.disconnectedAfterFirst), async () => {
    const ids = ['done', 'interrupted', 'unsent']
    const server = await createYoutubeHttpServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://localhost')
      if (request.method === 'GET' && url.pathname === '/youtube/v3/playlists') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ items: [{ id: playlistId }] }))
      } else if (request.method === 'GET' && url.pathname === entriesPath) {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ items: ids.map((id) => ({ id, snippet: { playlistId } })) }))
      } else if (request.method === 'DELETE' && url.searchParams.get('id') === 'done') {
        response.writeHead(204).end()
      } else if (request.method === 'DELETE' && url.searchParams.get('id') === 'interrupted') {
        request.socket.destroy()
      } else {
        response.writeHead(400).end()
      }
    })
    onTestFinished(server.close)
    const localClient = youtube({
      version: 'v3',
      rootUrl: server.rootUrl,
      auth: new OAuth2Client({
        credentials: { access_token: 'selected-channel-token' },
        useAuthRequestParameters: false,
      }),
      universeDomain: DEFAULT_UNIVERSE,
    })
    getClient.mockResolvedValue(
      success({ channelId: 'channel-A', youtubeClient: localClient, confirmStillActive }),
    )

    const body = await remove(ids, true)
    expect(body.stopReason?.code).toBe(3304)
    expect(body.items).toStrictEqual([
      { playlistItemId: 'done', status: 'removed', error: null },
      { playlistItemId: 'interrupted', status: 'unconfirmed', error: body.stopReason },
      { playlistItemId: 'unsent', status: 'notExecuted', error: null },
    ])
    expect(
      server.requests.map(({ method, url }) => [
        method,
        url.pathname,
        url.searchParams.getAll('id'),
      ]),
    ).toStrictEqual([
      ownedRequest,
      ['GET', entriesPath, ids],
      ['DELETE', entriesPath, ['done']],
      ['DELETE', entriesPath, ['interrupted']],
    ])
  })

  it.each(
    caseRows(cases.stopped, {
      forbidden: {
        response: googleError(403, 'playlistItemsNotAccessible'),
        status: 'failed',
        code: 3305,
      },
      unknownRejection: { response: googleError(404), status: 'failed', code: 3003 },
      uncertain: { response: googleError(503, 'backendError'), status: 'unconfirmed', code: 3304 },
    }),
  )('$name', async ({ data }) => {
    const ids = ['done', 'stop', 'absent', 'unsent']
    send
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(members(['unsent', 'stop', 'done']))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(data.response)
    const body = await remove(ids, true)
    expect(body.stopReason?.code).toBe(data.code)
    expect(body.items).toStrictEqual([
      { playlistItemId: 'done', status: 'removed', error: null },
      { playlistItemId: 'stop', status: data.status, error: body.stopReason },
      { playlistItemId: 'absent', status: 'notFound', error: null },
      { playlistItemId: 'unsent', status: 'notExecuted', error: null },
    ])
    expect(requestHistory()).toStrictEqual([
      ownedRequest,
      ['GET', entriesPath, ids],
      ['DELETE', entriesPath, ['done']],
      ['DELETE', entriesPath, ['stop']],
    ])
  })

  it.each(caseRows(cases.batches, { complete: false, failed: true }))(
    '$name',
    async ({ data: fails }) => {
      const ids = Array.from({ length: 51 }, (_, index) => 'entry-' + index)
      const first = ids.slice(0, 50)
      const last = ids.slice(50)
      send
        .mockResolvedValueOnce(owned())
        .mockResolvedValueOnce(members(first.toReversed()))
        .mockResolvedValueOnce(fails ? googleError(403, 'quotaExceeded') : members(last))
        .mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })))
      const body = await remove(ids, fails)
      expect(body.items).toStrictEqual(
        ids.map((playlistItemId) => ({
          playlistItemId,
          status: fails ? 'notExecuted' : 'removed',
          error: null,
        })),
      )
      expect(body.stopReason?.code ?? null).toBe(fails ? 3007 : null)
      expect(requestHistory()).toStrictEqual([
        ownedRequest,
        ['GET', entriesPath, first],
        ['GET', entriesPath, last],
        ...(fails ? [] : ids.map((id) => ['DELETE', entriesPath, [id]])),
      ])
      expect(confirmStillActive).toHaveBeenCalledTimes(fails ? 0 : 51)
    },
  )
})

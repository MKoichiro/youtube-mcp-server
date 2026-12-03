import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleDeletePlaylist } from '#src/tools/deletePlaylist/handleDeletePlaylist'
import { deletePlaylistOutputSchema } from '#src/tools/deletePlaylist/schema/structuredContentSchema'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleDeletePlaylistSuite } from '#test/cases/integration/tools/deletePlaylist/handleDeletePlaylist'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleDeletePlaylistSuite.cases
const id = 'PL_study-2'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_study-2'
const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
const send = vi.fn<typeof fetch>()
// Preserve the headers even if the SDK redacts the request after a failure.
auth.transporter.defaults.fetchImplementation = (url, options) =>
  send(url, { ...options, headers: new Headers(options?.headers) })
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  send.mockReset()
  confirmStillActive.mockReset().mockResolvedValue(success(undefined))
  getClient
    .mockReset()
    .mockResolvedValue(success({ channelId: 'channel-A', youtubeClient, confirmStillActive }))
})

/**
 * @param playlist - Raw ID or URL of the playlist to delete.
 * @param isError - Expected error flag on the MCP response.
 * @returns The validated result shared by structured content and JSON text.
 */
const runDeletion = async (playlist: string, isError: boolean) => {
  const signal = new AbortController().signal
  const response = await createToolRunner().runTool('delete-playlist', signal, (requestSignal) =>
    handleDeletePlaylist({ playlist }, getClient, requestSignal),
  )
  expect(getClient.mock.calls).toStrictEqual([['write', signal]])
  expect(response.isError).toBe(isError)
  const body = deletePlaylistOutputSchema.parse(response.structuredContent)
  expect(body.playlistId).toBe(id)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  return body
}

/** @returns All requests in order, including the ownership page token or deletion target ID. */
const requestHistory = () =>
  send.mock.calls.map(([input, options]) => {
    const url = new URL(input instanceof Request ? input.url : input)
    expect(url.pathname).toBe('/youtube/v3/playlists')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer selected-channel-token')
    return [
      options?.method,
      url.searchParams.get('mine'),
      url.searchParams.getAll('part'),
      url.searchParams.get('pageToken'),
      url.searchParams.get('id'),
    ]
  })

const firstPage = ['GET', 'true', ['id'], null, null]
const secondPage = ['GET', 'true', ['id'], 'page-two', null]
const deletion = ['DELETE', null, [], null, id]

/** @returns A single page confirming ownership of the target playlist. */
const owned = () => Response.json({ items: [{ id }] })

describe('handleDeletePlaylist with the YouTube SDK', () => {
  it.each(caseRows(cases.deleted, { id, url: playlistUrl }))(
    '$name',
    async ({ data: playlist }) => {
      const other = { id: 'PL_study-1', title: 'Study', entries: ['entry-A'] }
      const target = { id, title: 'Study', entries: ['entry-B', 'entry-C'] }
      const library = new Map([
        [other.id, other],
        [target.id, target],
      ])
      // The ownership listing exposes only IDs, even when two populated playlists share a title.
      send
        .mockResolvedValueOnce(
          Response.json({ items: [{ id: other.id }], nextPageToken: 'page-two' }),
        )
        .mockResolvedValueOnce(Response.json({ items: [{ id: target.id }] }))
        .mockImplementationOnce((input) => {
          const url = new URL(input instanceof Request ? input.url : input)
          const deleted = library.delete(url.searchParams.get('id') ?? '')
          return Promise.resolve(new Response(null, { status: deleted ? 204 : 404 }))
        })

      expect(await runDeletion(playlist, false)).toStrictEqual({
        playlistId: id,
        status: 'deleted',
        error: null,
      })
      expect(requestHistory()).toStrictEqual([firstPage, secondPage, deletion])
      expect([...library.values()]).toStrictEqual([other])
      expect(confirmStillActive).toHaveBeenCalledOnce()
      const [confirmed] = confirmStillActive.mock.invocationCallOrder
      expect(confirmed).toBeGreaterThan(send.mock.invocationCallOrder[1]!)
      expect(confirmed).toBeLessThan(send.mock.invocationCallOrder[2]!)
    },
  )

  it(caseTitle(cases.invalid), async () => {
    const response = await createToolRunner().runTool(
      'delete-playlist',
      new AbortController().signal,
      (signal) => handleDeletePlaylist({ playlist: 'bad reference' }, getClient, signal),
    )
    expect(response.isError).toBe(true)
    expect(response.structuredContent).toBeUndefined()
    const expected = failure(EN.INPUT_INVALID_PLAYLIST).error
    expect(response.content).toStrictEqual([{ type: 'text', text: `${expected.message} [2007]` }])
    expect(getClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.notOwned), async () => {
    send
      .mockResolvedValueOnce(
        Response.json({ items: [{ id: 'PLfirst' }], nextPageToken: 'page-two' }),
      )
      .mockResolvedValueOnce(Response.json({ items: [{ id: 'PLlast' }] }))
    const result = await runDeletion(id, true)
    expect(result).toMatchObject({ status: 'notExecuted', error: { code: 3305 } })
    expect(result.error?.message).toContain('not found among those owned by the selected channel')
    expect(requestHistory()).toStrictEqual([firstPage, secondPage])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.lookupFailure), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }),
    )
    expect(await runDeletion(id, true)).toMatchObject({
      status: 'notExecuted',
      error: { code: 3007 },
    })
    expect(requestHistory()).toStrictEqual([firstPage])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.changedChannel), async () => {
    send.mockResolvedValueOnce(owned())
    confirmStillActive.mockResolvedValueOnce(failure(EN.AUTH_REGISTRATION_CHANGED))
    expect(await runDeletion(id, true)).toMatchObject({
      status: 'notExecuted',
      error: { code: 3210 },
    })
    expect(requestHistory()).toStrictEqual([firstPage])
    expect(confirmStillActive).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.missingAtDeletion), async () => {
    send
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(
        Response.json({ error: { errors: [{ reason: 'playlistNotFound' }] } }, { status: 404 }),
      )
    const result = await runDeletion(id, true)
    expect(result).toMatchObject({ status: 'failed', error: { code: 3305 } })
    expect(result.error?.message).toContain('when deletion was requested')
    expect(requestHistory()).toStrictEqual([firstPage, deletion])
    expect(confirmStillActive).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.disconnected), async () => {
    send.mockResolvedValueOnce(owned()).mockRejectedValueOnce(new Error('Connection closed'))
    const result = await runDeletion(id, true)
    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expect(result.error?.message).toContain('Check your playlists on YouTube')
    expect(requestHistory()).toStrictEqual([firstPage, deletion])
    expect(confirmStillActive).toHaveBeenCalledOnce()
  })
})

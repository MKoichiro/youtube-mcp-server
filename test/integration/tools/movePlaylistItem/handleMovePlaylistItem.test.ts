import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleMovePlaylistItem } from '#src/tools/movePlaylistItem/handleMovePlaylistItem'
import { movePlaylistItemOutputSchema } from '#src/tools/movePlaylistItem/schema/structuredContentSchema'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleMovePlaylistItemSuite } from '#test/cases/integration/tools/movePlaylistItem/handleMovePlaylistItem'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleMovePlaylistItemSuite.cases
const playlistId = 'PLstudy'
const playlistItemId = 'third-entry'
const playlist = 'https://www.youtube.com/playlist?list=PLstudy'
const resourceId = { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT }
const entries = [
  { id: 'first-entry', resourceId },
  { id: 'second-entry', resourceId: { ...resourceId, videoId: YTF.VIDEO_ID.HTTP_403 } },
  { id: playlistItemId, resourceId },
  { id: 'fourth-entry', resourceId: { ...resourceId, videoId: YTF.VIDEO_ID.MISSING } },
  { id: 'fifth-entry', resourceId: { ...resourceId, videoId: '01234567890' } },
]
const target = { playlistId, playlistItemId }

const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
const send = vi.fn<typeof fetch>()
auth.transporter.defaults.fetchImplementation = (input, options) =>
  send(input, { ...options, headers: new Headers(options?.headers) })
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  send
    .mockReset()
    .mockResolvedValueOnce(
      Response.json({ items: [{ id: playlistId, contentDetails: { itemCount: entries.length } }] }),
    )
  send.mockImplementationOnce((input) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const items = entries
      .filter(({ id }) => url.searchParams.get('id') === id)
      .map(({ id, resourceId }) => ({ id, snippet: { playlistId, resourceId } }))
    return Promise.resolve(Response.json({ items }))
  })
  confirmStillActive.mockReset().mockResolvedValue(success(undefined))
  getClient
    .mockReset()
    .mockResolvedValue(success({ channelId: 'channel-A', youtubeClient, confirmStillActive }))
})

/**
 * @param playlistPosition - One-based destination passed to the move handler.
 * @param isError - Whether the tool runner should mark the response as an error.
 * @returns The validated public result shared by structured content and JSON text.
 */
const move = async (playlistPosition: number, isError: boolean) => {
  const signal = new AbortController().signal
  const { runTool } = createToolRunner()
  const result = await runTool('move-playlist-item', signal, (requestSignal) =>
    handleMovePlaylistItem(
      { playlist, playlistItemId, playlistPosition },
      getClient,
      requestSignal,
    ),
  )
  expect(getClient.mock.calls).toStrictEqual([['write', signal]])
  expect(result.isError).toBe(isError)
  const body = movePlaylistItemOutputSchema.parse(result.structuredContent)
  expect(body).toMatchObject(target)
  expect(result.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  return body
}

/** @returns The method, path, owner filter, item ID and parts of every OAuth request in order. */
const requests = () =>
  send.mock.calls.map(([input, options]) => {
    const url = new URL(input instanceof Request ? input.url : input)
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer selected-channel-token')
    return [
      options?.method,
      url.pathname,
      url.searchParams.get('mine'),
      url.searchParams.get('id'),
      url.searchParams.getAll('part'),
    ]
  })

const ownership = ['GET', '/youtube/v3/playlists', 'true', null, ['id', 'contentDetails']]
const lookup = ['GET', '/youtube/v3/playlistItems', null, playlistItemId, ['snippet']]
const update = ['PUT', '/youtube/v3/playlistItems', null, null, ['snippet']]

describe('handleMovePlaylistItem with the YouTube SDK', () => {
  it.each(caseRows(cases.moved, { first: 1, last: 5, same: 3 }))(
    '$name',
    async ({ data: playlistPosition }) => {
      const position = playlistPosition - 1
      send.mockResolvedValueOnce(
        Response.json({ id: playlistItemId, snippet: { playlistId, position } }),
      )
      expect(await move(playlistPosition, false)).toStrictEqual({
        ...target,
        status: 'moved',
        playlistPosition,
        error: null,
      })
      expect(requests()).toStrictEqual([ownership, lookup, update])
      const body = send.mock.calls[2]?.[1]?.body
      assert(typeof body === 'string')
      expect(JSON.parse(body)).toStrictEqual({
        id: playlistItemId,
        snippet: { playlistId, resourceId, position },
      })
      expect(confirmStillActive).toHaveBeenCalledOnce()
      const [confirmed] = confirmStillActive.mock.invocationCallOrder
      expect(confirmed).toBeGreaterThan(send.mock.invocationCallOrder[1]!)
      expect(confirmed).toBeLessThan(send.mock.invocationCallOrder[2]!)
    },
  )

  it(caseTitle(cases.outOfRange), async () => {
    expect(await move(6, true)).toStrictEqual({
      ...target,
      status: 'notExecuted',
      error: { code: 3311, message: 'Choose a playlistPosition from 1 to 5.' },
    })
    expect(requests()).toStrictEqual([ownership])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.changedChannel), async () => {
    const changed = failure(EN.AUTH_REGISTRATION_CHANGED)
    confirmStillActive.mockResolvedValueOnce(changed)
    expect(await move(2, true)).toStrictEqual({
      ...target,
      status: 'notExecuted',
      error: { code: 3210, message: changed.error.message },
    })
    expect(requests()).toStrictEqual([ownership, lookup])
    expect(confirmStillActive).toHaveBeenCalledOnce()
    expect(confirmStillActive.mock.invocationCallOrder[0]).toBeGreaterThan(
      send.mock.invocationCallOrder[1]!,
    )
  })

  it(caseTitle(cases.manualSortRequired), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'manualSortRequired' }] } }, { status: 400 }),
    )
    const result = await move(3, true)
    expect(result).toMatchObject({ status: 'failed', error: { code: 3310 } })
    expect(result.error?.message).toContain('manual order')
    expect(requests()).toStrictEqual([ownership, lookup, update])
  })

  it(caseTitle(cases.disconnected), async () => {
    send.mockRejectedValueOnce(new TypeError('Connection closed during update'))
    const result = await move(1, true)
    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expect(result.error?.message).toContain('current position of the same playlistItemId')
    expect(requests()).toStrictEqual([ownership, lookup, update])
  })
})

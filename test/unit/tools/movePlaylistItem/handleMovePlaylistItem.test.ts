import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { handleMovePlaylistItem } from '#src/tools/movePlaylistItem/handleMovePlaylistItem'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { fetchPlaylistItemForMove } from '#src/youtubeDataApi/playlists/fetchPlaylistItemForMove'
import { movePlaylistItem } from '#src/youtubeDataApi/playlists/movePlaylistItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleMovePlaylistItemSuite } from '#test/cases/unit/tools/movePlaylistItem/handleMovePlaylistItem'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistItemForMove')
vi.mock('#src/youtubeDataApi/playlists/movePlaylistItem')

// Select the overload that returns the item count with the ownership check.
type ConfirmWithCount = (
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
  detail: 'itemCount',
) => Promise<Result<number>>

const cases = handleMovePlaylistItemSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked<ConfirmWithCount>(confirmOwnedPlaylistTarget)
const lookup = vi.mocked(fetchPlaylistItemForMove)
const move = vi.mocked(movePlaylistItem)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const playlistId = 'PL_owned'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_owned'
const snippet = {
  playlistId,
  resourceId: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT },
} as const
const entries = [
  { id: 'item-A', snippet },
  { id: 'item-B', snippet },
] as const
const target = { playlistId, playlistItemId: entries[1].id }
const input = { playlist: playlistUrl, playlistItemId: target.playlistItemId, playlistPosition: 2 }
const signal = new AbortController().signal
const denied = failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED, { cause: new Error('private diagnostic') })
const unavailable = failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
  params: { reason: 'The playlist was not found among those owned by the selected channel' },
})

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(5))
  lookup.mockImplementation((_playlistId, id) => {
    const item = entries.find((entry) => entry.id === id)
    return Promise.resolve(success(item ? { kind: 'found', item } : { kind: 'notFound' }))
  })
  move.mockImplementation((_item, playlistPosition) =>
    Promise.resolve({ status: 'moved', playlistPosition }),
  )
})

describe('handleMovePlaylistItem', () => {
  it.each(
    caseRows(cases.moved, {
      first: { playlist: playlistUrl, playlistPosition: 1 },
      last: { playlist: playlistId, playlistPosition: 5 },
      same: { playlist: playlistUrl, playlistPosition: 2 },
    }),
  )('$name', async ({ data }) => {
    const result = await handleMovePlaylistItem({ ...input, ...data }, getClient, signal)

    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal, 'itemCount')
    expect(lookup).toHaveBeenCalledExactlyOnceWith(
      playlistId,
      target.playlistItemId,
      channel.youtubeClient,
      signal,
    )
    expect(move).toHaveBeenCalledExactlyOnceWith(entries[1], data.playlistPosition, channel, signal)
    expect(getClient).toHaveBeenCalledBefore(confirm)
    expect(confirm).toHaveBeenCalledBefore(lookup)
    expect(lookup).toHaveBeenCalledBefore(move)
    expect(move.mock.calls[0]![0]).toBe(entries[1])
    expect(move.mock.calls[0]![2]).toBe(channel)
    expect(channel.confirmStillActive).not.toHaveBeenCalled()
    expect(result).toStrictEqual(
      success({
        ...target,
        status: 'moved',
        playlistPosition: data.playlistPosition,
        error: null,
      }),
    )
  })

  it(caseTitle(cases.invalidReference), async () => {
    const result = await handleMovePlaylistItem(
      { ...input, playlist: 'bad reference' },
      getClient,
      signal,
    )

    expect(result).toMatchObject({ ok: false, error: { code: 2007 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(move).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.preparationFailure, {
      authorization: { dependency: getClient, result: denied, checks: 0, lookups: 0 },
      ownership: { dependency: confirm, result: unavailable, checks: 1, lookups: 0 },
      lookup: {
        dependency: lookup,
        result: failure(EN.YOUTUBE_RESPONSE_INVALID),
        checks: 1,
        lookups: 1,
      },
    }),
  )('$name', async ({ data }) => {
    data.dependency.mockResolvedValueOnce(data.result)
    const result = await handleMovePlaylistItem(input, getClient, signal)

    assert(!result.ok)
    const { error } = data.result
    expect(result.error).toBe(error)
    expect(result.data).toStrictEqual({
      ...target,
      status: 'notExecuted',
      error: { code: error.code, message: error.message },
    })
    expect(getClient).toHaveBeenCalledOnce()
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(lookup).toHaveBeenCalledTimes(data.lookups)
    expect(move).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.outOfRange, {
      empty: {
        itemCount: 0,
        playlistPosition: 1,
        message: 'The playlist is empty. There is no item to move.',
      },
      beyondEnd: {
        itemCount: 5,
        playlistPosition: 6,
        message: 'Choose a playlistPosition from 1 to 5.',
      },
    }),
  )('$name', async ({ data: { itemCount, playlistPosition, message } }) => {
    confirm.mockResolvedValueOnce(success(itemCount))
    const result = await handleMovePlaylistItem({ ...input, playlistPosition }, getClient, signal)

    assert(!result.ok)
    expect(result.error.name).toBe(EN.PLAYLIST_ITEM_MOVE_TARGET_INVALID)
    expect(result.error.params).toStrictEqual({ reason: 'positionOutOfRange', itemCount })
    expect(result.data).toStrictEqual({
      ...target,
      status: 'notExecuted',
      error: { code: 3311, message },
    })
    expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal, 'itemCount')
    expect(lookup).not.toHaveBeenCalled()
    expect(move).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.missingEntry, {
      notFound: 'notFound',
      differentPlaylist: 'differentPlaylist',
    } as const),
  )('$name', async ({ data: kind }) => {
    lookup.mockResolvedValueOnce(success({ kind }))
    const result = await handleMovePlaylistItem(input, getClient, signal)

    assert(!result.ok)
    expect(result.error.name).toBe(EN.PLAYLIST_ITEM_MOVE_TARGET_INVALID)
    expect(result.error.params).toStrictEqual({ reason: kind })
    expect(result.data).toStrictEqual({
      ...target,
      status: 'notExecuted',
      error: { code: 3311, message: result.error.message },
    })
    expect(lookup).toHaveBeenCalledExactlyOnceWith(
      playlistId,
      target.playlistItemId,
      channel.youtubeClient,
      signal,
    )
    expect(move).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.moveFailure, {
      notExecuted: { status: 'notExecuted', error: new AppError(EN.AUTH_REGISTRATION_CHANGED) },
      failed: {
        status: 'failed',
        error: new AppError(EN.PLAYLIST_ITEM_MOVE_REJECTED, {
          params: { reason: 'manualSortRequired' },
        }),
      },
      unconfirmed: {
        status: 'unconfirmed',
        error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
          params: { target: 'the moved playlist item' },
        }),
      },
    } as const),
  )('$name', async ({ data: outcome }) => {
    move.mockResolvedValueOnce(outcome)
    const result = await handleMovePlaylistItem(input, getClient, signal)

    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(result.data).toStrictEqual({
      ...target,
      status: outcome.status,
      error: { code: outcome.error.code, message: outcome.error.message },
    })
    expect(move).toHaveBeenCalledExactlyOnceWith(
      entries[1],
      input.playlistPosition,
      channel,
      signal,
    )
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { stage: 'before', calls: [0, 0, 0, 0] },
      authorization: { stage: 'authorization', calls: [1, 0, 0, 0] },
      ownership: { stage: 'ownership', calls: [1, 1, 0, 0] },
      lookup: { stage: 'lookup', calls: [1, 1, 1, 0] },
      move: { stage: 'move', calls: [1, 1, 1, 1] },
    }),
  )('$name', async ({ data: { stage, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    /**
     * @param value - Outcome reported by the dependency as the signal is aborted.
     * @returns A promise resolving to that outcome after cancellation.
     */
    const abortWith = <T>(value: T) => {
      controller.abort(reason)
      return Promise.resolve(value)
    }
    if (stage === 'before') {
      controller.abort(reason)
    } else if (stage === 'authorization') {
      getClient.mockImplementationOnce(() => abortWith(denied))
    } else if (stage === 'ownership') {
      confirm.mockImplementationOnce(() => abortWith(unavailable))
    } else if (stage === 'lookup') {
      lookup.mockImplementationOnce(() =>
        abortWith(success({ kind: 'found', item: entries[1] } as const)),
      )
    } else {
      move.mockImplementationOnce(() =>
        abortWith({ status: 'moved', playlistPosition: input.playlistPosition } as const),
      )
    }
    await expect(handleMovePlaylistItem(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(
      [getClient, confirm, lookup, move].map((dependency) => dependency.mock.calls.length),
    ).toStrictEqual(calls)
  })

  it.each(
    caseRows(cases.unexpected, { authorization: getClient, ownership: confirm, lookup, move }),
  )('$name', async ({ data: dependency }) => {
    const error = new TypeError('Unexpected dependency failure')
    dependency.mockRejectedValueOnce(error)
    await expect(handleMovePlaylistItem(input, getClient, signal)).rejects.toBe(error)
    expect(move).toHaveBeenCalledTimes(dependency === move ? 1 : 0)
  })
})

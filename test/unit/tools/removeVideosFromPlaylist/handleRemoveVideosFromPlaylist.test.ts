import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { handleRemoveVideosFromPlaylist } from '#src/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { findPlaylistItemIdsInPlaylist } from '#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { removePlaylistItem } from '#src/youtubeDataApi/playlists/removePlaylistItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleRemoveVideosFromPlaylistSuite } from '#test/cases/unit/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist')
vi.mock('#src/youtubeDataApi/playlists/removePlaylistItem')

const cases = handleRemoveVideosFromPlaylistSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked(confirmOwnedPlaylistTarget)
const lookup = vi.mocked(findPlaylistItemIdsInPlaylist)
const remove = vi.mocked(removePlaylistItem)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const playlistId = 'PL_owned'
const first = 'item.C_12-xy'
const second = 'item-A'
const absent = 'item-B'
const last = 'item-D'
const input = { playlist: playlistId, playlistItemIds: [first, second, first] }
const signal = new AbortController().signal
const removed = { status: 'removed' } as const
const privateCause = new Error('private diagnostic')
const missing = {
  status: 'failed',
  scope: 'item',
  error: new AppError(EN.PLAYLIST_ITEM_NOT_FOUND_AT_DELETION, { cause: privateCause }),
} as const
const rejected = {
  status: 'failed',
  scope: 'operation',
  error: new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
    params: { reason: 'YouTube denied access to the playlist items' },
    cause: privateCause,
  }),
} as const
const uncertain = {
  status: 'unconfirmed',
  scope: 'operation',
  error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
    params: { target: 'the target playlist' },
    cause: privateCause,
  }),
} as const
const unsent = {
  status: 'notExecuted',
  scope: 'operation',
  error: new AppError(EN.AUTH_REGISTRATION_CHANGED, { cause: privateCause }),
} as const

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
  lookup.mockResolvedValue(success(new Set([second, first])))
  remove.mockResolvedValue(removed)
})

describe('handleRemoveVideosFromPlaylist', () => {
  it(caseTitle(cases.ordered), async () => {
    let removing = false
    remove.mockImplementation(async () => {
      expect(removing).toBe(false)
      removing = true
      await Promise.resolve()
      removing = false
      return removed
    })
    const result = await handleRemoveVideosFromPlaylist(
      {
        playlist: 'https://www.youtube.com/playlist?list=PL_owned',
        playlistItemIds: [first, absent, second, first],
      },
      getClient,
      signal,
    )
    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(
      playlistId,
      new Set([first, absent, second]),
      channel.youtubeClient,
      signal,
    )
    expect([...lookup.mock.calls[0]![1]]).toStrictEqual([first, absent, second])
    expect(getClient).toHaveBeenCalledBefore(confirm)
    expect(confirm).toHaveBeenCalledBefore(lookup)
    expect(lookup).toHaveBeenCalledBefore(remove)
    expect(remove.mock.calls).toStrictEqual([
      [first, channel, signal],
      [second, channel, signal],
    ])
    expect(channel.confirmStillActive).not.toHaveBeenCalled()
    expect(result).toStrictEqual(
      success({
        playlistId,
        items: [
          { playlistItemId: first, status: 'removed', error: null },
          { playlistItemId: absent, status: 'notFound', error: null },
          { playlistItemId: second, status: 'removed', error: null },
        ],
        stopReason: null,
      }),
    )
  })

  it(caseTitle(cases.invalidDestination), async () => {
    const result = await handleRemoveVideosFromPlaylist(
      { ...input, playlist: 'invalid playlist' },
      getClient,
      signal,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 2007 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.preparationFailure, {
      authorization: {
        dependency: getClient,
        error: new AppError(EN.AUTH_WRITE_SCOPE_NOT_GRANTED),
        checks: 0,
        lookups: 0,
      },
      ownership: { dependency: confirm, error: rejected.error, checks: 1, lookups: 0 },
      membership: {
        dependency: lookup,
        error: new AppError(EN.YOUTUBE_RESPONSE_INVALID),
        checks: 1,
        lookups: 1,
      },
    }),
  )('$name', async ({ data }) => {
    data.dependency.mockResolvedValueOnce({ ok: false, error: data.error })
    const result = await handleRemoveVideosFromPlaylist(input, getClient, signal)
    assert(!result.ok)
    expect(result.error).toBe(data.error)
    expect(result.data).toStrictEqual({
      playlistId,
      items: [first, second].map((playlistItemId) => ({
        playlistItemId,
        status: 'notExecuted',
        error: null,
      })),
      stopReason: { code: data.error.code, message: data.error.message },
    })
    expect(getClient).toHaveBeenCalledTimes(1)
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(lookup).toHaveBeenCalledTimes(data.lookups)
    expect(remove).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.allAbsent), async () => {
    lookup.mockResolvedValueOnce(success(new Set()))
    expect(await handleRemoveVideosFromPlaylist(input, getClient, signal)).toStrictEqual(
      success({
        playlistId,
        items: [first, second].map((playlistItemId) => ({
          playlistItemId,
          status: 'notFound',
          error: null,
        })),
        stopReason: null,
      }),
    )
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.continued, { nextRemoved: removed, allFailed: missing }))(
    '$name',
    async ({ data: next }) => {
      remove.mockResolvedValueOnce(missing).mockResolvedValueOnce(next)
      const result = await handleRemoveVideosFromPlaylist(input, getClient, signal)
      const error = { code: 3306, message: missing.error.message }
      expect(result).toStrictEqual(
        success({
          playlistId,
          items: [
            { playlistItemId: first, status: 'failed', error },
            {
              playlistItemId: second,
              status: next.status,
              error: next.status === 'failed' ? error : null,
            },
          ],
          stopReason: null,
        }),
      )
      expect(remove.mock.calls.map(([id]) => id)).toStrictEqual([first, second])
    },
  )

  it.each(
    caseRows(cases.stopped, {
      rejected: { outcome: rejected, remaining: [absent, last] },
      uncertain: { outcome: uncertain, remaining: [absent, last] },
      unsent: { outcome: unsent, remaining: [absent, last] },
      final: { outcome: uncertain, remaining: [] },
    }),
  )('$name', async ({ data: { outcome, remaining } }) => {
    const ids = [first, second, 'item-stop', ...remaining]
    lookup.mockResolvedValueOnce(success(new Set(ids.filter((id) => id !== absent))))
    remove
      .mockResolvedValueOnce(removed)
      .mockResolvedValueOnce(missing)
      .mockResolvedValueOnce(outcome)
    const result = await handleRemoveVideosFromPlaylist(
      { playlist: playlistId, playlistItemIds: ids },
      getClient,
      signal,
    )
    const stopReason = { code: outcome.error.code, message: outcome.error.message }
    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(result.error.cause).toBe(privateCause)
    expect(result.data).toStrictEqual({
      playlistId,
      items: [
        { playlistItemId: first, status: 'removed', error: null },
        {
          playlistItemId: second,
          status: 'failed',
          error: { code: 3306, message: missing.error.message },
        },
        {
          playlistItemId: 'item-stop',
          status: outcome.status,
          error: outcome.status === 'notExecuted' ? null : stopReason,
        },
        ...remaining.map((playlistItemId) => ({
          playlistItemId,
          status: playlistItemId === absent ? 'notFound' : 'notExecuted',
          error: null,
        })),
      ],
      stopReason,
    })
    expect(remove.mock.calls.map(([id]) => id)).toStrictEqual([first, second, 'item-stop'])
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { stage: 'before', calls: [0, 0, 0, 0] },
      authorization: { stage: 'authorization', calls: [1, 0, 0, 0] },
      ownership: { stage: 'ownership', calls: [1, 1, 0, 0] },
      membership: { stage: 'membership', calls: [1, 1, 1, 0] },
      removal: { stage: 'removal', calls: [1, 1, 1, 1] },
    }),
  )('$name', async ({ data: { stage, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    /**
     * @param value - The normal result for the dependency that just finished.
     * @returns The result after aborting the handler's signal.
     */
    const abortWith = <T>(value: T) => {
      controller.abort(reason)
      return Promise.resolve(value)
    }
    if (stage === 'before') {
      controller.abort(reason)
    } else if (stage === 'authorization') {
      getClient.mockImplementationOnce(() => abortWith(success(channel)))
    } else if (stage === 'ownership') {
      confirm.mockImplementationOnce(() => abortWith(success(undefined)))
    } else if (stage === 'membership') {
      lookup.mockImplementationOnce(() => abortWith(success(new Set([first, second]))))
    } else {
      remove.mockImplementationOnce(() => abortWith(removed))
    }
    await expect(handleRemoveVideosFromPlaylist(input, getClient, controller.signal)).rejects.toBe(
      reason,
    )
    expect(
      [getClient, confirm, lookup, remove].map((dependency) => dependency.mock.calls.length),
    ).toStrictEqual(calls)
  })

  it.each(
    caseRows(cases.unexpected, {
      authorization: getClient,
      ownership: confirm,
      membership: lookup,
      removal: remove,
    }),
  )('$name', async ({ data: dependency }) => {
    const error = new Error('Unexpected failure')
    dependency.mockRejectedValueOnce(error)
    await expect(handleRemoveVideosFromPlaylist(input, getClient, signal)).rejects.toBe(error)
    expect(remove).toHaveBeenCalledTimes(dependency === remove ? 1 : 0)
  })
})

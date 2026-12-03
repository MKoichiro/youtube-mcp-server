import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleDeletePlaylist } from '#src/tools/deletePlaylist/handleDeletePlaylist'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { deletePlaylist } from '#src/youtubeDataApi/playlists/deletePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleDeletePlaylistSuite } from '#test/cases/unit/tools/deletePlaylist/handleDeletePlaylist'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/deletePlaylist')

const cases = handleDeletePlaylistSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked(confirmOwnedPlaylistTarget)
const remove = vi.mocked(deletePlaylist)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const playlistId = 'PL_owned'
const input = { playlist: 'https://www.youtube.com/playlist?list=PL_owned' }
const signal = new AbortController().signal
const deleted = { status: 'deleted' } as const
const denied = failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED, { cause: new Error('private diagnostic') })
const unavailable = failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
  params: { reason: 'The playlist was not found among those owned by the selected channel' },
})

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
  remove.mockResolvedValue(deleted)
})

describe('handleDeletePlaylist', () => {
  it.each(caseRows(cases.deleted, { id: playlistId, url: input.playlist }))(
    '$name',
    async ({ data: playlist }) => {
      const result = await handleDeletePlaylist({ playlist }, getClient, signal)
      expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
      expect(remove).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
      expect(getClient).toHaveBeenCalledBefore(confirm)
      expect(confirm).toHaveBeenCalledBefore(remove)
      expect(remove.mock.calls[0]![1]).toBe(channel)
      expect(channel.confirmStillActive).not.toHaveBeenCalled()
      expect(result).toStrictEqual(success({ playlistId, status: 'deleted', error: null }))
    },
  )

  it(caseTitle(cases.invalidReference), async () => {
    const result = await handleDeletePlaylist({ playlist: 'bad reference' }, getClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: 2007 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.preparationFailure, {
      authorization: { dependency: getClient, result: denied, checks: 0 },
      ownership: { dependency: confirm, result: unavailable, checks: 1 },
    }),
  )('$name', async ({ data }) => {
    data.dependency.mockResolvedValueOnce(data.result)
    const result = await handleDeletePlaylist(input, getClient, signal)
    assert(!result.ok)
    const { error } = data.result
    expect(result.error).toBe(error)
    expect(result.data).toStrictEqual({
      playlistId,
      status: 'notExecuted',
      error: { code: error.code, message: error.message },
    })
    expect(getClient).toHaveBeenCalledOnce()
    expect(confirm).toHaveBeenCalledTimes(data.checks)
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.deletionFailure, {
      notExecuted: { status: 'notExecuted', error: new AppError(EN.AUTH_REGISTRATION_CHANGED) },
      failed: {
        status: 'failed',
        error: new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
          params: { reason: 'YouTube could not find the playlist when deletion was requested' },
        }),
      },
      unconfirmed: {
        status: 'unconfirmed',
        error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
          params: { target: 'your playlists' },
        }),
      },
    } as const),
  )('$name', async ({ data: outcome }) => {
    remove.mockResolvedValueOnce(outcome)
    const result = await handleDeletePlaylist(input, getClient, signal)
    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(result.data).toStrictEqual({
      playlistId,
      status: outcome.status,
      error: { code: outcome.error.code, message: outcome.error.message },
    })
    expect(remove).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { stage: 'before', calls: [0, 0, 0] },
      authorization: { stage: 'authorization', calls: [1, 0, 0] },
      ownership: { stage: 'ownership', calls: [1, 1, 0] },
      deletion: { stage: 'deletion', calls: [1, 1, 1] },
    }),
  )('$name', async ({ data: { stage, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    /**
     * @param value - The dependency outcome obtained as the signal is aborted.
     * @returns The pending outcome after cancellation.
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
    } else {
      remove.mockImplementationOnce(() => abortWith(deleted))
    }
    await expect(handleDeletePlaylist(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(
      [getClient, confirm, remove].map((dependency) => dependency.mock.calls.length),
    ).toStrictEqual(calls)
  })

  it.each(
    caseRows(cases.unexpected, { authorization: getClient, ownership: confirm, deletion: remove }),
  )('$name', async ({ data: dependency }) => {
    const error = new TypeError('Unexpected dependency failure')
    dependency.mockRejectedValueOnce(error)
    await expect(handleDeletePlaylist(input, getClient, signal)).rejects.toBe(error)
    expect(confirm).toHaveBeenCalledTimes(dependency === getClient ? 0 : 1)
    expect(remove).toHaveBeenCalledTimes(dependency === remove ? 1 : 0)
  })
})

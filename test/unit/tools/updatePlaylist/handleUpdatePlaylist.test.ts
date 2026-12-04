import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleUpdatePlaylist } from '#src/tools/updatePlaylist/handleUpdatePlaylist'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { fetchPlaylistForUpdate } from '#src/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { updatePlaylist } from '#src/youtubeDataApi/playlists/updatePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleUpdatePlaylistSuite } from '#test/cases/unit/tools/updatePlaylist/handleUpdatePlaylist'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistForUpdate')
vi.mock('#src/youtubeDataApi/playlists/updatePlaylist')

const cases = handleUpdatePlaylistSuite.cases
const getClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked(confirmOwnedPlaylistTarget)
const lookup = vi.mocked(fetchPlaylistForUpdate)
const update = vi.mocked(updatePlaylist)
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const playlistId = 'PL_owned'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_owned'
const original = { id: playlistId, etag: '"revision"', snippet: { title: 'Study' }, status: {} }
const input = { playlist: playlistUrl, description: '' }
const signal = new AbortController().signal
const updated = { status: 'updated' } as const
const denied = failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED, { cause: new Error('private diagnostic') })
const unavailable = failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
  params: { reason: 'The playlist was not found among those owned by the selected channel' },
})
const conflict = new AppError(EN.PLAYLIST_UPDATE_CONFLICT, { cause: new Error('private detail') })

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
  lookup.mockResolvedValue(success(original))
  update.mockResolvedValue(updated)
})

describe('handleUpdatePlaylist', () => {
  it.each(
    caseRows(cases.updated, {
      clear: { playlist: playlistUrl, edits: { description: '' }, includeStatus: false },
      originalLanguage: {
        playlist: playlistId,
        edits: { originalLanguage: 'EN-us' },
        includeStatus: false,
      },
      originalText: {
        playlist: playlistId,
        edits: { title: 'Title', description: 'Notes' },
        includeStatus: false,
      },
      translatedTitle: {
        playlist: playlistId,
        edits: { targetLanguage: 'ja', title: '講義' },
        includeStatus: false,
      },
      translatedClear: {
        playlist: playlistUrl,
        edits: { originalLanguage: 'EN-us', targetLanguage: 'JA', description: '' },
        includeStatus: false,
      },
      translatedText: {
        playlist: playlistId,
        edits: {
          targetLanguage: 'JA',
          title: '講義',
          description: '資料',
          privacyStatus: 'private',
        },
        includeStatus: true,
      },
      visibility: {
        playlist: playlistId,
        edits: { title: ' New ', privacyStatus: 'unlisted' },
        includeStatus: true,
      },
    } as const),
  )('$name', async ({ data: { playlist, edits, includeStatus } }) => {
    const result = await handleUpdatePlaylist({ playlist, ...edits }, getClient, signal)

    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(
      playlistId,
      includeStatus,
      channel.youtubeClient,
      signal,
    )
    expect(update).toHaveBeenCalledExactlyOnceWith(original, edits, channel, signal)
    expect(getClient).toHaveBeenCalledBefore(confirm)
    expect(confirm).toHaveBeenCalledBefore(lookup)
    expect(lookup).toHaveBeenCalledBefore(update)
    expect(update.mock.calls[0]![2]).toBe(channel)
    expect(channel.confirmStillActive).not.toHaveBeenCalled()
    expect(result).toStrictEqual(success({ playlistId, status: 'updated', error: null }))
  })

  it(caseTitle(cases.invalidReference), async () => {
    const result = await handleUpdatePlaylist(
      { ...input, playlist: 'bad reference' },
      getClient,
      signal,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 2007 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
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
    const result = await handleUpdatePlaylist(input, getClient, signal)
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
    expect(lookup).toHaveBeenCalledTimes(data.lookups)
    expect(update).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.updateFailure, {
      notExecuted: { status: 'notExecuted', error: new AppError(EN.AUTH_REGISTRATION_CHANGED) },
      failed: { status: 'failed', error: conflict },
      unconfirmed: {
        status: 'unconfirmed',
        error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
          params: { target: 'the target playlist' },
        }),
      },
    } as const),
  )('$name', async ({ data: outcome }) => {
    update.mockResolvedValueOnce(outcome)
    const result = await handleUpdatePlaylist(input, getClient, signal)
    assert(!result.ok)
    expect(result.error).toBe(outcome.error)
    expect(result.data).toStrictEqual({
      playlistId,
      status: outcome.status,
      error: { code: outcome.error.code, message: outcome.error.message },
    })
    expect(lookup).toHaveBeenCalledOnce()
    expect(update).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { stage: 'before', calls: [0, 0, 0, 0] },
      authorization: { stage: 'authorization', calls: [1, 0, 0, 0] },
      ownership: { stage: 'ownership', calls: [1, 1, 0, 0] },
      lookup: { stage: 'lookup', calls: [1, 1, 1, 0] },
      update: { stage: 'update', calls: [1, 1, 1, 1] },
    }),
  )('$name', async ({ data: { stage, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    /**
     * @param value - The dependency result obtained as the signal is aborted.
     * @returns The pending result after cancellation.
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
      lookup.mockImplementationOnce(() => abortWith(success(original)))
    } else {
      update.mockImplementationOnce(() => abortWith(updated))
    }
    await expect(handleUpdatePlaylist(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(
      [getClient, confirm, lookup, update].map((dependency) => dependency.mock.calls.length),
    ).toStrictEqual(calls)
  })

  it.each(
    caseRows(cases.unexpected, {
      authorization: getClient,
      ownership: confirm,
      lookup,
      update,
    }),
  )('$name', async ({ data: dependency }) => {
    const error = new TypeError('Unexpected dependency failure')
    dependency.mockRejectedValueOnce(error)
    await expect(handleUpdatePlaylist(input, getClient, signal)).rejects.toBe(error)
    expect(update).toHaveBeenCalledTimes(dependency === update ? 1 : 0)
  })
})

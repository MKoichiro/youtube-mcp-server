import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListMyPlaylists } from '#src/tools/listMyPlaylists/handleListMyPlaylists'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchMyPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListMyPlaylistsSuite } from '#test/cases/unit/tools/listMyPlaylists/handleListMyPlaylists'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')

const cases = handleListMyPlaylistsSuite.cases
const channelId = 'channel-a'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()
const fetchPage = vi.mocked(fetchMyPlaylistsPage)
const signal = new AbortController().signal
const empty = { playlists: [], nextPageToken: null }
const cursor = {
  version: 1,
  tool: 'list-my-playlists',
  channelId,
  pageSize: 2,
  pageToken: 'page-2',
} as const

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success({ channelId, youtubeClient, confirmStillActive: confirm }))
  fetchPage.mockResolvedValue(success(empty))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListMyPlaylists', () => {
  it(caseTitle(cases.empty), async () => {
    const result = await handleListMyPlaylists({}, getClient, signal)

    expect(result).toStrictEqual(success({ playlists: [], nextCursor: null }))
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith({ pageSize: 50 }, youtubeClient, signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
    expect(fetchPage).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.continuation), async () => {
    const rows = [{ playlistId: 'PL-a', title: 'Example', itemCount: 0 }]
    fetchPage.mockResolvedValueOnce(success({ playlists: rows, nextPageToken: cursor.pageToken }))

    const first = await handleListMyPlaylists({ pageSize: 2 }, getClient, signal)
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data).toStrictEqual({ playlists: rows, nextCursor: encodePlaylistCursor(cursor) })
    const last = await handleListMyPlaylists({ cursor: first.data.nextCursor }, getClient, signal)

    expect(last).toStrictEqual(success({ playlists: [], nextCursor: null }))
    expect(fetchPage).toHaveBeenNthCalledWith(1, { pageSize: 2 }, youtubeClient, signal)
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { pageSize: 2, pageToken: cursor.pageToken },
      youtubeClient,
      signal,
    )
    expect(getClient).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.invalidCursor, {
      malformed: '!',
      channel: encodePlaylistCursor({ ...cursor, channelId: 'channel-b' }),
      tool: encodePlaylistCursor({ ...cursor, tool: 'list-playlist-items', playlistId: 'PL-a' }),
    }),
  )('$name', async ({ data }) => {
    const result = await handleListMyPlaylists({ cursor: data }, getClient, signal)

    expect(expectFailureResult(result).code).toBe(2008)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    const problem = failure(EN.AUTH_STORE_LOCKED)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListMyPlaylists({}, getClient, signal)).toBe(problem)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pageFailure), async () => {
    const problem = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListMyPlaylists({}, getClient, signal)).toBe(problem)
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.confirmationFailure, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      revoking: failure(EN.AUTH_REVOCATION_IN_PROGRESS),
    }),
  )('$name', async ({ data }) => {
    confirm.mockResolvedValueOnce(data)
    expect(await handleListMyPlaylists({}, getClient, signal)).toBe(data)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(handleListMyPlaylists({}, getClient, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuring, {
      authorize: getClient,
      fetch: fetchPage,
      confirm,
    }),
  )('$name', async ({ data: operation }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.AUTH_STORE_LOCKED))
    })

    await expect(handleListMyPlaylists({}, getClient, controller.signal)).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledTimes(operation === getClient ? 0 : 1)
    expect(confirm).toHaveBeenCalledTimes(operation === confirm ? 1 : 0)
  })

  it(caseTitle(cases.unexpected), async () => {
    const problem = new TypeError('Unexpected failure')
    fetchPage.mockRejectedValueOnce(problem)
    await expect(handleListMyPlaylists({}, getClient, signal)).rejects.toBe(problem)
    expect(confirm).not.toHaveBeenCalled()
  })
})

import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListPlaylistItems } from '#src/tools/listPlaylistItems/handleListPlaylistItems'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListPlaylistItemsSuite } from '#test/cases/unit/tools/listPlaylistItems/handleListPlaylistItems'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')

const cases = handleListPlaylistItemsSuite.cases
const channelId = 'channel-a'
const playlistId = 'PL-123'
const input = { playlist: playlistId }
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()
const fetchPage = vi.mocked(fetchPlaylistItemsPage)
const signal = new AbortController().signal
const empty = { items: [], nextPageToken: null }
const cursor = {
  version: 1,
  tool: 'list-playlist-items',
  playlistId,
  channelId,
  pageSize: 3,
  pageToken: 'page-2',
} as const

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success({ channelId, youtubeClient, confirmStillActive: confirm }))
  fetchPage.mockResolvedValue(success(empty))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListPlaylistItems', () => {
  it.each(
    caseRows(cases.empty, {
      id: playlistId,
      url: `https://www.youtube.com/playlist?list=${playlistId}&si=share`,
    }),
  )('$name', async ({ data: playlist }) => {
    const result = await handleListPlaylistItems({ playlist }, getClient, signal)

    expect(result).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      youtubeClient,
      signal,
    )
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
    expect(fetchPage).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.continuation), async () => {
    const video = { videoId: '01234567890', title: 'Example' }
    const rows = [video, { videoId: null, title: 'Title only' }, video]
    fetchPage.mockResolvedValueOnce(success({ items: rows, nextPageToken: cursor.pageToken }))

    const first = await handleListPlaylistItems(
      { playlist: playlistId, pageSize: 3 },
      getClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data).toStrictEqual({
      playlistId,
      items: rows,
      nextCursor: encodePlaylistCursor(cursor),
    })
    const last = await handleListPlaylistItems({ cursor: first.data.nextCursor }, getClient, signal)

    expect(last).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(fetchPage).toHaveBeenNthCalledWith(1, { playlistId, pageSize: 3 }, youtubeClient, signal)
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { playlistId, pageSize: 3, pageToken: cursor.pageToken },
      youtubeClient,
      signal,
    )
    expect(getClient).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.invalidPlaylist), async () => {
    const result = await handleListPlaylistItems(
      { playlist: 'https://www.youtube.com/playlist' },
      getClient,
      signal,
    )

    expect(expectFailureResult(result).code).toBe(2007)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidCursor, {
      malformed: '!',
      channel: encodePlaylistCursor({ ...cursor, channelId: 'channel-b' }),
      tool: encodePlaylistCursor({
        tool: 'list-my-playlists',
        version: 1,
        channelId,
        pageSize: 3,
        pageToken: cursor.pageToken,
      }),
    }),
  )('$name', async ({ data }) => {
    const result = await handleListPlaylistItems({ cursor: data }, getClient, signal)

    expect(expectFailureResult(result).code).toBe(2008)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    const problem = failure(EN.AUTH_STORE_LOCKED)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(input, getClient, signal)).toBe(problem)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pageFailure), async () => {
    const problem = failure(EN.PLAYLIST_UNAVAILABLE, { params: { httpStatus: 403 } })
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(input, getClient, signal)).toBe(problem)
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.confirmationFailure, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      revoking: failure(EN.AUTH_REVOCATION_IN_PROGRESS),
    }),
  )('$name', async ({ data }) => {
    confirm.mockResolvedValueOnce(data)
    expect(await handleListPlaylistItems(input, getClient, signal)).toBe(data)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(handleListPlaylistItems(input, getClient, AbortSignal.abort(reason))).rejects.toBe(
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

    await expect(handleListPlaylistItems(input, getClient, controller.signal)).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledTimes(operation === getClient ? 0 : 1)
    expect(confirm).toHaveBeenCalledTimes(operation === confirm ? 1 : 0)
  })

  it(caseTitle(cases.unexpected), async () => {
    const problem = new TypeError('Unexpected failure')
    fetchPage.mockRejectedValueOnce(problem)
    await expect(handleListPlaylistItems(input, getClient, signal)).rejects.toBe(problem)
    expect(confirm).not.toHaveBeenCalled()
  })
})

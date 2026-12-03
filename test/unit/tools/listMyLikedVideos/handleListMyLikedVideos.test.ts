import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListMyLikedVideos } from '#src/tools/listMyLikedVideos/handleListMyLikedVideos'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListMyLikedVideosSuite } from '#test/cases/unit/tools/listMyLikedVideos/handleListMyLikedVideos'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/channels/fetchLikedPlaylistId')
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')

const cases = handleListMyLikedVideosSuite.cases
const channelId = 'channel-a'
const playlistId = 'LL-a'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const getClient = vi.fn<GetActiveChannelClient>()
const lookup = vi.mocked(fetchLikedPlaylistId)
const fetchPage = vi.mocked(fetchPlaylistItemsPage)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const signal = new AbortController().signal
const cursor = {
  version: 1,
  tool: 'list-my-liked-videos',
  channelId,
  playlistId,
  pageSize: 2,
  pageToken: 'page-2',
} as const
const continuation = { cursor: encodePlaylistCursor(cursor) }

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success({ channelId, youtubeClient, confirmStillActive: confirm }))
  lookup.mockResolvedValue(success(playlistId))
  fetchPage.mockResolvedValue(success({ items: [], nextPageToken: null }))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListMyLikedVideos', () => {
  it(caseTitle(cases.empty), async () => {
    const result = await handleListMyLikedVideos({}, getClient, signal)

    expect(result).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(channelId, youtubeClient, signal)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      youtubeClient,
      'oauth',
      signal,
    )
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
    expect(getClient).toHaveBeenCalledBefore(lookup)
    expect(lookup).toHaveBeenCalledBefore(fetchPage)
    expect(fetchPage).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.continuedRows), async () => {
    const video = { videoId: YTF.VIDEO_ID.DEFAULT, title: 'Practice' }
    fetchPage.mockResolvedValueOnce(
      success({
        items: [
          { ...video, playlistItemId: 'item-A', playlistPosition: 3 },
          { videoId: null, title: null, playlistItemId: null, playlistPosition: 4 },
        ],
        nextPageToken: null,
      }),
    )

    const result = await handleListMyLikedVideos(continuation, getClient, signal)
    expect(result).toStrictEqual(
      success({
        playlistId,
        items: [video, { videoId: null, title: null }],
        nextCursor: null,
      }),
    )
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: cursor.pageSize, pageToken: cursor.pageToken },
      youtubeClient,
      'oauth',
      signal,
    )
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
  })

  it.each(
    caseRows(cases.invalidCursor, {
      malformed: '!',
      channel: encodePlaylistCursor({ ...cursor, channelId: 'channel-b' }),
      tool: encodePlaylistCursor({ ...cursor, tool: 'list-playlist-items' }),
    }),
  )('$name', async ({ data }) => {
    const result = await handleListMyLikedVideos({ cursor: data }, getClient, signal)
    expect(expectFailureResult(result).code).toBe(2008)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    const problem = failure(EN.AUTH_STORE_LOCKED)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListMyLikedVideos({ cursor: '!' }, getClient, signal)).toBe(problem)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.lookupFailure, {
      unavailable: failure(EN.LIKED_PLAYLIST_ID_UNAVAILABLE),
      channel: failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH),
    }),
  )('$name', async ({ data }) => {
    lookup.mockResolvedValueOnce(data)
    expect(await handleListMyLikedVideos(continuation, getClient, signal)).toBe(data)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pageFailure), async () => {
    const problem = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListMyLikedVideos(continuation, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: cursor.pageSize, pageToken: cursor.pageToken },
      youtubeClient,
      'oauth',
      signal,
    )
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.confirmationFailure), async () => {
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    fetchPage.mockResolvedValueOnce(
      success({
        items: [
          { videoId: null, title: 'Only for A', playlistItemId: 'item-A', playlistPosition: 1 },
        ],
        nextPageToken: null,
      }),
    )
    confirm.mockResolvedValueOnce(problem)
    expect(await handleListMyLikedVideos({}, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(handleListMyLikedVideos({}, getClient, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuring, {
      authorize: { operation: getClient, calls: [1, 0, 0, 0] },
      lookup: { operation: lookup, calls: [1, 1, 0, 0] },
      fetch: { operation: fetchPage, calls: [1, 1, 1, 0] },
      confirm: { operation: confirm, calls: [1, 1, 1, 1] },
    }),
  )('$name', async ({ data: { operation, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.AUTH_STORE_LOCKED))
    })

    await expect(handleListMyLikedVideos({}, getClient, controller.signal)).rejects.toBe(reason)
    expect([getClient, lookup, fetchPage, confirm].map((mock) => mock.mock.calls.length)).toEqual(
      calls,
    )
  })

  it(caseTitle(cases.unexpected), async () => {
    const problem = new TypeError('Unexpected failure')
    lookup.mockRejectedValueOnce(problem)
    await expect(handleListMyLikedVideos({}, getClient, signal)).rejects.toBe(problem)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })
})

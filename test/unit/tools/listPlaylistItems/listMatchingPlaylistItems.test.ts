import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { listMatchingPlaylistItems } from '#src/tools/listPlaylistItems/listMatchingPlaylistItems'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchPlaylistItemCandidates } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidates'
import { fetchPlaylistItemCandidatesPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listMatchingPlaylistItemsSuite } from '#test/cases/unit/tools/listPlaylistItems/listMatchingPlaylistItems'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage')
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistItemCandidates')

const cases = listMatchingPlaylistItemsSuite.cases
const fetchFirst = vi.mocked(fetchPlaylistItemCandidatesPage)
const collect = vi.mocked(fetchPlaylistItemCandidates)
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()
const signal = new AbortController().signal
const playlistId = 'PL-study'
const videoId = YTF.VIDEO_ID.DEFAULT
const request = { playlistId, videoIds: [videoId], inputErrors: [] }
const emptyPage = { items: [], nextPageToken: null }
const item = { playlistItemId: 'entry-A', playlistPosition: 1, videoId, title: null }
const matchedPage = { items: [item], nextPageToken: null }
const error = new AppError(EN.INPUT_INVALID_VIDEO)
const inputErrors = [{ input: 'not a video', error: { code: error.code, message: error.message } }]
const denied = failure(EN.PLAYLIST_UNAVAILABLE, {
  params: { httpStatus: 403, reason: 'access-denied' },
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchFirst.mockResolvedValue(success(emptyPage))
  collect.mockResolvedValue(success([]))
  getClient.mockResolvedValue(
    success({ channelId: 'channel-a', youtubeClient, confirmStillActive: confirm }),
  )
  confirm.mockResolvedValue(success(undefined))
})

describe('listMatchingPlaylistItems', () => {
  it(caseTitle(cases.noValidVideos), async () => {
    const result = await listMatchingPlaylistItems(
      { playlistId, videoIds: [], inputErrors },
      apiKeyClient,
      getClient,
      signal,
    )
    expect(result).toStrictEqual(success({ playlistId, items: [], nextCursor: null, inputErrors }))
    expect(fetchFirst).not.toHaveBeenCalled()
    expect(getClient).not.toHaveBeenCalled()
    expect(collect).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.noMatches), async () => {
    const result = await listMatchingPlaylistItems(request, apiKeyClient, getClient, signal)
    expect(result).toStrictEqual(
      success({ playlistId, items: [], nextCursor: null, inputErrors: [] }),
    )
    expect(fetchFirst).toHaveBeenCalledExactlyOnceWith(
      { playlistId, videoId },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(collect).toHaveBeenCalledExactlyOnceWith(
      { playlistId, videoId },
      emptyPage,
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(collect.mock.calls[0]?.[1]).toBe(emptyPage)
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    fetchFirst.mockResolvedValueOnce(denied)
    const problem = failure(EN.AUTH_STORE_LOCKED)
    getClient.mockResolvedValueOnce(problem)
    expect(await listMatchingPlaylistItems(request, apiKeyClient, getClient, signal)).toBe(problem)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(fetchFirst).toHaveBeenCalledTimes(1)
    expect(collect).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.retryFailure), async () => {
    const missing = failure(EN.PLAYLIST_UNAVAILABLE, {
      params: { httpStatus: 404, reason: 'not-found' },
    })
    fetchFirst.mockResolvedValueOnce(denied).mockResolvedValueOnce(missing)
    expect(await listMatchingPlaylistItems(request, apiKeyClient, getClient, signal)).toBe(missing)
    expect(getClient).toHaveBeenCalledTimes(1)
    expect(fetchFirst).toHaveBeenCalledTimes(2)
    expect(fetchFirst.mock.calls[1]?.[1]).toBe(youtubeClient)
    expect(collect).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.laterFailure, {
      collection: false,
      nextVideo: true,
    }),
  )('$name', async ({ data: secondVideo }) => {
    if (secondVideo) {
      fetchFirst.mockResolvedValueOnce(success(matchedPage)).mockResolvedValueOnce(denied)
      collect.mockResolvedValueOnce(success([item]))
    } else {
      fetchFirst.mockResolvedValueOnce(success({ items: [item], nextPageToken: 'next' }))
      collect.mockResolvedValueOnce(denied)
    }

    const result = await listMatchingPlaylistItems(
      { ...request, videoIds: [videoId, YTF.VIDEO_ID.HTTP_403] },
      apiKeyClient,
      getClient,
      signal,
    )
    expect(result).toBe(denied)
    expect(fetchFirst).toHaveBeenCalledTimes(secondVideo ? 2 : 1)
    expect(collect).toHaveBeenCalledTimes(1)
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.confirmationFailure), async () => {
    fetchFirst.mockResolvedValueOnce(denied).mockResolvedValueOnce(success(matchedPage))
    collect.mockResolvedValueOnce(success([item]))
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    confirm.mockResolvedValueOnce(problem)
    expect(
      await listMatchingPlaylistItems({ ...request, inputErrors }, apiKeyClient, getClient, signal),
    ).toBe(problem)
    expect(fetchFirst).toHaveBeenCalledTimes(2)
    expect(collect).toHaveBeenCalledExactlyOnceWith(
      { playlistId, videoId },
      matchedPage,
      youtubeClient,
      'oauth',
      signal,
    )
    expect(collect).toHaveBeenCalledBefore(confirm)
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before search')
    await expect(
      listMatchingPlaylistItems(
        { playlistId, videoIds: [], inputErrors },
        apiKeyClient,
        getClient,
        AbortSignal.abort(reason),
      ),
    ).rejects.toBe(reason)
    expect(fetchFirst).not.toHaveBeenCalled()
    expect(getClient).not.toHaveBeenCalled()
    expect(collect).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      first: { operation: fetchFirst, afterDenial: false, counts: [1, 0, 0, 0] },
      authorize: { operation: getClient, afterDenial: true, counts: [1, 1, 0, 0] },
      retry: { operation: fetchFirst, afterDenial: true, counts: [2, 1, 0, 0] },
      collect: { operation: collect, afterDenial: true, counts: [2, 1, 1, 0] },
      confirm: { operation: confirm, afterDenial: true, counts: [2, 1, 1, 1] },
    }),
  )('$name', async ({ data: { operation, afterDenial, counts } }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during search')
    if (afterDenial) {
      fetchFirst.mockResolvedValueOnce(denied)
    }
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.AUTH_STORE_LOCKED))
    })

    await expect(
      listMatchingPlaylistItems(request, apiKeyClient, getClient, controller.signal),
    ).rejects.toBe(reason)
    expect(
      [fetchFirst, getClient, collect, confirm].map((mock) => mock.mock.calls.length),
    ).toStrictEqual(counts)
  })
})

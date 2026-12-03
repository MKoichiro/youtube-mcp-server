import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListPlaylistItems } from '#src/tools/listPlaylistItems/handleListPlaylistItems'
import { listMatchingPlaylistItems } from '#src/tools/listPlaylistItems/listMatchingPlaylistItems'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListPlaylistItemsSuite } from '#test/cases/unit/tools/listPlaylistItems/handleListPlaylistItems'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')
vi.mock('#src/tools/listPlaylistItems/listMatchingPlaylistItems')

const cases = handleListPlaylistItemsSuite.cases
const channelId = 'channel-a'
const playlistId = 'PL-123'
const input = { playlist: playlistId }
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()
const fetchPage = vi.mocked(fetchPlaylistItemsPage)
const search = vi.mocked(listMatchingPlaylistItems)
const signal = new AbortController().signal
const empty = { items: [], nextPageToken: null }
const invalidInput = {
  input: 'broken',
  error: { code: 2001, message: new AppError(EN.INPUT_INVALID_VIDEO).message },
}
const cursor = {
  version: 1,
  tool: 'list-playlist-items',
  playlistId,
  channelId,
  pageSize: 3,
  pageToken: 'page-2',
} as const
const apiKeyCursor = { ...cursor, channelId: null }
const apiKeyContinuation = { cursor: encodePlaylistCursor(apiKeyCursor) }
const accessDenied = failure(EN.PLAYLIST_UNAVAILABLE, {
  params: { httpStatus: 403, reason: 'access-denied' },
})
const notFound = failure(EN.PLAYLIST_UNAVAILABLE, {
  params: { httpStatus: 404, reason: 'not-found' },
})

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success({ channelId, youtubeClient, confirmStillActive: confirm }))
  fetchPage.mockResolvedValue(success(empty))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListPlaylistItems', () => {
  it.each(
    caseRows(cases.match, {
      success: success({ playlistId, items: [], nextCursor: null, inputErrors: [invalidInput] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data: outcome }) => {
    const videoId = YTF.VIDEO_ID.DEFAULT
    search.mockResolvedValueOnce(outcome)
    const result = await handleListPlaylistItems(
      {
        playlist: 'https://www.youtube.com/playlist?list=' + playlistId,
        match: ['https://youtu.be/' + videoId, invalidInput.input, videoId],
      },
      apiKeyClient,
      getClient,
      signal,
    )
    expect(result).toBe(outcome)
    expect(search).toHaveBeenCalledExactlyOnceWith(
      { playlistId, videoIds: [videoId], inputErrors: [invalidInput] },
      apiKeyClient,
      getClient,
      signal,
    )
    expect(search.mock.calls[0]?.[1]).toBe(apiKeyClient)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(getClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidMatchPlaylist), async () => {
    const result = await handleListPlaylistItems(
      { playlist: 'https://www.youtube.com/playlist', match: [YTF.VIDEO_ID.DEFAULT] },
      apiKeyClient,
      getClient,
      signal,
    )
    expect(expectFailureResult(result).code).toBe(2007)
    expect(search).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(getClient).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.empty, {
      id: playlistId,
      url: `https://www.youtube.com/playlist?list=${playlistId}&si=share`,
    }),
  )('$name', async ({ data: playlist }) => {
    const result = await handleListPlaylistItems({ playlist }, apiKeyClient, getClient, signal)

    expect(result).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(fetchPage.mock.calls[0]?.[1]).toBe(apiKeyClient)
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.continuation), async () => {
    const video = { videoId: '01234567890', title: 'Example' }
    const rows = [
      { ...video, playlistItemId: 'item-A', playlistPosition: 1 },
      { videoId: null, title: 'Title only', playlistItemId: null, playlistPosition: null },
      { ...video, playlistItemId: 'item-C', playlistPosition: 3 },
    ]
    fetchPage.mockResolvedValueOnce(success({ items: rows, nextPageToken: cursor.pageToken }))

    const first = await handleListPlaylistItems(
      { playlist: playlistId, pageSize: 3 },
      apiKeyClient,
      getClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data).toStrictEqual({
      playlistId,
      items: rows,
      nextCursor: encodePlaylistCursor(apiKeyCursor),
    })
    const last = await handleListPlaylistItems(
      { cursor: first.data.nextCursor },
      apiKeyClient,
      getClient,
      signal,
    )

    expect(last).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(fetchPage).toHaveBeenNthCalledWith(
      1,
      { playlistId, pageSize: 3 },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { playlistId, pageSize: 3, pageToken: cursor.pageToken },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.oauthFallback, { denied: accessDenied, missing: notFound }))(
    '$name',
    async ({ data: keyFailure }) => {
      fetchPage
        .mockResolvedValueOnce(keyFailure)
        .mockResolvedValueOnce(success({ items: [], nextPageToken: cursor.pageToken }))

      const result = await handleListPlaylistItems(
        {
          playlist: `https://www.youtube.com/playlist?list=${playlistId}`,
          pageSize: cursor.pageSize,
        },
        apiKeyClient,
        getClient,
        signal,
      )
      assert(result.ok && result.data.nextCursor !== null)
      expect(result.data).toStrictEqual({
        playlistId,
        items: [],
        nextCursor: encodePlaylistCursor(cursor),
      })
      const request = { playlistId, pageSize: cursor.pageSize }
      expect(fetchPage).toHaveBeenCalledTimes(2)
      expect(fetchPage).toHaveBeenNthCalledWith(1, request, apiKeyClient, 'api-key', signal)
      expect(fetchPage).toHaveBeenNthCalledWith(2, request, youtubeClient, 'oauth', signal)
      expect(fetchPage.mock.calls[0]?.[1]).toBe(apiKeyClient)
      expect(fetchPage.mock.calls[1]?.[1]).toBe(youtubeClient)
      expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
      expect(fetchPage).toHaveBeenCalledBefore(getClient)
      expect(confirm).toHaveBeenCalledExactlyOnceWith()
      expect(fetchPage.mock.invocationCallOrder[1]).toBeLessThan(
        confirm.mock.invocationCallOrder[0]!,
      )

      const last = await handleListPlaylistItems(
        { cursor: result.data.nextCursor },
        apiKeyClient,
        getClient,
        signal,
      )
      expect(last).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
      expect(fetchPage).toHaveBeenCalledTimes(3)
      expect(fetchPage).toHaveBeenNthCalledWith(
        3,
        { ...request, pageToken: cursor.pageToken },
        youtubeClient,
        'oauth',
        signal,
      )
      expect(getClient).toHaveBeenCalledTimes(2)
      expect(confirm).toHaveBeenCalledTimes(2)
    },
  )

  it.each(
    caseRows(cases.firstPageFailure, {
      unsupported: failure(EN.PLAYLIST_UNAVAILABLE, {
        params: { httpStatus: 403, reason: 'unsupported' },
      }),
      invalidKey: failure(EN.YOUTUBE_AUTH_ERROR, { params: { httpStatus: 401 } }),
      restriction: failure(EN.YOUTUBE_PERMISSION_ERROR, { params: { httpStatus: 403 } }),
      quota: failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } }),
      timeout: failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10000 } }),
      network: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data: problem }) => {
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(input, apiKeyClient, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.apiKeyContinuation), async () => {
    const rows = [
      {
        videoId: YTF.VIDEO_ID.DEFAULT,
        title: 'Example',
        playlistItemId: 'item-D',
        playlistPosition: 4,
      },
    ]
    const nextToken = 'page-3'
    fetchPage.mockResolvedValueOnce(success({ items: rows, nextPageToken: nextToken }))

    const page = await handleListPlaylistItems(apiKeyContinuation, apiKeyClient, getClient, signal)
    assert(page.ok && page.data.nextCursor !== null)
    expect(page.data).toStrictEqual({
      playlistId,
      items: rows,
      nextCursor: encodePlaylistCursor({ ...apiKeyCursor, pageToken: nextToken }),
    })
    const last = await handleListPlaylistItems(
      { cursor: page.data.nextCursor },
      apiKeyClient,
      getClient,
      signal,
    )

    expect(last).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(fetchPage).toHaveBeenCalledTimes(2)
    for (const [index, token] of [cursor.pageToken, nextToken].entries()) {
      expect(fetchPage).toHaveBeenNthCalledWith(
        index + 1,
        { playlistId, pageSize: cursor.pageSize, pageToken: token },
        apiKeyClient,
        'api-key',
        signal,
      )
      expect(fetchPage.mock.calls[index]?.[1]).toBe(apiKeyClient)
    }
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.apiKeyContinuationFailure, {
      denied: { httpStatus: 403, reason: 'access-denied' },
      missing: { httpStatus: 404, reason: 'not-found' },
    } as const),
  )('$name', async ({ data: params }) => {
    const problem = failure(EN.PLAYLIST_UNAVAILABLE, { params })
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(apiKeyContinuation, apiKeyClient, getClient, signal)).toBe(
      problem,
    )
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: cursor.pageSize, pageToken: cursor.pageToken },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.apiKeyCancellation, {
      success: { continued: true, response: success({ items: [], nextPageToken: 'page-3' }) },
      failure: { continued: true, response: accessDenied },
      initialSuccess: { continued: false, response: success(empty) },
      initialFailure: { continued: false, response: accessDenied },
    }),
  )('$name', async ({ data: { continued, response } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    fetchPage.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(response)
    })

    await expect(
      handleListPlaylistItems(
        continued ? apiKeyContinuation : input,
        apiKeyClient,
        getClient,
        controller.signal,
      ),
    ).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      continued
        ? { playlistId, pageSize: cursor.pageSize, pageToken: cursor.pageToken }
        : { playlistId, pageSize: 50 },
      apiKeyClient,
      'api-key',
      controller.signal,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidPlaylist), async () => {
    const result = await handleListPlaylistItems(
      { playlist: 'https://www.youtube.com/playlist' },
      apiKeyClient,
      getClient,
      signal,
    )

    expect(expectFailureResult(result).code).toBe(2007)
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidCursor, {
      malformed: { value: '!', authorizationCalls: 0 },
      channel: {
        value: encodePlaylistCursor({ ...cursor, channelId: 'channel-b' }),
        authorizationCalls: 1,
      },
      tool: {
        value: encodePlaylistCursor({
          tool: 'list-my-playlists',
          version: 1,
          channelId,
          pageSize: 3,
          pageToken: cursor.pageToken,
        }),
        authorizationCalls: 0,
      },
    }),
  )('$name', async ({ data: { value, authorizationCalls } }) => {
    const result = await handleListPlaylistItems({ cursor: value }, apiKeyClient, getClient, signal)

    expect(expectFailureResult(result).code).toBe(2008)
    expect(getClient).toHaveBeenCalledTimes(authorizationCalls)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each([
    { name: caseTitle(cases.authorizationFailure), problem: failure(EN.AUTH_STORE_LOCKED) },
    {
      name: caseTitle(cases.connectionRequired),
      problem: failure(EN.AUTH_CONNECTION_REQUIRED, {
        params: { loginCommand: 'auth login --client-file <path>' },
      }),
    },
  ])('$name', async ({ problem }) => {
    fetchPage.mockResolvedValueOnce(notFound)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(input, apiKeyClient, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      apiKeyClient,
      'api-key',
      signal,
    )
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each([
    { name: caseTitle(cases.pageFailure), problem: accessDenied },
    {
      name: caseTitle(cases.oauthQuota),
      problem: failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } }),
    },
  ])('$name', async ({ problem }) => {
    fetchPage.mockResolvedValueOnce(notFound).mockResolvedValueOnce(problem)
    expect(await handleListPlaylistItems(input, apiKeyClient, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { playlistId, pageSize: 50 },
      youtubeClient,
      'oauth',
      signal,
    )
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.confirmationFailure, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      revoking: failure(EN.AUTH_REVOCATION_IN_PROGRESS),
    }),
  )('$name', async ({ data }) => {
    fetchPage.mockResolvedValueOnce(accessDenied)
    confirm.mockResolvedValueOnce(data)
    expect(await handleListPlaylistItems(input, apiKeyClient, getClient, signal)).toBe(data)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(
      handleListPlaylistItems(input, apiKeyClient, getClient, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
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
    fetchPage.mockResolvedValueOnce(accessDenied)
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.AUTH_STORE_LOCKED))
    })

    await expect(
      handleListPlaylistItems(input, apiKeyClient, getClient, controller.signal),
    ).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledTimes(operation === getClient ? 1 : 2)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', controller.signal)
    expect(confirm).toHaveBeenCalledTimes(operation === confirm ? 1 : 0)
  })

  it(caseTitle(cases.unexpected), async () => {
    const problem = new TypeError('Unexpected failure')
    fetchPage.mockRejectedValueOnce(problem)
    await expect(handleListPlaylistItems(input, apiKeyClient, getClient, signal)).rejects.toBe(
      problem,
    )
    expect(confirm).not.toHaveBeenCalled()
  })
})

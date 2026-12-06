import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListChannelPlaylists } from '#src/tools/listChannelPlaylists/handleListChannelPlaylists'
import {
  decodePlaylistCursor,
  encodePlaylistCursor,
} from '#src/tools/playlistPagination/playlistCursorCodec'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchChannelPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListChannelPlaylistsSuite } from '#test/cases/unit/tools/listChannelPlaylists/handleListChannelPlaylists'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/channels/fetchChannelIdForHandle')
vi.mock('#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage')

const cases = handleListChannelPlaylistsSuite.cases
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const lookup = vi.mocked(fetchChannelIdForHandle)
const fetchPage = vi.mocked(fetchChannelPlaylistsPage)
const signal = new AbortController().signal
const channelId = 'UCabcdefghijklmnopqrstuv'
const handle = '@日本語'
const pageToken = ' +/次=\n'
const empty = { playlists: [], nextPageToken: null }
const playlists = [{ playlistId: 'PLstudy', title: 'Study', itemCount: 0 }]

beforeEach(() => {
  vi.resetAllMocks()
  lookup.mockResolvedValue(success(channelId))
  fetchPage.mockResolvedValue(success(empty))
})

describe('handleListChannelPlaylists', () => {
  it.each(
    caseRows(cases.channelId, {
      defaultSize: { channel: channelId },
      maxSize: { channel: `https://www.youtube.com/channel/${channelId}/playlists`, pageSize: 50 },
    }),
  )('$name', async ({ data }) => {
    const result = await handleListChannelPlaylists(data, apiKeyClient, signal)

    expect(result).toStrictEqual(success({ channelId, playlists: [], nextCursor: null }))
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { channelId, pageSize: 50 },
      apiKeyClient,
      signal,
    )
  })

  it(caseTitle(cases.handle), async () => {
    fetchPage.mockResolvedValueOnce(success({ playlists, nextPageToken: null }))
    const result = await handleListChannelPlaylists(
      { channel: `youtube.com/@${encodeURIComponent('日本語')}/videos`, pageSize: 1 },
      apiKeyClient,
      signal,
    )

    expect(result).toStrictEqual(success({ channelId, playlists, nextCursor: null }))
    expect(lookup).toHaveBeenCalledExactlyOnceWith(handle, apiKeyClient, 'api-key', signal)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { channelId, pageSize: 1 },
      apiKeyClient,
      signal,
    )
    expect(lookup).toHaveBeenCalledBefore(fetchPage)
  })

  it(caseTitle(cases.continuation), async () => {
    fetchPage.mockResolvedValueOnce(success({ playlists: [], nextPageToken: pageToken }))
    const first = await handleListChannelPlaylists(
      { channel: handle, pageSize: 3 },
      apiKeyClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data.channelId).toBe(channelId)
    expect(first.data.playlists).toStrictEqual([])
    expect(decodePlaylistCursor(first.data.nextCursor)).toStrictEqual({
      version: 1,
      tool: 'list-channel-playlists',
      channelId: null,
      targetChannelId: channelId,
      pageSize: 3,
      pageToken,
    })
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { channelId, pageSize: 3 },
      apiKeyClient,
      signal,
    )

    const last = await handleListChannelPlaylists(
      { cursor: first.data.nextCursor },
      apiKeyClient,
      signal,
    )
    expect(last).toStrictEqual(success({ channelId, playlists: [], nextCursor: null }))
    expect(lookup).toHaveBeenCalledExactlyOnceWith(handle, apiKeyClient, 'api-key', signal)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { channelId, pageSize: 3, pageToken },
      apiKeyClient,
      signal,
    )
  })

  it.each(
    caseRows(cases.invalidInput, {
      displayName: { input: { channel: 'Channel display name' }, code: 2009 },
      malformed: { input: { cursor: '!' }, code: 2008 },
      otherTool: {
        input: {
          cursor: encodePlaylistCursor({
            version: 1,
            tool: 'list-my-playlists',
            channelId,
            pageSize: 2,
            pageToken,
          }),
        },
        code: 2008,
      },
    }),
  )('$name', async ({ data: { input, code } }) => {
    const result = await handleListChannelPlaylists(input, apiKeyClient, signal)
    expect(expectFailureResult(result).code).toBe(code)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.lookupFailure), async () => {
    const problem = failure(EN.YOUTUBE_NETWORK_ERROR)
    lookup.mockResolvedValueOnce(problem)
    expect(await handleListChannelPlaylists({ channel: handle }, apiKeyClient, signal)).toBe(
      problem,
    )
    expect(lookup).toHaveBeenCalledOnce()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pageFailure), async () => {
    const problem = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListChannelPlaylists({ channel: channelId }, apiKeyClient, signal)).toBe(
      problem,
    )
    expect(fetchPage).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(
      handleListChannelPlaylists({ channel: handle }, apiKeyClient, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelLookup, {
      success: success(channelId),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    lookup.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(
      handleListChannelPlaylists({ channel: handle }, apiKeyClient, controller.signal),
    ).rejects.toBe(reason)
    expect(lookup).toHaveBeenCalledOnce()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelPage, {
      success: success({ playlists, nextPageToken: pageToken }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    fetchPage.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(
      handleListChannelPlaylists({ channel: channelId }, apiKeyClient, controller.signal),
    ).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unexpected, {
      lookup,
      page: fetchPage,
    }),
  )('$name', async ({ data: operation }) => {
    const problem = new TypeError('Unexpected failure')
    operation.mockRejectedValueOnce(problem)
    await expect(
      handleListChannelPlaylists({ channel: handle }, apiKeyClient, signal),
    ).rejects.toBe(problem)
    expect(lookup).toHaveBeenCalledOnce()
    expect(fetchPage).toHaveBeenCalledTimes(operation === lookup ? 0 : 1)
  })
})

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { handleListMyLikedVideos } from '#src/tools/listMyLikedVideos/handleListMyLikedVideos'
import { caseTitle } from '#test/cases/helpers'
import { handleListMyLikedVideosSuite } from '#test/cases/integration/tools/listMyLikedVideos/handleListMyLikedVideos'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = handleListMyLikedVideosSuite.cases
const channelId = 'UC-active'
const playlistId = 'LL-first'
const pageToken = 'next +/='
const videoId = YTF.VIDEO_ID.DEFAULT
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn(() => Promise.resolve(success(undefined)))
const getClient = vi.fn<GetActiveChannelClient>(() =>
  Promise.resolve(success({ channelId, youtubeClient, confirmStillActive })),
)
const signal = new AbortController().signal

beforeEach(() => {
  send.mockReset()
  confirmStillActive.mockClear()
  getClient.mockClear()
})

/**
 * @param likes - Playlist ID returned by YouTube for the selected channel.
 * @returns The HTTP response to the channel lookup.
 */
const channelResponse = (likes: string): Response =>
  Response.json({ items: [{ id: channelId, contentDetails: { relatedPlaylists: { likes } } }] })

/**
 * @returns URLs received by the SDK transport in request order.
 */
const requests = (): URL[] =>
  send.mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : input))

/**
 * Read a first page through the handler and the SDK and check its rows.
 *
 * @returns The cursor supplied to the next call.
 * @throws If the first page fails, loses a row, or omits its cursor.
 */
const readFirstCursor = async (): Promise<string> => {
  const item = { snippet: { resourceId: { videoId }, title: 'Study' } }
  send
    .mockResolvedValueOnce(channelResponse(playlistId))
    .mockResolvedValueOnce(Response.json({ items: [item, {}, item], nextPageToken: pageToken }))
  const first = await handleListMyLikedVideos({ pageSize: 3 }, getClient, signal)
  assert(first.ok, 'Expected the first page to succeed')
  expect(first.data.playlistId).toBe(playlistId)
  expect(first.data.items).toStrictEqual([
    { videoId, title: 'Study' },
    { videoId: null, title: null },
    { videoId, title: 'Study' },
  ])
  assert(typeof first.data.nextCursor === 'string', 'Expected a continuation cursor')
  return first.data.nextCursor
}

describe('handleListMyLikedVideos with the YouTube SDK', () => {
  it(caseTitle(cases.pagination), async () => {
    const cursor = await readFirstCursor()
    send
      .mockResolvedValueOnce(channelResponse(playlistId))
      .mockResolvedValueOnce(Response.json({ items: [] }))
    const last = await handleListMyLikedVideos({ cursor }, getClient, signal)

    expect(last).toStrictEqual(success({ playlistId, items: [], nextCursor: null }))
    expect(getClient.mock.calls).toStrictEqual([
      ['read', signal],
      ['read', signal],
    ])
    expect(confirmStillActive).toHaveBeenCalledTimes(2)
    const urls = requests()
    expect(urls.map((url) => url.pathname)).toStrictEqual([
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
    ])
    for (const url of [urls[0]!, urls[2]!]) {
      expect(url.searchParams.get('mine')).toBe('true')
      expect(url.searchParams.get('part')).toBe('contentDetails')
      expect(url.searchParams.has('pageToken')).toBe(false)
    }
    for (const url of [urls[1]!, urls[3]!]) {
      expect(url.searchParams.get('playlistId')).toBe(playlistId)
      expect(url.searchParams.get('maxResults')).toBe('3')
    }
    expect(urls[1]!.searchParams.has('pageToken')).toBe(false)
    expect(urls[3]!.searchParams.get('pageToken')).toBe(pageToken)
    for (const [, options] of send.mock.calls) {
      expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
    }
  })

  it(caseTitle(cases.changedPlaylist), async () => {
    const cursor = await readFirstCursor()
    send.mockResolvedValueOnce(channelResponse('LL-replacement'))
    const result = await handleListMyLikedVideos({ cursor }, getClient, signal)

    expect(expectFailureResult(result).code).toBe(2008)
    expect(requests().map((url) => url.pathname)).toStrictEqual([
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
      '/youtube/v3/channels',
    ])
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.continuationFailure), async () => {
    const cursor = await readFirstCursor()
    send
      .mockResolvedValueOnce(channelResponse(playlistId))
      .mockResolvedValueOnce(
        Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }),
      )
    const result = await handleListMyLikedVideos({ cursor }, getClient, signal)

    const error = expectFailureResult(result)
    expect(error.name).toBe('YOUTUBE_QUOTA_EXCEEDED')
    expect(error.code).toBe(3007)
    expect(send).toHaveBeenCalledTimes(4)
    expect(requests()[3]!.searchParams.get('pageToken')).toBe(pageToken)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
})

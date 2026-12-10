import { youtube } from '@googleapis/youtube'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { AuthStore } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { success } from '#src/result/index'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { handleListChannelPlaylists } from '#src/tools/listChannelPlaylists/handleListChannelPlaylists'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListChannelPlaylistsSuite } from '#test/cases/integration/tools/listChannelPlaylists/handleListChannelPlaylists'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/auth/store/resolveAuthStore', () => ({ resolveAuthStore: vi.fn() }))

const cases = handleListChannelPlaylistsSuite.cases
const signal = new AbortController().signal
const channelId = 'UCabcdefghijklmnopqrstuv'
const channelsPath = '/youtube/v3/channels'
const playlistsPath = '/youtube/v3/playlists'
const pageToken = ' +/次=\n'
const privateRow = { status: { privacyStatus: 'private' } }
const unlistedRow = { status: { privacyStatus: 'unlisted' } }
const publicRow = {
  id: 'PL-first',
  status: { privacyStatus: 'public' },
  snippet: { title: 'Study' },
  contentDetails: { itemCount: 0 },
}
const linkedStore = {
  version: 1,
  status: 'ready',
  clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
  activeChannelId: 'channel-other',
  channels: [{ channelId: 'channel-other', displayName: 'Other', refreshToken: 'example-token' }],
} satisfies AuthStoreState

/**
 * Connect the SDK to a loopback endpoint with one response for each expected request.
 *
 * @param replies - HTTP bodies and optional status codes in arrival order.
 * @returns The API-key client, recorded requests, and observed authorization headers.
 */
const startFixture = async (...replies: { body: unknown; status?: number }[]) => {
  const authorizationHeaders: (string | undefined)[] = []
  const server = await createYoutubeHttpServer((request, response) => {
    authorizationHeaders.push(request.headers.authorization)
    const reply = replies.shift() ?? { status: 500, body: {} }
    response.writeHead(reply.status ?? 200).end(JSON.stringify(reply.body))
  })
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { client, requests: server.requests, authorizationHeaders }
}

describe('handleListChannelPlaylists with the YouTube SDK', () => {
  it.each(caseRows(cases.handlePages, { unlinked: null, linked: JSON.stringify(linkedStore) }))(
    '$name',
    async ({ data: record }) => {
      const store: AuthStore = {
        readRecord: vi.fn(() => Promise.resolve(success(record))),
        withWriteLock: vi.fn(),
      }
      vi.mocked(resolveAuthStore).mockReturnValue(success(store))
      const { client, requests, authorizationHeaders } = await startFixture(
        { body: { items: [{ id: channelId }] } },
        { body: { items: [privateRow, unlistedRow], nextPageToken: pageToken } },
        { body: { items: [publicRow, privateRow, { status: { privacyStatus: 'public' } }] } },
      )
      const { youtubeClient } = createToolDependencies(
        { youtubeClient: client, videoAnalysis: null },
        vi.fn(),
      )
      const first = await handleListChannelPlaylists(
        { channel: 'youtube.com/@日本語/videos', pageSize: 3 },
        youtubeClient,
        signal,
      )
      assert(first.ok && first.data.nextCursor !== null)
      expect(first.data.channelId).toBe(channelId)
      expect(first.data.playlists).toStrictEqual([])
      expect(requests.map(({ url }) => url.pathname)).toStrictEqual([channelsPath, playlistsPath])
      expect(requests[0]!.url.searchParams.get('forHandle')).toBe('@日本語')
      expect(requests[1]!.url.searchParams.has('pageToken')).toBe(false)

      const last = await handleListChannelPlaylists(
        { cursor: first.data.nextCursor },
        youtubeClient,
        signal,
      )
      expect(last).toStrictEqual(
        success({
          channelId,
          playlists: [
            { playlistId: 'PL-first', title: 'Study', itemCount: 0 },
            { playlistId: null, title: null, itemCount: null },
          ],
          nextCursor: null,
        }),
      )
      expect(requests.map(({ url }) => url.pathname)).toStrictEqual([
        channelsPath,
        playlistsPath,
        playlistsPath,
      ])
      for (const { method, url } of requests) {
        expect(method).toBe('GET')
        expect(url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
      }
      for (const { url } of requests.slice(1)) {
        expect(url.searchParams.get('channelId')).toBe(channelId)
        expect(url.searchParams.get('maxResults')).toBe('3')
      }
      expect(requests[2]!.url.searchParams.get('pageToken')).toBe(pageToken)
      expect(authorizationHeaders).toStrictEqual([undefined, undefined, undefined])
      expect(store.readRecord).not.toHaveBeenCalled()
      expect(store.withWriteLock).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.directId), async () => {
    const { client, requests } = await startFixture({ body: { items: [] } })
    expect(await handleListChannelPlaylists({ channel: channelId }, client, signal)).toStrictEqual(
      success({ channelId, playlists: [], nextCursor: null }),
    )
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual([playlistsPath])
    expect(requests[0]!.url.searchParams.get('channelId')).toBe(channelId)
    expect(requests[0]!.url.searchParams.get('maxResults')).toBe('50')
    expect(requests[0]!.url.searchParams.has('pageToken')).toBe(false)
  })

  it.each(
    caseRows(cases.failure, {
      missingHandle: {
        input: { channel: '@missing' },
        reply: { body: { items: [] } },
        path: channelsPath,
        code: 3235,
      },
      unknownPrivacy: {
        input: { channel: channelId },
        reply: { body: { items: [publicRow, {}], nextPageToken: pageToken } },
        path: playlistsPath,
        code: 3006,
      },
      expiredToken: {
        input: {
          cursor: encodePlaylistCursor({
            version: 1,
            tool: 'list-channel-playlists',
            channelId: null,
            targetChannelId: channelId,
            pageSize: 3,
            pageToken,
          }),
        },
        reply: { status: 400, body: { error: { errors: [{ reason: 'invalidPageToken' }] } } },
        path: playlistsPath,
        code: 2008,
      },
    }),
  )('$name', async ({ data: { input, reply, path, code } }) => {
    const { client, requests } = await startFixture(reply)
    const result = await handleListChannelPlaylists(input, client, signal)
    expect(expectFailureResult(result).code).toBe(code)
    expect(result).not.toHaveProperty('data')
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual([path])
  })
})

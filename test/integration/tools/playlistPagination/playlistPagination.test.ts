import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, describe, expect, it } from 'vitest'

import { type Result, success } from '#src/result/index'
import { listMyPlaylistsOutputSchema } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import { handleListPlaylistItems } from '#src/tools/listPlaylistItems/handleListPlaylistItems'
import { listPlaylistItemsOutputSchema } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import {
  buildMyPlaylistsPage,
  buildPlaylistItemsPage,
} from '#src/tools/playlistPagination/buildPlaylistPages'
import {
  resolveMyPlaylistsPageRequest,
  resolvePlaylistItemsPageRequest,
} from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import {
  fetchMyPlaylistsPage,
  fetchPlaylistItemsPage,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseTitle } from '#test/cases/helpers'
import { playlistPaginationSuite } from '#test/cases/integration/tools/playlistPagination/playlistPagination'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = playlistPaginationSuite.cases
const channelId = 'UC-active'
const playlistId = 'PL-test'
const pageTokens = ['second-page', 'third-page']

// Preserve the exact JSON field order emitted by v1.0.0 independently of the current encoder.
const legacyCursorPrefix =
  '{"version":1,"channelId":"UC-active","pageSize":50,"pageToken":"second-page",'
const legacyMyPlaylistsCursor = Buffer.from(
  legacyCursorPrefix + '"tool":"list-my-playlists"}',
).toString('base64url')
const legacyPlaylistItemsCursor = Buffer.from(
  legacyCursorPrefix + '"tool":"list-playlist-items","playlistId":"PL-test"}',
).toString('base64url')

/**
 * @param result - Request conditions or retrieval result expected to succeed.
 * @returns The successful result's data.
 * @throws If the assertion encounters a failure result.
 */
const readSuccess = <T>(result: Result<T>): T => {
  assert(result.ok, 'Expected the playlist operation to succeed')
  return result.data
}

/**
 * Redirect the SDK's HTTP transport and serve identical data for repeated page tokens.
 * @param items - Raw YouTube response rows distributed across three pages.
 * @returns An authorized client and an array that records the URL of each request.
 */
const createPagedClient = (items: unknown[]) => {
  const urls: URL[] = []
  const auth = new OAuth2Client({
    credentials: { access_token: 'test-token' },
    useAuthRequestParameters: false,
  })
  auth.transporter.defaults.fetchImplementation = (input) => {
    const url = new URL(input instanceof Request ? input.url : input)
    urls.push(url)
    const token = url.searchParams.get('pageToken')
    const index = token === null ? 0 : pageTokens.indexOf(token) + 1
    if (token !== null && index === 0) {
      return Promise.resolve(Response.json({ error: 'Unrecognized page token' }, { status: 400 }))
    }
    return Promise.resolve(
      Response.json({
        items: items.slice(index * 50, (index + 1) * 50),
        nextPageToken: pageTokens[index],
        pageInfo: { totalResults: 0 },
      }),
    )
  }
  return { client: youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE }), urls }
}

/**
 * Pass only the public cursor to subsequent requests and reread page two after checking all rows.
 * @param readPage - Operation returning the next page for a cursor or the first page when omitted.
 * @param rows - Function extracting rows from the tool's public page.
 * @param expected - Expected rows concatenated in retrieval order.
 * @param legacyCursor - Fixed v1.0.0 cursor for the second page.
 * @returns The first page's cursor after verifying all three pages and rereading the second.
 * @throws If a page cannot be read, a required cursor is missing or the page contents fail an assertion.
 */
const followPages = async <Page extends { nextCursor: string | null }, Row>(
  readPage: (cursor?: string) => Promise<Page>,
  rows: (page: Page) => Row[],
  expected: Row[],
  legacyCursor: string,
): Promise<string> => {
  const first = await readPage()
  const firstCursor = first.nextCursor
  assert(typeof firstCursor === 'string', 'Expected a cursor for the second page')
  const second = await readPage(firstCursor)
  const secondCursor = second.nextCursor
  assert(typeof secondCursor === 'string', 'Expected a cursor for the third page')
  const last = await readPage(secondCursor)
  expect(last.nextCursor).toBeNull()
  expect([rows(first).length, rows(second).length, rows(last).length]).toEqual([50, 50, 20])
  expect([...rows(first), ...rows(second), ...rows(last)]).toStrictEqual(expected)
  expect(firstCursor).toBe(legacyCursor)
  expect(await readPage(legacyCursor)).toStrictEqual(second)
  return firstCursor
}

/**
 * Check for one HTTP request per page and identical retrieval conditions when rereading page two.
 * @param urls - All request URLs recorded at the SDK's HTTP destination.
 * @param resource - Name of the YouTube API resource read by this tool.
 * @returns Nothing. Assertions verify the destination and request conditions.
 * @throws If the sequence, destination or query parameters differ from expectations.
 */
const expectRequests = (urls: URL[], resource: 'playlists' | 'playlistItems') => {
  expect(urls.map((url) => url.searchParams.get('pageToken'))).toStrictEqual([
    null,
    'second-page',
    'third-page',
    'second-page',
  ])
  for (const url of urls) {
    expect(url.pathname).toBe('/youtube/v3/' + resource)
    expect(url.searchParams.get('maxResults')).toBe('50')
    expect(url.searchParams.get('mine')).toBe(resource === 'playlists' ? 'true' : null)
    expect(url.searchParams.get('playlistId')).toBe(
      resource === 'playlistItems' ? playlistId : null,
    )
  }
}

describe('playlist pagination', () => {
  it(caseTitle(cases.myPlaylists), async () => {
    const expected = Array.from({ length: 120 }, (_, index) => ({
      playlistId: 'PL' + index,
      title: 'Playlist ' + index,
      itemCount: index === 50 ? null : index,
    }))
    const { client, urls } = createPagedClient(
      expected.map((row) => ({
        id: row.playlistId,
        snippet: { title: row.title },
        contentDetails: row.itemCount === null ? {} : { itemCount: row.itemCount },
      })),
    )
    const signal = new AbortController().signal
    /**
     * @param cursor - Public cursor from the previous page. Omit to start with the default page size.
     * @returns One page validated against the public owned playlist schema.
     * @throws If the request or fetch fails or the output violates the public schema.
     */
    const readPage = async (cursor?: string) => {
      const input = cursor === undefined ? {} : { cursor }
      const request = readSuccess(resolveMyPlaylistsPageRequest(input, channelId))
      const data = readSuccess(await fetchMyPlaylistsPage(request, client, signal))
      return listMyPlaylistsOutputSchema.parse(buildMyPlaylistsPage(data, request, channelId))
    }

    const cursor = await followPages(
      readPage,
      (page) => page.playlists,
      expected,
      legacyMyPlaylistsCursor,
    )
    expect(expectFailureResult(resolvePlaylistItemsPageRequest({ cursor })).code).toBe(2008)
    expect(
      expectFailureResult(resolveMyPlaylistsPageRequest({ cursor }, 'other-channel')).code,
    ).toBe(2008)
    expectRequests(urls, 'playlists')
  })

  it(caseTitle(cases.playlistItems), async () => {
    const expected = Array.from({ length: 120 }, (_, index) => {
      const video = index === 50 ? 49 : index
      return {
        playlistItemId: index === 100 ? null : 'entry-' + index,
        playlistPosition: index === 99 ? null : index + 1,
        videoId: index === 100 || index === 101 ? null : String(video).padStart(11, '0'),
        title: index === 99 || index === 101 ? null : 'Video ' + video,
      }
    })
    const { client, urls } = createPagedClient(
      expected.map((row, index) => ({
        id: row.playlistItemId,
        snippet: {
          position: index === 99 ? null : index,
          title: row.title ?? undefined,
          resourceId: row.videoId === null ? {} : { videoId: row.videoId },
        },
      })),
    )
    const signal = new AbortController().signal
    /**
     * @param cursor - Public cursor from the previous page. Omit to start with the playlist URL.
     * @returns One page validated against the public playlist item schema after checking the playlist ID.
     * @throws If the request, fetch, output validation or playlist ID assertion fails.
     */
    const readPage = async (cursor?: string) => {
      const input =
        cursor === undefined
          ? { playlist: 'https://www.youtube.com/playlist?list=' + playlistId }
          : { cursor }
      const { request, cursorChannelId } = readSuccess(resolvePlaylistItemsPageRequest(input))
      expect(cursorChannelId).toBe(cursor === undefined ? undefined : channelId)
      const data = readSuccess(await fetchPlaylistItemsPage(request, client, 'oauth', signal))
      const page = listPlaylistItemsOutputSchema.parse(
        buildPlaylistItemsPage(data, request, channelId),
      )
      expect(page.playlistId).toBe(playlistId)
      return page
    }

    const cursor = await followPages(
      readPage,
      (page) => page.items,
      expected,
      legacyPlaylistItemsCursor,
    )
    expect(expectFailureResult(resolveMyPlaylistsPageRequest({ cursor }, channelId)).code).toBe(
      2008,
    )
    const otherChannelResult = await handleListPlaylistItems(
      { cursor },
      client,
      () =>
        Promise.resolve(
          success({
            channelId: 'other-channel',
            youtubeClient: client,
            confirmStillActive: () => Promise.resolve(success(undefined)),
          }),
        ),
      signal,
    )
    expect(expectFailureResult(otherChannelResult).code).toBe(2008)
    expectRequests(urls, 'playlistItems')
  })
})

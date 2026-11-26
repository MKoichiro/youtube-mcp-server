import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, describe, expect, it } from 'vitest'

import type { Result } from '#src/result/index'
import { listMyPlaylistsOutputSchema } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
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

/**
 * @param result - 成功するはずの取得条件または取得結果．
 * @returns 成功時のデータ．
 * @throws 失敗結果ならアサーションが失敗する．
 */
const readSuccess = <T>(result: Result<T>): T => {
  assert(result.ok, 'Expected the playlist operation to succeed')
  return result.data
}

/**
 * 実 SDK の HTTP 送信先だけを差し替え，同じページトークンには同じデータを返す．
 * @param items - 3 ページに分けて YouTube の応答として返す未変換の行．
 * @returns 認可済みクライアントと，通信ごとに URL を追記する配列．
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
 * 公開されたカーソルだけを次の入力にし，全件の照合後に 2 ページ目を再取得する．
 * @param readPage - カーソルを渡すと続きのページ，省略すると先頭ページを返す操作．
 * @param rows - Tool の公開ページから一覧の行を取り出す関数．
 * @param expected - 全ページの行を取得順に連結した期待値．
 * @returns 3 ページの照合と再取得が成功したとき，先頭ページが返したカーソル．
 */
const followPages = async <Page extends { nextCursor: string | null }, Row>(
  readPage: (cursor?: string) => Promise<Page>,
  rows: (page: Page) => Row[],
  expected: Row[],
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
  expect(await readPage(firstCursor)).toStrictEqual(second)
  return firstCursor
}

/**
 * 各ページに 1 HTTP 要求だけを送り，同じ取得条件で 2 ページ目を再取得したことを照合する．
 * @param urls - 実 SDK の送信先で記録したすべての要求 URL．
 * @param resource - この Tool が読み出す YouTube API のリソース名．
 * @returns 要求先と取得条件を照合し，値は返さない．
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
     * @param cursor - 前ページの公開カーソル．省略時は既定サイズで取得を開始する．
     * @returns 所有する再生リスト一覧の公開スキーマを通過した 1 ページ．
     */
    const readPage = async (cursor?: string) => {
      const input = cursor === undefined ? {} : { cursor }
      const request = readSuccess(resolveMyPlaylistsPageRequest(input, channelId))
      const data = readSuccess(await fetchMyPlaylistsPage(request, client, signal))
      return listMyPlaylistsOutputSchema.parse(buildMyPlaylistsPage(data, request, channelId))
    }

    const cursor = await followPages(readPage, (page) => page.playlists, expected)
    expect(expectFailureResult(resolvePlaylistItemsPageRequest({ cursor }, channelId)).code).toBe(
      2008,
    )
    expect(
      expectFailureResult(resolveMyPlaylistsPageRequest({ cursor }, 'other-channel')).code,
    ).toBe(2008)
    expectRequests(urls, 'playlists')
  })

  it(caseTitle(cases.playlistItems), async () => {
    const expected = Array.from({ length: 120 }, (_, index) => {
      const video = index === 50 ? 49 : index
      return {
        videoId: index === 100 || index === 101 ? null : String(video).padStart(11, '0'),
        title: index === 99 || index === 101 ? null : 'Video ' + video,
      }
    })
    const { client, urls } = createPagedClient(
      expected.map((row) => ({
        snippet: {
          title: row.title ?? undefined,
          resourceId: row.videoId === null ? {} : { videoId: row.videoId },
        },
      })),
    )
    const signal = new AbortController().signal
    /**
     * @param cursor - 前ページの公開カーソル．省略時はリストの URL を初回入力にする．
     * @returns 指定リストの ID を照合し，収録項目一覧の公開スキーマを通過した 1 ページ．
     */
    const readPage = async (cursor?: string) => {
      const input =
        cursor === undefined
          ? { playlist: 'https://www.youtube.com/playlist?list=' + playlistId }
          : { cursor }
      const request = readSuccess(resolvePlaylistItemsPageRequest(input, channelId))
      const data = readSuccess(await fetchPlaylistItemsPage(request, client, signal))
      const page = listPlaylistItemsOutputSchema.parse(
        buildPlaylistItemsPage(data, request, channelId),
      )
      expect(page.playlistId).toBe(playlistId)
      return page
    }

    const cursor = await followPages(readPage, (page) => page.items, expected)
    expect(expectFailureResult(resolveMyPlaylistsPageRequest({ cursor }, channelId)).code).toBe(
      2008,
    )
    expect(
      expectFailureResult(resolvePlaylistItemsPageRequest({ cursor }, 'other-channel')).code,
    ).toBe(2008)
    expectRequests(urls, 'playlistItems')
  })
})

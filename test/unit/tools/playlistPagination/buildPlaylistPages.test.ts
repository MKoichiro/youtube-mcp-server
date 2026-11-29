import { assert, describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import { listMyPlaylistsOutputSchema } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import { listPlaylistItemsOutputSchema } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import {
  buildMyPlaylistsPage,
  buildPlaylistItemsPage,
} from '#src/tools/playlistPagination/buildPlaylistPages'
import { decodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { buildPlaylistPagesSuite } from '#test/cases/unit/tools/playlistPagination/buildPlaylistPages'
import { YTF } from '#test/fixtures/youtube'

const cases = buildPlaylistPagesSuite.cases
const channelId = 'UC_test-12'
const playlistId = 'PL_items-34'
const previousToken = 'previous-page'
const nextToken = ' 次+/=\n'
const videoId = YTF.VIDEO_ID.DEFAULT

const playlists = [
  { playlistId: 'PL_z', title: 'Last', itemCount: 0 },
  { playlistId: null, title: '途中', itemCount: null },
  { playlistId: 'PL_a', title: null, itemCount: 3 },
  { playlistId: 'PL_z', title: 'Last', itemCount: 0 },
]
const items = [
  { videoId, title: '動画' },
  { videoId: null, title: '補足' },
  { videoId: 'abcdefghijk', title: null },
  { videoId: null, title: null },
  { videoId, title: '動画' },
]

describe('buildMyPlaylistsPage', () => {
  it.each(
    caseRows(cases.playlists, {
      continued: { rows: playlists, nextPageToken: nextToken, pageSize: 10 },
      emptyContinued: { rows: [], nextPageToken: nextToken, pageSize: 1 },
      fullFinal: { rows: playlists, nextPageToken: null, pageSize: playlists.length },
      emptyFinal: { rows: [], nextPageToken: null, pageSize: 50 },
    }),
  )('$name', ({ data: { rows, nextPageToken, pageSize } }) => {
    const page = buildMyPlaylistsPage(
      { playlists: structuredClone(rows), nextPageToken },
      { pageSize, pageToken: previousToken },
      channelId,
    )

    expect(listMyPlaylistsOutputSchema.safeParse(page).success).toBe(true)
    expect(page.playlists).toStrictEqual(rows)
    if (nextPageToken === null) {
      expect(page.nextCursor).toBeNull()
    } else {
      assert(page.nextCursor !== null)
      expect(decodePlaylistCursor(page.nextCursor)).toStrictEqual({
        version: 1,
        tool: 'list-my-playlists',
        channelId,
        pageSize,
        pageToken: nextPageToken,
      })
    }
  })
})

describe('buildPlaylistItemsPage', () => {
  it.each(
    caseRows(cases.items, {
      continued: { rows: items, nextPageToken: nextToken, pageSize: 8, channelId },
      emptyContinued: { rows: [], nextPageToken: nextToken, pageSize: 50, channelId },
      fullFinal: { rows: items, nextPageToken: null, pageSize: items.length, channelId },
      emptyFinal: { rows: [], nextPageToken: null, pageSize: 1, channelId },
      apiKeyContinued: { rows: items, nextPageToken: nextToken, pageSize: 8, channelId: null },
      apiKeyFinal: { rows: items, nextPageToken: null, pageSize: items.length, channelId: null },
    }),
  )('$name', ({ data: { rows, nextPageToken, pageSize, channelId: pageChannelId } }) => {
    const page = buildPlaylistItemsPage(
      { items: structuredClone(rows), nextPageToken },
      { playlistId, pageSize, pageToken: previousToken },
      pageChannelId,
    )

    expect(listPlaylistItemsOutputSchema.safeParse(page).success).toBe(true)
    expect(page.playlistId).toBe(playlistId)
    expect(page.items).toStrictEqual(rows)
    if (nextPageToken === null) {
      expect(page.nextCursor).toBeNull()
    } else {
      assert(page.nextCursor !== null)
      expect(decodePlaylistCursor(page.nextCursor)).toStrictEqual({
        version: 1,
        tool: 'list-playlist-items',
        channelId: pageChannelId,
        playlistId,
        pageSize,
        pageToken: nextPageToken,
      })
    }
  })
})

describe('playlist cursor validation during page construction', () => {
  it.each(
    caseRows(cases.invalidCursor, {
      channel: { activeChannelId: 'UC invalid', pageSize: 3, nextPageToken: nextToken },
      size: { activeChannelId: channelId, pageSize: 0, nextPageToken: nextToken },
      token: { activeChannelId: channelId, pageSize: 3, nextPageToken: '' },
    }),
  )('$name', ({ data: { activeChannelId, pageSize, nextPageToken } }) => {
    expect(() =>
      buildMyPlaylistsPage({ playlists: [], nextPageToken }, { pageSize }, activeChannelId),
    ).toThrow(ZodError)
    expect(() =>
      buildPlaylistItemsPage(
        { items: [], nextPageToken },
        { playlistId, pageSize },
        activeChannelId,
      ),
    ).toThrow(ZodError)
  })

  it(caseTitle(cases.invalidPlaylist), () => {
    expect(() =>
      buildPlaylistItemsPage(
        { items: [], nextPageToken: nextToken },
        { playlistId: 'PL/invalid', pageSize: 3 },
        channelId,
      ),
    ).toThrow(ZodError)
  })
})

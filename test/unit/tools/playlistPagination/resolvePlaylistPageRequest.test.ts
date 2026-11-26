import { describe, expect, it } from 'vitest'

import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import {
  resolveMyPlaylistsPageRequest,
  resolvePlaylistItemsPageRequest,
} from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { caseRows } from '#test/cases/helpers'
import { resolvePlaylistPageRequestSuite } from '#test/cases/unit/tools/playlistPagination/resolvePlaylistPageRequest'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = resolvePlaylistPageRequestSuite.cases
const channelId = 'UC123'
const playlistId = 'PL_a-b'
const pageToken = ' +/次=\n'
const page = { pageSize: 7, pageToken }
const playlistsCursor = encodePlaylistCursor({
  version: 1,
  tool: 'list-my-playlists',
  channelId,
  ...page,
})
const itemsCursor = encodePlaylistCursor({
  version: 1,
  tool: 'list-playlist-items',
  channelId,
  playlistId,
  ...page,
})

describe('resolveMyPlaylistsPageRequest', () => {
  it.each(
    caseRows(cases.firstPlaylists, {
      defaultSize: { input: {}, size: 50 },
      minimum: { input: { pageSize: 1 }, size: 1 },
      maximum: { input: { pageSize: 50 }, size: 50 },
    }),
  )('$name', ({ data }) => {
    expect(resolveMyPlaylistsPageRequest(data.input, channelId)).toStrictEqual({
      ok: true,
      data: { pageSize: data.size },
    })
  })
})

describe('resolvePlaylistItemsPageRequest', () => {
  it.each(
    caseRows(cases.firstItems, {
      direct: { input: { playlist: playlistId }, size: 50 },
      url: {
        input: { playlist: 'https://www.youtube.com/playlist?list=PL%5Fa-b&si=share', pageSize: 3 },
        size: 3,
      },
    }),
  )('$name', ({ data }) => {
    expect(resolvePlaylistItemsPageRequest(data.input, channelId)).toStrictEqual({
      ok: true,
      data: { playlistId, pageSize: data.size },
    })
  })

  it.each(
    caseRows(cases.invalidPlaylist, {
      empty: '',
      unsupported: 'https://example.com/playlist?list=PL123',
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(
      resolvePlaylistItemsPageRequest({ playlist: data }, channelId),
    )
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST')
    expect(error.code).toBe(2007)
  })
})

describe('playlist page continuation', () => {
  it.each(
    caseRows(cases.continuation, {
      playlists: {
        resolve: resolveMyPlaylistsPageRequest,
        cursor: playlistsCursor,
        expected: page,
      },
      items: {
        resolve: resolvePlaylistItemsPageRequest,
        cursor: itemsCursor,
        expected: { ...page, playlistId },
      },
    }),
  )('$name', ({ data }) => {
    expect(data.resolve({ cursor: data.cursor }, channelId)).toStrictEqual({
      ok: true,
      data: data.expected,
    })
  })

  it.each(
    caseRows(cases.invalidCursor, {
      empty: '',
      malformed: 'not-a-valid-cursor',
    }),
  )('$name', ({ data }) => {
    for (const resolve of [resolveMyPlaylistsPageRequest, resolvePlaylistItemsPageRequest]) {
      const error = expectFailureResult(resolve({ cursor: data }, channelId))
      expect(error.name).toBe('INPUT_INVALID_PLAYLIST_CURSOR')
      expect(error.code).toBe(2008)
    }
  })

  it.each(
    caseRows(cases.mismatch, {
      itemsToPlaylists: {
        resolve: resolveMyPlaylistsPageRequest,
        cursor: itemsCursor,
        activeChannel: channelId,
      },
      playlistsToItems: {
        resolve: resolvePlaylistItemsPageRequest,
        cursor: playlistsCursor,
        activeChannel: channelId,
      },
      playlistsChannel: {
        resolve: resolveMyPlaylistsPageRequest,
        cursor: playlistsCursor,
        activeChannel: 'uc123',
      },
      itemsChannel: {
        resolve: resolvePlaylistItemsPageRequest,
        cursor: itemsCursor,
        activeChannel: 'uc123',
      },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(data.resolve({ cursor: data.cursor }, data.activeChannel))
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST_CURSOR')
    expect(error.code).toBe(2008)
  })
})

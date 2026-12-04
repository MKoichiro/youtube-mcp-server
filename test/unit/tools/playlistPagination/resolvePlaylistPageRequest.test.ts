import { describe, expect, it } from 'vitest'

import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import {
  resolveChannelPlaylistsContinuation,
  resolveMyLikedVideosPageRequest,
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
const likedVideosCursor = encodePlaylistCursor({
  version: 1,
  tool: 'list-my-liked-videos',
  channelId,
  playlistId: 'LL123',
  ...page,
})

const targetChannelId = 'UC' + 'a'.repeat(22)
const channelPlaylistsPayload = {
  version: 1,
  tool: 'list-channel-playlists',
  channelId: null,
  targetChannelId,
  ...page,
} as const
const channelPlaylistsCursor = encodePlaylistCursor(channelPlaylistsPayload)

const apiKeyItemsCursor = encodePlaylistCursor({
  version: 1,
  tool: 'list-playlist-items',
  channelId: null,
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

describe('resolveMyLikedVideosPageRequest', () => {
  it.each(
    caseRows(cases.firstLikedVideos, {
      defaultSize: { input: {}, size: 50 },
      minimum: { input: { pageSize: 1 }, size: 1 },
      maximum: { input: { pageSize: 50 }, size: 50 },
    }),
  )('$name', ({ data }) => {
    expect(resolveMyLikedVideosPageRequest(data.input, channelId)).toStrictEqual({
      ok: true,
      data: { request: { pageSize: data.size } },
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
    expect(resolvePlaylistItemsPageRequest(data.input)).toStrictEqual({
      ok: true,
      data: { request: { playlistId, pageSize: data.size } },
    })
  })

  it.each(
    caseRows(cases.invalidPlaylist, {
      empty: '',
      unsupported: 'https://example.com/playlist?list=PL123',
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(resolvePlaylistItemsPageRequest({ playlist: data }))
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST')
    expect(error.code).toBe(2007)
  })
})

describe('resolveChannelPlaylistsContinuation', () => {
  it.each(caseRows(cases.channelPlaylistsContinuation, { minimum: 1, maximum: 50 }))(
    '$name',
    ({ data: pageSize }) => {
      const cursor = encodePlaylistCursor({ ...channelPlaylistsPayload, pageSize })
      expect(resolveChannelPlaylistsContinuation(cursor)).toStrictEqual({
        ok: true,
        data: { channelId: targetChannelId, pageSize, pageToken },
      })
    },
  )
})

describe('playlist page continuation', () => {
  it.each(
    caseRows(cases.continuation, {
      playlists: {
        resolve: () => resolveMyPlaylistsPageRequest({ cursor: playlistsCursor }, channelId),
        expected: page,
      },
      likedVideos: {
        resolve: () => resolveMyLikedVideosPageRequest({ cursor: likedVideosCursor }, channelId),
        expected: { request: page, cursorPlaylistId: 'LL123' },
      },
      items: {
        resolve: () => resolvePlaylistItemsPageRequest({ cursor: itemsCursor }),
        expected: { request: { ...page, playlistId }, cursorChannelId: channelId },
      },
      apiKeyItems: {
        resolve: () => resolvePlaylistItemsPageRequest({ cursor: apiKeyItemsCursor }),
        expected: { request: { ...page, playlistId }, cursorChannelId: null },
      },
    }),
  )('$name', ({ data }) => {
    expect(data.resolve()).toStrictEqual({
      ok: true,
      data: data.expected,
    })
  })

  it.each(
    caseRows(cases.invalidCursor, {
      empty: '',
      malformed: 'not-a-valid-cursor',
      missingTargetChannel: Buffer.from(
        JSON.stringify({ version: 1, tool: 'list-channel-playlists', channelId: null, ...page }),
      ).toString('base64url'),
      nullLikedChannel: Buffer.from(
        JSON.stringify({
          version: 1,
          channelId: null,
          ...page,
          tool: 'list-my-liked-videos',
          playlistId: 'LL123',
        }),
      ).toString('base64url'),
      missingLikedPlaylist: Buffer.from(
        JSON.stringify({ version: 1, channelId, ...page, tool: 'list-my-liked-videos' }),
      ).toString('base64url'),
      missingChannel: Buffer.from(
        JSON.stringify({ version: 1, ...page, tool: 'list-playlist-items', playlistId }),
      ).toString('base64url'),
    }),
  )('$name', ({ data }) => {
    for (const result of [
      resolveChannelPlaylistsContinuation(data),
      resolveMyPlaylistsPageRequest({ cursor: data }, channelId),
      resolvePlaylistItemsPageRequest({ cursor: data }),
      resolveMyLikedVideosPageRequest({ cursor: data }, channelId),
    ]) {
      const error = expectFailureResult(result)
      expect(error.name).toBe('INPUT_INVALID_PLAYLIST_CURSOR')
      expect(error.code).toBe(2008)
    }
  })

  it.each(
    caseRows(cases.mismatch, {
      itemsToPlaylists: () => resolveMyPlaylistsPageRequest({ cursor: itemsCursor }, channelId),
      playlistsToItems: () => resolvePlaylistItemsPageRequest({ cursor: playlistsCursor }),
      likedToPlaylists: () =>
        resolveMyPlaylistsPageRequest({ cursor: likedVideosCursor }, channelId),
      likedToItems: () => resolvePlaylistItemsPageRequest({ cursor: likedVideosCursor }),
      playlistsToLiked: () =>
        resolveMyLikedVideosPageRequest({ cursor: playlistsCursor }, channelId),
      itemsToLiked: () => resolveMyLikedVideosPageRequest({ cursor: itemsCursor }, channelId),
      apiKeyItemsToLiked: () =>
        resolveMyLikedVideosPageRequest({ cursor: apiKeyItemsCursor }, channelId),
      playlistsToChannelPlaylists: () => resolveChannelPlaylistsContinuation(playlistsCursor),
      likedToChannelPlaylists: () => resolveChannelPlaylistsContinuation(likedVideosCursor),
      itemsToChannelPlaylists: () => resolveChannelPlaylistsContinuation(itemsCursor),
      apiKeyItemsToChannelPlaylists: () => resolveChannelPlaylistsContinuation(apiKeyItemsCursor),
      channelPlaylistsToPlaylists: () =>
        resolveMyPlaylistsPageRequest({ cursor: channelPlaylistsCursor }, targetChannelId),
      channelPlaylistsToItems: () =>
        resolvePlaylistItemsPageRequest({ cursor: channelPlaylistsCursor }),
      channelPlaylistsToLiked: () =>
        resolveMyLikedVideosPageRequest({ cursor: channelPlaylistsCursor }, targetChannelId),
      likedChannel: () => resolveMyLikedVideosPageRequest({ cursor: likedVideosCursor }, 'uc123'),
      playlistsChannel: () => resolveMyPlaylistsPageRequest({ cursor: playlistsCursor }, 'uc123'),
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(data())
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST_CURSOR')
    expect(error.code).toBe(2008)
  })
})

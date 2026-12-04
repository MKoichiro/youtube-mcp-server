import { describe, expect, it } from 'vitest'

import {
  createChannelPlaylistsListParams,
  createMyPlaylistsListParams,
  createPlaylistItemsListParams,
} from '#src/youtubeDataApi/playlists/createPlaylistListParams'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createPlaylistListParamsSuite } from '#test/cases/unit/youtubeDataApi/playlists/createPlaylistListParams'

const cases = createPlaylistListParamsSuite.cases
const pageSizes = { minimum: 1, middle: 3, maximum: 50 }
const pageToken = ' +/次=\n'
const channelId = 'UC' + 'a'.repeat(22)
const playlistId = 'PL_a-b'

const myPlaylistsParams = {
  mine: true,
  part: ['snippet', 'contentDetails'],
  fields: 'nextPageToken,items(id,snippet/title,contentDetails/itemCount)',
}
const channelPlaylistsParams = {
  channelId,
  part: ['snippet', 'status', 'contentDetails'],
  fields: 'nextPageToken,items(id,snippet/title,status/privacyStatus,contentDetails/itemCount)',
}
const playlistItemsParams = {
  playlistId,
  part: ['snippet'],
  fields: 'nextPageToken,items(id,snippet(position,title,resourceId/videoId))',
}

describe('createMyPlaylistsListParams', () => {
  it.each(caseRows(cases.firstPlaylists, pageSizes))('$name', ({ data: size }) => {
    expect(createMyPlaylistsListParams(size)).toStrictEqual({
      ...myPlaylistsParams,
      maxResults: size,
    })
  })

  it.each(caseRows(cases.nextPlaylists, pageSizes))('$name', ({ data: size }) => {
    expect(createMyPlaylistsListParams(size, pageToken)).toStrictEqual({
      ...myPlaylistsParams,
      maxResults: size,
      pageToken,
    })
  })
})

describe('createChannelPlaylistsListParams', () => {
  it(caseTitle(cases.firstChannelPlaylists), () => {
    expect(createChannelPlaylistsListParams(channelId, 1)).toStrictEqual({
      ...channelPlaylistsParams,
      maxResults: 1,
    })
  })

  it(caseTitle(cases.nextChannelPlaylists), () => {
    expect(createChannelPlaylistsListParams(channelId, 50, pageToken)).toStrictEqual({
      ...channelPlaylistsParams,
      maxResults: 50,
      pageToken,
    })
  })
})

describe('createPlaylistItemsListParams', () => {
  it.each(caseRows(cases.firstItems, pageSizes))('$name', ({ data: size }) => {
    expect(createPlaylistItemsListParams(playlistId, size)).toStrictEqual({
      ...playlistItemsParams,
      maxResults: size,
    })
  })

  it.each(caseRows(cases.nextItems, pageSizes))('$name', ({ data: size }) => {
    expect(createPlaylistItemsListParams(playlistId, size, pageToken)).toStrictEqual({
      ...playlistItemsParams,
      maxResults: size,
      pageToken,
    })
  })
})

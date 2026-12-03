import { describe, expect, it } from 'vitest'

import {
  createMyPlaylistsListParams,
  createPlaylistItemsListParams,
} from '#src/youtubeDataApi/playlists/createPlaylistListParams'
import { caseRows } from '#test/cases/helpers'
import { createPlaylistListParamsSuite } from '#test/cases/unit/youtubeDataApi/playlists/createPlaylistListParams'

const cases = createPlaylistListParamsSuite.cases
const pageSizes = { minimum: 1, middle: 3, maximum: 50 }
const pageToken = ' +/次=\n'
const playlistId = 'PL_a-b'

const myPlaylistsParams = {
  mine: true,
  part: ['snippet', 'contentDetails'],
  fields: 'nextPageToken,items(id,snippet/title,contentDetails/itemCount)',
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

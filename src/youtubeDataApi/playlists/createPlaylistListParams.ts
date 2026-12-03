import type { youtube_v3 } from '@googleapis/youtube'

/**
 * Builds SDK arguments for one page of playlists owned by the active channel.
 *
 * @param pageSize - Maximum number of playlists, from 1 to 50.
 * @param pageToken - Token from the previous page. Omit for the first page.
 * @returns playlists.list arguments requesting each playlist's ID, title, item count, and the next
 * page token.
 */
export const createMyPlaylistsListParams = (
  pageSize: number,
  pageToken?: string,
): youtube_v3.Params$Resource$Playlists$List => ({
  mine: true,
  part: ['snippet', 'contentDetails'],
  fields: 'nextPageToken,items(id,snippet/title,contentDetails/itemCount)',
  maxResults: pageSize,
  ...(pageToken === undefined ? {} : { pageToken }),
})

/**
 * Builds SDK arguments for one page of playlist items.
 *
 * @param playlistId - Normalized playlist ID shared by all pages.
 * @param pageSize - Maximum number of items, from 1 to 50.
 * @param pageToken - Token from the previous page. Omit for the first page.
 * @returns playlistItems.list arguments requesting each item's ID, zero-based position, video ID,
 * and title, plus the next page token.
 */
export const createPlaylistItemsListParams = (
  playlistId: string,
  pageSize: number,
  pageToken?: string,
): youtube_v3.Params$Resource$Playlistitems$List => ({
  playlistId,
  part: ['snippet'],
  fields: 'nextPageToken,items(id,snippet(position,title,resourceId/videoId))',
  maxResults: pageSize,
  ...(pageToken === undefined ? {} : { pageToken }),
})

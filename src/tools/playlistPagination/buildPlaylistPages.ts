import type { ListMyPlaylistsPage } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import type { ListPlaylistItemsPage } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import type {
  PlaylistItemsPageRequest,
  PlaylistPageRequest,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import type {
  MyPlaylistsApiPage,
  PlaylistItemsApiPage,
} from '#src/youtubeDataApi/playlists/parsePlaylistResponses'

import { encodePlaylistCursor } from './playlistCursorCodec.ts'
import type { PlaylistItemsPage } from './playlistItemsPageSchema.ts'

/**
 * Builds the public page of playlists owned by the active channel.
 *
 * @param page - Playlists and next page token parsed from playlists.list.
 * @param request - Original page settings carried into the next cursor.
 * @param activeChannelId - Channel authorized to retrieve this page.
 * @returns Playlists in API order with a cursor, or a null cursor on the final page.
 * @throws A ZodError if the next cursor's fields fail validation.
 */
export const buildMyPlaylistsPage = (
  page: MyPlaylistsApiPage,
  request: PlaylistPageRequest,
  activeChannelId: string,
): ListMyPlaylistsPage => ({
  playlists: page.playlists,
  nextCursor:
    page.nextPageToken === null
      ? null
      : encodePlaylistCursor({
          version: 1,
          tool: 'list-my-playlists',
          channelId: activeChannelId,
          pageSize: request.pageSize,
          pageToken: page.nextPageToken,
        }),
})

/** The tool that read the items and the channel identity to carry into its next cursor. */
type PlaylistItemsCursorIdentity =
  | { readonly tool: 'list-playlist-items'; readonly channelId: string | null }
  | { readonly tool: 'list-my-liked-videos'; readonly channelId: string }

/**
 * Encodes the next cursor for a playlist items page or a Liked videos page.
 *
 * @param nextPageToken - Token returned by YouTube, or null on the last page.
 * @param request - Playlist ID and page settings used to retrieve this page.
 * @param identity - Tool name and channel ID for the cursor, including null for API key access.
 * @returns A cursor for the next page, or null on the final page.
 * @throws A ZodError if the next cursor's fields fail validation.
 */
const buildItemsNextCursor = (
  nextPageToken: string | null,
  request: PlaylistItemsPageRequest,
  identity: PlaylistItemsCursorIdentity,
): string | null =>
  nextPageToken === null
    ? null
    : encodePlaylistCursor({
        version: 1,
        ...identity,
        playlistId: request.playlistId,
        pageSize: request.pageSize,
        pageToken: nextPageToken,
      })

/**
 * Builds the public page of items from one playlist.
 *
 * @param page - Ordered items and next page token parsed from playlistItems.list.
 * @param request - Normalized playlist ID and page settings for this request.
 * @param channelId - Channel ID for an OAuth request, or null if this page was retrieved with an API key.
 * @returns The playlist ID, ordered entries with their IDs and positions, and the next cursor
 * (null on the final page).
 * @throws A ZodError if the next cursor's fields fail validation.
 */
export const buildPlaylistItemsPage = (
  page: PlaylistItemsApiPage,
  request: PlaylistItemsPageRequest,
  channelId: string | null,
): ListPlaylistItemsPage => ({
  playlistId: request.playlistId,
  items: page.items,
  nextCursor: buildItemsNextCursor(page.nextPageToken, request, {
    tool: 'list-playlist-items',
    channelId,
  }),
})

/**
 * Builds the public page of Liked videos for the selected channel.
 *
 * @param page - Ordered items and next page token parsed from playlistItems.list.
 * @param request - Verified Liked videos playlist ID and page settings used for this request.
 * @param channelId - ID of the OAuth channel used to retrieve the items.
 * @returns The Liked videos playlist ID, ordered video IDs and titles, and the next cursor
 * (null on the final page).
 * @throws A ZodError if the next cursor's fields fail validation.
 */
export const buildMyLikedVideosPage = (
  page: PlaylistItemsApiPage,
  request: PlaylistItemsPageRequest,
  channelId: string,
): PlaylistItemsPage => ({
  playlistId: request.playlistId,
  items: page.items.map(({ videoId, title }) => ({ videoId, title })),
  nextCursor: buildItemsNextCursor(page.nextPageToken, request, {
    tool: 'list-my-liked-videos',
    channelId,
  }),
})

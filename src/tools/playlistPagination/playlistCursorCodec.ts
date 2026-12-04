import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

import { playlistPaginationInputFields } from './inputFields.ts'

const commonFields = {
  version: z.literal(1),
  channelId: z.string().regex(/^\S+$/u),
  pageSize: playlistPaginationInputFields.pageSize.unwrap(),
  pageToken: z.string().min(1),
}

// cspell:ignore CAMQAA
/**
 * Validates the fields for a playlist tool's next page. Both item listings require a playlist ID.
 * OAuth cursors carry the selected channel ID. API-key cursors use null for channelId.
 * A public channel listing carries the resolved channel ID in targetChannelId.
 *
 * @example
 * ```json
 * { "version": 1, "channelId": "UC123", "pageSize": 3, "pageToken": "CAMQAA", "tool": "list-my-playlists" }
 * ```
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "channelId": null,
 *   "pageSize": 3,
 *   "pageToken": "CAMQAA",
 *   "tool": "list-playlist-items",
 *   "playlistId": "PL123"
 * }
 * ```
 *
 * @example
 * Continue listing the selected channel's Liked videos.
 * ```json
 * {
 *   "version": 1,
 *   "channelId": "UC123",
 *   "pageSize": 3,
 *   "pageToken": "CAMQAA",
 *   "tool": "list-my-liked-videos",
 *   "playlistId": "LL123"
 * }
 * ```
 *
 * @example
 * Continue listing a specified channel's public playlists.
 * ```json
 * {
 *   "version": 1,
 *   "channelId": null,
 *   "pageSize": 20,
 *   "pageToken": "from-youtube",
 *   "tool": "list-channel-playlists",
 *   "targetChannelId": "UCabcdefghijklmnopqrstuv"
 * }
 * ```
 */
export const playlistCursorSchema = z.discriminatedUnion('tool', [
  z.strictObject({ ...commonFields, tool: z.literal('list-my-playlists') }),
  z.strictObject({
    ...commonFields,
    channelId: commonFields.channelId.nullable(),
    tool: z.literal('list-playlist-items'),
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
  }),
  z.strictObject({
    ...commonFields,
    tool: z.literal('list-my-liked-videos'),
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
  }),
  z.strictObject({
    ...commonFields,
    channelId: z.null(),
    tool: z.literal('list-channel-playlists'),
    targetChannelId: z.string().regex(CHANNEL_ID_REGEX),
  }),
])

/**
 * Playlist cursor contents before encoding or after successful decoding.
 *
 * @useDeclaredType
 */
export type PlaylistCursorPayload = z.output<typeof playlistCursorSchema>

/**
 * Serializes validated pagination fields in schema order.
 *
 * @param payload - Fields validated and ordered by the cursor schema.
 * @returns The base64url encoding of the UTF-8 JSON without padding.
 */
const serializeCursor = (payload: PlaylistCursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

/**
 * Validates and encodes the conditions for the next page.
 *
 * @param payload - Tool name, channel ID (null for API key access), page size, and next page token,
 * plus the playlist ID for an item listing or the target channel ID for a public channel listing.
 * @returns The cursor to publish as nextCursor.
 * @throws A ZodError if the fields fail validation.
 */
export const encodePlaylistCursor = (payload: PlaylistCursorPayload): string =>
  serializeCursor(playlistCursorSchema.parse(payload))

/**
 * Decodes the previous page's cursor and validates its canonical encoding.
 *
 * @remarks
 * The tool using the cursor must match the tool name and, for OAuth, the selected channel.
 * For list-my-liked-videos, it must also compare the playlist ID with the current channel's
 * Liked videos playlist ID before retrieving the next page.
 *
 * @param cursor - Cursor copied from nextCursor in the previous response.
 * @returns The validated fields, or null for an invalid cursor or a different encoding of the same fields.
 */
export const decodePlaylistCursor = (cursor: string): PlaylistCursorPayload | null => {
  if (cursor.length === 0 || /[^A-Za-z0-9_-]/.test(cursor)) {
    return null
  }

  let value: unknown
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  const result = playlistCursorSchema.safeParse(value)
  if (!result.success || serializeCursor(result.data) !== cursor) {
    return null
  }
  return result.data
}

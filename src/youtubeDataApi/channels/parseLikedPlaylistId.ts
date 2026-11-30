import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'

import { parseSingleChannel } from './parseSingleChannel.ts'

/**
 * Reads the Liked videos playlist ID from a channel's related playlists.
 *
 * @example
 * ```json
 * { "contentDetails": { "relatedPlaylists": { "likes": "LL123" } } }
 * ```
 */
const likedPlaylistChannelSchema = z.object({
  contentDetails: z
    .object({
      relatedPlaylists: z
        .object({ likes: z.string().regex(PLAYLIST_ID_REGEX).nullish() })
        .nullish(),
    })
    .nullish(),
})

/**
 * Identifies the Liked videos playlist for the selected channel.
 *
 * @param value - First `channels.list` response for `mine: true` with the contentDetails part.
 * @param expectedChannelId - ID of the channel selected for this read.
 * @returns The playlist ID, or a failure for a malformed response (3006), an unconfirmed channel
 * (3205), a different channel (3211), or an unavailable playlist ID (3234).
 */
export const parseLikedPlaylistId = (value: unknown, expectedChannelId: string): Result<string> => {
  const channel = parseSingleChannel(value)
  if (!channel.ok) {
    return channel
  }
  if (channel.data.id !== expectedChannelId) {
    return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
  }

  const parsed = likedPlaylistChannelSchema.safeParse(channel.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error, ['items', 0]) },
    })
  }

  const playlistId = parsed.data.contentDetails?.relatedPlaylists?.likes
  if (playlistId == null) {
    return failure(EN.LIKED_PLAYLIST_ID_UNAVAILABLE)
  }
  return success(playlistId)
}

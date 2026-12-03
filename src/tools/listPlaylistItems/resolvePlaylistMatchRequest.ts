import type { AppError } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { type Result, success } from '#src/result/index'
import { normalizeVideoId } from '#src/videoId'

/** An original match input and the public fields of its video normalization error. */
export interface PlaylistMatchInputError {
  readonly input: string
  readonly error: Pick<AppError, 'code' | 'message'>
}

/** Local search parameters and per-input errors for a filtered playlist listing. */
export interface ResolvedPlaylistMatchRequest {
  readonly playlistId: string
  readonly videoIds: readonly string[]
  readonly inputErrors: readonly PlaylistMatchInputError[]
}

/**
 * Resolves the playlist and collects each valid video ID once, in first-seen order.
 *
 * @param playlist - Playlist ID or playlist page URL supplied to the tool.
 * @param match - Original video references from the validated match array.
 * @returns Error 2007 for an invalid playlist, or the normalized playlist ID, unique video IDs,
 * and one error for each invalid reference in input order. If all video references are invalid,
 * the result succeeds with an empty videoIds array.
 */
export const resolvePlaylistMatchRequest = (
  playlist: string,
  match: readonly string[],
): Result<ResolvedPlaylistMatchRequest> => {
  const playlistId = normalizePlaylistId(playlist)
  if (!playlistId.ok) {
    return playlistId
  }

  const videoIds = new Set<string>()
  const inputErrors: PlaylistMatchInputError[] = []
  for (const input of match) {
    const videoId = normalizeVideoId(input)
    if (videoId.ok) {
      videoIds.add(videoId.data)
    } else {
      const { code, message } = videoId.error
      inputErrors.push({ input, error: { code, message } })
    }
  }
  return success({ playlistId: playlistId.data, videoIds: [...videoIds], inputErrors })
}

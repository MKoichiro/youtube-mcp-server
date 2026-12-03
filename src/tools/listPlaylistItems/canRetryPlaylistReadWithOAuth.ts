import { type AppError, ERROR_NAMES as EN } from '#src/errors/index'

/**
 * Checks whether a failed first-page API-key read can be retried with the selected channel.
 *
 * @param error - Error returned by the first playlistItems.list request.
 * @returns True for a playlist access denial or a missing playlist.
 */
export const canRetryPlaylistReadWithOAuth = (error: AppError): boolean =>
  error.name === EN.PLAYLIST_UNAVAILABLE &&
  (error.params.reason === 'access-denied' || error.params.reason === 'not-found')

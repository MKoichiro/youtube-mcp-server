import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** Google OAuth scope for reading YouTube data. */
export const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'

/** Google OAuth scope used to read YouTube data and write playlists. */
export const YOUTUBE_FORCE_SSL_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl'

/** Operations the server can perform with a verified YouTube access token. */
export type YoutubeAccess = 'readOnly' | 'readWrite'

/** Operation requested for the selected YouTube channel. */
export type ActiveChannelOperation = 'read' | 'readComments' | 'write'

/**
 * Resolves YouTube access from the scopes granted to an access token.
 *
 * @param grantedScopes - Full scope URIs confirmed for this access token.
 * @returns `readWrite` if `youtube.force-ssl` is present, `readOnly` if only the read scope
 * matches, or error 3227 if neither scope is present.
 */
export const resolveYoutubeAccess = (grantedScopes: readonly string[]): Result<YoutubeAccess> => {
  if (grantedScopes.includes(YOUTUBE_FORCE_SSL_SCOPE)) {
    return success('readWrite')
  }
  if (grantedScopes.includes(YOUTUBE_READONLY_SCOPE)) {
    return success('readOnly')
  }
  return failure(EN.AUTH_SCOPE_NOT_GRANTED)
}

/**
 * Checks whether the token's verified grant permits the requested channel operation.
 *
 * @param operation - Operation requested for the selected channel.
 * @param access - Access level derived from the token's granted scopes.
 * @returns True if the grant permits the operation. Comment reads and writes require read-write access.
 */
export const hasYoutubeAccessForOperation = (
  operation: ActiveChannelOperation,
  access: YoutubeAccess,
): boolean => operation === 'read' || access === 'readWrite'

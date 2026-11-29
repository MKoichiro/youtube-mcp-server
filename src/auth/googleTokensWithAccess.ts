import type { YoutubeAccess } from './youtubeAccess.ts'

/** Google tokens and the verified YouTube access of the access token. */
export interface GoogleTokensWithAccess {
  readonly accessToken: string
  /** Refresh token issued in the same response, or `null` if none was issued. */
  readonly refreshToken: string | null
  /** YouTube operations allowed by the scopes confirmed for this access token. */
  readonly access: YoutubeAccess
}

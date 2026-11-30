import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'

/** Authentication method used by the client for a playlistItems.list request. */
export type PlaylistItemsAuthMethod = 'api-key' | 'oauth'

/**
 * Purpose of the request. Tool list requests record the API method, authentication, and token presence.
 */
export type YoutubeApiRequestContext =
  | 'api-key'
  | 'channel-login'
  | {
      readonly method: 'channels.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: false
    }
  | {
      readonly method: 'playlists.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: boolean
    }
  | {
      readonly method: 'playlistItems.list'
      readonly authMethod: PlaylistItemsAuthMethod
      readonly hasPageToken: boolean
    }

/**
 * Reads error arrays before validating their elements. Missing or malformed arrays default to empty.
 *
 * @example
 * ```ts
 * errorResponseSchema.parse({ error: {} }) // { error: { errors: [], details: [] } }
 * ```
 */
const errorResponseSchema = z.object({
  error: z.object({
    errors: z.array(z.unknown()).catch([]),
    details: z.array(z.unknown()).catch([]),
  }),
})

/**
 * Extracts the reason string from a YouTube error entry.
 *
 * @example
 * ```ts
 * reasonSchema.parse({ reason: 'quotaExceeded' })
 * ```
 */
const reasonSchema = z.object({ reason: z.string() })

/**
 * Accepts only Google's ErrorInfo type and domain before extracting its reason.
 *
 * @example
 * ```ts
 * errorInfoSchema.parse({
 *   '@type': 'type.googleapis.com/google.rpc.ErrorInfo', domain: 'googleapis.com', reason: 'API_KEY_INVALID',
 * })
 * ```
 */
const errorInfoSchema = reasonSchema.extend({
  '@type': z.literal('type.googleapis.com/google.rpc.ErrorInfo'),
  domain: z.literal('googleapis.com'),
})

const QUOTA_REASONS = ['quotaExceeded', 'dailyLimitExceeded', 'dailyLimitExceededUnreg']
const RATE_LIMIT_REASONS = ['rateLimitExceeded', 'userRateLimitExceeded', 'concurrentLimitExceeded']
const AUTH_REASONS = ['keyInvalid', 'keyExpired', 'API_KEY_INVALID']
const API_CONFIGURATION_REASONS = [
  'accessNotConfigured',
  'SERVICE_DISABLED',
  'API_KEY_SERVICE_BLOCKED',
  'API_KEY_HTTP_REFERRER_BLOCKED',
  'API_KEY_IP_ADDRESS_BLOCKED',
  'API_KEY_ANDROID_APP_BLOCKED',
  'API_KEY_IOS_APP_BLOCKED',
]
const PERMISSION_REASONS = [...API_CONFIGURATION_REASONS, 'insufficientPermissions', 'forbidden']

// Within one HTTP status, the first matching rule takes precedence.
const UNAVAILABLE_PLAYLIST_REASONS = [
  { httpStatus: 400, googleReason: 'playlistOperationUnsupported', reason: 'unsupported' },
  { httpStatus: 403, googleReason: 'watchHistoryNotAccessible', reason: 'unsupported' },
  { httpStatus: 403, googleReason: 'watchLaterNotAccessible', reason: 'unsupported' },
  { httpStatus: 403, googleReason: 'playlistItemsNotAccessible', reason: 'access-denied' },
  { httpStatus: 404, googleReason: 'playlistNotFound', reason: 'not-found' },
] as const

const LANGUAGE_REASONS = ['invalidLanguage', 'unsupportedLanguageCode']

/**
 * Collects distinct reasons from both error formats, ignoring malformed entries.
 *
 * @param body - Parsed error response, possibly absent or malformed.
 * @returns All recognized reason strings, or an empty set when none are available.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
const collectReasons = (body: unknown): Set<string> => {
  const reasons = new Set<string>()
  const response = errorResponseSchema.safeParse(body)
  if (!response.success) {
    return reasons
  }

  for (const item of response.data.error.errors) {
    const parsed = reasonSchema.safeParse(item)
    if (parsed.success) {
      reasons.add(parsed.data.reason)
    }
  }

  for (const item of response.data.error.details) {
    const parsed = errorInfoSchema.safeParse(item)
    if (parsed.success) {
      reasons.add(parsed.data.reason)
    }
  }

  return reasons
}

/**
 * Classifies a non-successful HTTP response by status, reason, and request context.
 *
 * @remarks
 * Server errors take precedence over quota, rate limits, and context-specific errors. Playlist
 * contexts also distinguish invalid continuation tokens and unavailable playlists.
 * For API-key and channel-login requests, check authentication and permissions before language
 * errors. The public error does not copy the upstream body or cause.
 *
 * @param httpStatus - Actual non-2xx status from the SDK response.
 * @param body - Parsed JSON error body, or undefined if reading or parsing failed.
 * @param context - Request purpose. Defaults to API-key access.
 * @returns The application error for this HTTP failure.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/errors}
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list#errors}
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/core_errors}
 * @see {@link https://github.com/googleapis/googleapis/blob/dff1cd0c7ff8c26ff4c9f7a87cbe175fb5124d4e/google/api/error_reason.proto}
 */
export const mapYoutubeApiError = (
  httpStatus: number,
  body: unknown,
  context: YoutubeApiRequestContext = 'api-key',
): AppError => {
  const options = { params: { httpStatus } }

  // Server failures take precedence over reasons in the response body.
  if (httpStatus >= 500 && httpStatus <= 599) {
    return new AppError(EN.YOUTUBE_API_ERROR, options)
  }

  const reasons = collectReasons(body)

  if (httpStatus === 403 && QUOTA_REASONS.some((reason) => reasons.has(reason))) {
    return new AppError(EN.YOUTUBE_QUOTA_EXCEEDED, options)
  }

  if (
    httpStatus === 429 ||
    (httpStatus === 403 && RATE_LIMIT_REASONS.some((reason) => reasons.has(reason)))
  ) {
    return new AppError(EN.YOUTUBE_RATE_LIMITED, options)
  }

  const isBadRequestOrForbidden = httpStatus === 400 || httpStatus === 403
  const hasAuthReason =
    isBadRequestOrForbidden && AUTH_REASONS.some((reason) => reasons.has(reason))

  if (typeof context === 'object') {
    if (context.authMethod === 'api-key') {
      if (httpStatus === 401 || hasAuthReason) {
        return new AppError(EN.YOUTUBE_AUTH_ERROR, options)
      }
      if (
        isBadRequestOrForbidden &&
        API_CONFIGURATION_REASONS.some((reason) => reasons.has(reason))
      ) {
        return new AppError(EN.YOUTUBE_PERMISSION_ERROR, options)
      }
    }

    if (context.hasPageToken && httpStatus === 400 && reasons.has('invalidPageToken')) {
      return new AppError(EN.INPUT_INVALID_PLAYLIST_CURSOR)
    }

    if (context.method === 'playlistItems.list') {
      const match = UNAVAILABLE_PLAYLIST_REASONS.find(
        (rule) => rule.httpStatus === httpStatus && reasons.has(rule.googleReason),
      )
      if (match) {
        return new AppError(EN.PLAYLIST_UNAVAILABLE, {
          params: { httpStatus, reason: match.reason },
        })
      }
    }

    if (
      httpStatus === 403 ||
      (httpStatus === 400 && PERMISSION_REASONS.some((reason) => reasons.has(reason)))
    ) {
      return new AppError(EN.YOUTUBE_PERMISSION_ERROR, options)
    }
    return new AppError(EN.YOUTUBE_HTTP_ERROR, options)
  }

  const authError =
    context === 'channel-login' ? EN.AUTH_CHANNEL_ACCESS_DENIED : EN.YOUTUBE_AUTH_ERROR
  const permissionError =
    context === 'channel-login' ? EN.AUTH_CHANNEL_ACCESS_DENIED : EN.YOUTUBE_PERMISSION_ERROR

  if (hasAuthReason) {
    return new AppError(authError, options)
  }
  if (isBadRequestOrForbidden && PERMISSION_REASONS.some((reason) => reasons.has(reason))) {
    return new AppError(permissionError, options)
  }

  // Changing language cannot resolve an authentication or permission failure.
  if (httpStatus === 400 && LANGUAGE_REASONS.some((reason) => reasons.has(reason))) {
    return new AppError(EN.YOUTUBE_LANGUAGE_REJECTED, options)
  }

  switch (httpStatus) {
    case 401:
      return new AppError(authError, options)
    case 403:
      return new AppError(permissionError, options)
    default:
      return new AppError(EN.YOUTUBE_HTTP_ERROR, options)
  }
}

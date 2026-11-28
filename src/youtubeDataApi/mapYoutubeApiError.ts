import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'

/**
 * Purpose of the request. Playlist method and token presence must match the actual SDK arguments.
 */
export type YoutubeApiRequestContext =
  | 'api-key'
  | 'channel-login'
  | {
      readonly method: 'playlists.list' | 'playlistItems.list'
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

// cspell:words Unreg
const QUOTA_REASONS = ['quotaExceeded', 'dailyLimitExceeded', 'dailyLimitExceededUnreg']
const RATE_LIMIT_REASONS = ['rateLimitExceeded', 'userRateLimitExceeded', 'concurrentLimitExceeded']
const AUTH_REASONS = ['keyInvalid', 'keyExpired', 'API_KEY_INVALID']
const PERMISSION_REASONS = [
  'accessNotConfigured',
  'insufficientPermissions',
  'forbidden',
  'SERVICE_DISABLED',
  'API_KEY_SERVICE_BLOCKED',
  'API_KEY_HTTP_REFERRER_BLOCKED',
  'API_KEY_IP_ADDRESS_BLOCKED',
  'API_KEY_ANDROID_APP_BLOCKED',
  'API_KEY_IOS_APP_BLOCKED',
]

const UNAVAILABLE_PLAYLIST_REASONS: ReadonlyMap<number, readonly string[]> = new Map([
  [400, ['playlistOperationUnsupported']],
  [403, ['playlistItemsNotAccessible', 'watchHistoryNotAccessible', 'watchLaterNotAccessible']],
  [404, ['playlistNotFound']],
])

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

  if (typeof context === 'object') {
    if (context.hasPageToken && httpStatus === 400 && reasons.has('invalidPageToken')) {
      return new AppError(EN.INPUT_INVALID_PLAYLIST_CURSOR)
    }

    if (
      context.method === 'playlistItems.list' &&
      UNAVAILABLE_PLAYLIST_REASONS.get(httpStatus)?.some((reason) => reasons.has(reason))
    ) {
      return new AppError(EN.PLAYLIST_UNAVAILABLE, options)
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

  if (httpStatus === 400 || httpStatus === 403) {
    if (AUTH_REASONS.some((reason) => reasons.has(reason))) {
      return new AppError(authError, options)
    }
    if (PERMISSION_REASONS.some((reason) => reasons.has(reason))) {
      return new AppError(permissionError, options)
    }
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

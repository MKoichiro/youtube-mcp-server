import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'

import type {
  PlaylistManagementOperation,
  PlaylistManagementOutcome,
} from './playlists/classifyPlaylistManagementResponse.ts'
import type {
  PlaylistInsertOutcome,
  PlaylistInsertRequest,
} from './playlists/sendPlaylistInsert.ts'

/** Authentication method used by the client for a playlistItems.list request. */
export type PlaylistItemsAuthMethod = 'api-key' | 'oauth'

/**
 * Purpose of the request. Comment lookups by ID also identify the target and never send a page token.
 */
export type YoutubeApiRequestContext =
  | 'api-key'
  | 'channel-login'
  | {
      readonly method: 'channels.list'
      readonly authMethod: 'api-key' | 'oauth'
      readonly hasPageToken: false
    }
  | {
      readonly method: 'search.list'
      readonly authMethod: 'api-key'
      readonly hasPageToken: boolean
    }
  | {
      readonly method: 'subscriptions.list'
      readonly authMethod: 'oauth'
      readonly purpose: 'list' | 'check'
      readonly hasPageToken: boolean
    }
  | {
      readonly method: 'playlists.list'
      readonly authMethod: 'api-key' | 'oauth'
      readonly hasPageToken: boolean
    }
  | {
      readonly method: 'playlistItems.list'
      readonly authMethod: PlaylistItemsAuthMethod
      readonly hasPageToken: boolean
    }
  | {
      readonly method: 'commentThreads.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: boolean
      readonly target: 'video' | 'channel'
    }
  | {
      readonly method: 'commentThreads.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: false
      readonly target: 'comment thread'
    }
  | {
      readonly method: 'comments.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: boolean
      readonly target?: 'parent comment'
    }
  | {
      readonly method: 'comments.list'
      readonly authMethod: 'oauth'
      readonly hasPageToken: false
      readonly target: 'reply'
    }

/** A dispatched comment write. Changes to existing comments retain the verified target type. */
export type CommentWriteContext = {
  readonly authMethod: 'oauth'
  readonly hasPageToken: false
} & (
  | { readonly method: 'commentThreads.insert' | 'comments.insert' }
  | {
      readonly method: 'comments.update' | 'comments.delete'
      readonly target: 'parent comment' | 'reply'
    }
)

/** OAuth insert context used when mapping a rejection received after dispatch. */
export type PlaylistInsertContext = {
  readonly method: PlaylistInsertRequest['method']
  readonly authMethod: 'oauth'
  readonly hasPageToken: false
}

/** OAuth update or delete context used to classify a rejection after dispatch. */
export type PlaylistManagementContext = {
  readonly method: PlaylistManagementOperation['method']
  readonly authMethod: 'oauth'
  readonly hasPageToken: false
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

const UNAVAILABLE_CHANNEL_REASONS = [
  {
    httpStatus: 404,
    googleReason: 'channelNotFound',
    reason: 'Channel not found. Check the channel ID, handle, or URL',
  },
  { httpStatus: 403, googleReason: 'channelClosed', reason: 'The requested channel is closed' },
  {
    httpStatus: 403,
    googleReason: 'channelSuspended',
    reason: 'The requested channel is suspended',
  },
] as const

const LANGUAGE_REASONS = ['invalidLanguage', 'unsupportedLanguageCode']
const SEARCH_CONDITION_REASONS = ['badRequest', 'invalidSearchFilter', 'invalidFilters']

const THREAD_NOT_FOUND_REASONS = {
  video: 'videoNotFound',
  channel: 'channelNotFound',
  'comment thread': 'commentThreadNotFound',
} as const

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

const COMMENT_INSERT_REJECTIONS = [
  'commentTextRequired',
  'commentTextTooLong',
  'processingFailure',
] as const

// Only match HTTP 400 reasons documented for the method that was sent.
const COMMENT_BAD_REQUESTS = {
  'commentThreads.insert': [...COMMENT_INSERT_REJECTIONS, 'channelOrVideoIdMissing'],
  'comments.insert': [...COMMENT_INSERT_REJECTIONS, 'parentIdMissing', 'operationNotSupported'],
  'comments.update': ['invalidCommentMetadata', 'operationNotSupported', 'processingFailure'],
  'comments.delete': ['processingFailure'],
} as const

/**
 * Match a confirmed rejection to the operation that was actually sent.
 *
 * @param context - Comment method and, for edits and deletions, the kind of comment.
 * @param status - HTTP status of the rejected request.
 * @param reasons - Reasons extracted from the response, without the upstream message.
 * @returns A comment error, or undefined to apply the common HTTP rules.
 */
const mapCommentWriteRejection = (
  context: CommentWriteContext,
  status: number,
  reasons: ReadonlySet<string>,
): AppError | undefined => {
  const { method } = context
  if (status === 403 && reasons.has('commentsDisabled')) {
    return new AppError(EN.YOUTUBE_COMMENTS_DISABLED)
  }
  if (status === 404) {
    if (method === 'commentThreads.insert') {
      for (const target of ['video', 'channel'] as const) {
        if (reasons.has(THREAD_NOT_FOUND_REASONS[target])) {
          return new AppError(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, { params: { target } })
        }
      }
    }
    if (method === 'comments.insert' && reasons.has('parentCommentNotFound')) {
      return new AppError(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, {
        params: { target: 'parent comment' },
      })
    }
    if (method === 'comments.update' && reasons.has('commentNotFound')) {
      return new AppError(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, {
        params: { target: context.target },
      })
    }
  }
  if (status !== 400) {
    return undefined
  }

  const reason = COMMENT_BAD_REQUESTS[method].find((candidate) => reasons.has(candidate))
  if (!reason) {
    return undefined
  }
  if (reason === 'operationNotSupported') {
    return new AppError(EN.COMMENT_WRITE_REJECTED, {
      params: { reason: method === 'comments.insert' ? 'replyNotSupported' : 'updateNotSupported' },
    })
  }
  // Deletion can fail for multiple reasons. Do not infer ownership or a prior deletion.
  return new AppError(EN.COMMENT_WRITE_REJECTED, {
    params: { reason: method === 'comments.delete' ? 'deletionFailed' : reason },
  })
}

const CREATION_REJECTIONS = [
  { reason: 'maxPlaylistExceeded', detail: 'channel playlist limit reached' },
  { reason: 'playlistTitleRequired', detail: 'title required' },
  { reason: 'invalidPlaylistSnippet', detail: 'invalid playlist details' },
] as const

const TARGET_REJECTIONS = [
  { status: 403, reason: 'playlistContainsMaximumNumberOfVideos' },
  { status: 403, reason: 'playlistItemsNotAccessible' },
  { status: 404, reason: 'playlistNotFound' },
  { status: 400, reason: 'playlistOperationUnsupported' },
] as const

const VIDEO_REJECTIONS = [
  { status: 404, reason: 'videoNotFound', detail: 'video not found' },
  { status: 409, reason: 'videoAlreadyInPlaylist', detail: 'already in this playlist' },
  {
    status: 400,
    reason: 'videoAlreadyInAnotherSeriesPlaylist',
    detail: 'already in another series playlist',
  },
] as const

const MOVE_REJECTIONS = [
  { status: 400, reason: 'manualSortRequired' },
  { status: 400, reason: 'invalidPlaylistItemPosition' },
  { status: 404, reason: 'playlistItemNotFound' },
] as const

/**
 * Maps a rejection specific to one of the two playlist insert methods.
 *
 * @param method - Insert method that received the rejection.
 * @param status - HTTP status received from YouTube.
 * @param reasons - Reasons extracted from the error response.
 * @returns A write-specific error, or undefined to use the common HTTP classification.
 */
const mapInsertRejection = (
  method: PlaylistInsertContext['method'],
  status: number,
  reasons: ReadonlySet<string>,
): AppError | undefined => {
  if (method === 'playlists.insert') {
    const match = status === 400 && CREATION_REJECTIONS.find((rule) => reasons.has(rule.reason))
    return match
      ? new AppError(EN.PLAYLIST_CREATION_REJECTED, { params: { reason: match.detail } })
      : undefined
  }

  if (TARGET_REJECTIONS.some((rule) => rule.status === status && reasons.has(rule.reason))) {
    return new AppError(EN.PLAYLIST_TARGET_UNAVAILABLE)
  }

  // An additional reason can apply to the whole operation, even if this video was also rejected.
  const match =
    reasons.size === 1 &&
    VIDEO_REJECTIONS.find((rule) => rule.status === status && reasons.has(rule.reason))
  return match
    ? new AppError(EN.PLAYLIST_VIDEO_REJECTED, { params: { reason: match.detail } })
    : undefined
}

/**
 * Maps rejections specific to playlist updates and deletions.
 *
 * @param method - Management method that received the rejection.
 * @param status - HTTP status returned for that method.
 * @param reasons - Distinct Google reasons extracted from the response.
 * @returns A management error, or undefined to use the common HTTP classification.
 */
const mapManagementRejection = (
  method: PlaylistManagementOperation['method'],
  status: number,
  reasons: ReadonlySet<string>,
): AppError | undefined => {
  if (status === 400 && reasons.has('playlistOperationUnsupported')) {
    return new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: { reason: 'YouTube does not support this operation on the playlist' },
    })
  }

  if (method === 'playlistItems.delete' || method === 'playlistItems.update') {
    if (status === 403 && reasons.has('playlistItemsNotAccessible')) {
      return new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
        params: { reason: 'YouTube denied access to the playlist items' },
      })
    }
    if (method === 'playlistItems.update') {
      const match = MOVE_REJECTIONS.find(
        (rule) => rule.status === status && reasons.has(rule.reason),
      )
      return match
        ? new AppError(EN.PLAYLIST_ITEM_MOVE_REJECTED, { params: { reason: match.reason } })
        : undefined
    }
    // Continue with other items only when the missing item accounts for the whole rejection.
    if (status === 404 && reasons.size === 1 && reasons.has('playlistItemNotFound')) {
      return new AppError(EN.PLAYLIST_ITEM_NOT_FOUND_AT_DELETION)
    }
    return undefined
  }

  if (status === 403 && reasons.has('playlistForbidden')) {
    return new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: { reason: 'YouTube denied this operation on the playlist' },
    })
  }
  if (status === 404 && reasons.has('playlistNotFound')) {
    const reason =
      method === 'playlists.delete'
        ? 'YouTube could not find the playlist when deletion was requested'
        : 'YouTube could not find the playlist when the update was requested'
    return new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, { params: { reason } })
  }

  if (method === 'playlists.update') {
    if (status === 412) {
      return new AppError(EN.PLAYLIST_UPDATE_CONFLICT)
    }
    if (status === 400 && reasons.has('playlistTitleRequired')) {
      return new AppError(EN.PLAYLIST_UPDATE_REJECTED, {
        params: { reason: 'YouTube requires a playlist title' },
      })
    }
    if (status === 400 && reasons.has('invalidPlaylistSnippet')) {
      return new AppError(EN.PLAYLIST_UPDATE_REJECTED, {
        params: { reason: 'YouTube rejected the playlist details' },
      })
    }
  }
  return undefined
}

/**
 * Classifies a non-successful HTTP response by status, reason, and request context.
 *
 * @remarks
 * Server errors take precedence over quota, rate limits, and context-specific errors. Paginated
 * list requests classify invalid tokens by method. Search requests prioritize authentication
 * and permission errors over invalid tokens and filters. Comment requests also distinguish disabled
 * comments and missing targets when the reason matches the request.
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
  context:
    | YoutubeApiRequestContext
    | CommentWriteContext
    | PlaylistInsertContext
    | PlaylistManagementContext = 'api-key',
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
    if (
      context.method === 'commentThreads.insert' ||
      context.method === 'comments.insert' ||
      context.method === 'comments.update' ||
      context.method === 'comments.delete'
    ) {
      const rejection = mapCommentWriteRejection(context, httpStatus, reasons)
      if (rejection) {
        return rejection
      }
    }
    if (context.method === 'playlists.insert' || context.method === 'playlistItems.insert') {
      const rejection = mapInsertRejection(context.method, httpStatus, reasons)
      if (rejection) {
        return rejection
      }
    }
    if (
      context.method === 'playlistItems.delete' ||
      context.method === 'playlistItems.update' ||
      context.method === 'playlists.delete' ||
      context.method === 'playlists.update'
    ) {
      const rejection = mapManagementRejection(context.method, httpStatus, reasons)
      if (rejection) {
        return rejection
      }
    }
    if (context.authMethod === 'api-key') {
      if (httpStatus === 401 || hasAuthReason) {
        return new AppError(EN.YOUTUBE_AUTH_ERROR, options)
      }
      const permissionReasons =
        context.method === 'search.list' ? PERMISSION_REASONS : API_CONFIGURATION_REASONS
      if (isBadRequestOrForbidden && permissionReasons.some((reason) => reasons.has(reason))) {
        return new AppError(EN.YOUTUBE_PERMISSION_ERROR, options)
      }
      if (context.method === 'channels.list' || context.method === 'playlists.list') {
        const match = UNAVAILABLE_CHANNEL_REASONS.find(
          (rule) => rule.httpStatus === httpStatus && reasons.has(rule.googleReason),
        )
        if (match) {
          return new AppError(EN.PUBLIC_CHANNEL_UNAVAILABLE, { params: { reason: match.reason } })
        }
      }
    }

    if (context.hasPageToken && httpStatus === 400 && reasons.has('invalidPageToken')) {
      switch (context.method) {
        case 'search.list':
          return new AppError(EN.INPUT_INVALID_SEARCH_CURSOR)
        case 'subscriptions.list':
          // A targeted lookup follows its own tokens without a caller-supplied cursor.
          if (context.purpose === 'list') {
            return new AppError(EN.INPUT_INVALID_SUBSCRIPTION_CURSOR)
          }
          break
        case 'commentThreads.list':
        case 'comments.list':
          return new AppError(EN.INPUT_INVALID_COMMENT_CURSOR)
        case 'playlists.list':
        case 'playlistItems.list':
          return new AppError(EN.INPUT_INVALID_PLAYLIST_CURSOR)
      }
    }

    if (
      context.method === 'search.list' &&
      httpStatus === 400 &&
      SEARCH_CONDITION_REASONS.some((reason) => reasons.has(reason))
    ) {
      return new AppError(EN.INPUT_INVALID_SEARCH_CONDITIONS, {
        params: {
          reason: 'YouTube rejected the search. Check the filter values and combinations.',
        },
      })
    }

    if (context.method === 'commentThreads.list') {
      if (httpStatus === 403 && reasons.has('commentsDisabled')) {
        return new AppError(EN.YOUTUBE_COMMENTS_DISABLED)
      }
      if (httpStatus === 404 && reasons.has(THREAD_NOT_FOUND_REASONS[context.target])) {
        return new AppError(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, {
          params: { target: context.target },
        })
      }
    }

    if (
      context.method === 'comments.list' &&
      httpStatus === 404 &&
      reasons.has('commentNotFound')
    ) {
      return new AppError(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, {
        params: { target: context.target ?? 'parent comment' },
      })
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

/**
 * Converts an unsuccessful insert outcome into an application error and its scope.
 *
 * @param outcome - A channel check failure, a confirmed HTTP rejection, or an unconfirmed write.
 * @returns The application error and the scope of the failure. Only a video-specific failure
 * allows the next item in an addition request to proceed.
 */
export const mapPlaylistInsertFailure = (
  outcome: Exclude<PlaylistInsertOutcome, { kind: 'inserted' }>,
): { readonly error: AppError; readonly scope: 'video' | 'operation' } => {
  if (outcome.kind === 'notExecuted') {
    return { error: outcome.error, scope: 'operation' }
  }
  if (outcome.kind === 'unconfirmed') {
    const target = outcome.method === 'playlists.insert' ? 'your playlists' : 'the target playlist'
    return {
      error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, { params: { target } }),
      scope: 'operation',
    }
  }
  const error = mapYoutubeApiError(outcome.status, outcome.body, {
    method: outcome.method,
    authMethod: 'oauth',
    hasPageToken: false,
  })
  return { error, scope: error.name === EN.PLAYLIST_VIDEO_REJECTED ? 'video' : 'operation' }
}

const UNCONFIRMED_MANAGEMENT_TARGETS = {
  'playlistItems.delete': 'the target playlist',
  'playlistItems.update': 'the moved playlist item',
  'playlists.delete': 'your playlists',
  'playlists.update': 'the target playlist',
} as const

/**
 * Maps a dispatched management failure and determines whether other items can still be removed.
 *
 * @param outcome - A confirmed rejection or an unconfirmed change from the response classifier.
 * @returns A public error and its scope. Only a missing item at deletion time has item scope.
 */
export const mapPlaylistManagementFailure = (
  outcome: Extract<PlaylistManagementOutcome, { kind: 'rejected' | 'unconfirmed' }>,
): { readonly error: AppError; readonly scope: 'item' | 'operation' } => {
  if (outcome.kind === 'unconfirmed') {
    const target = UNCONFIRMED_MANAGEMENT_TARGETS[outcome.method]
    return {
      error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, { params: { target } }),
      scope: 'operation',
    }
  }
  const error = mapYoutubeApiError(outcome.status, outcome.body, {
    method: outcome.method,
    authMethod: 'oauth',
    hasPageToken: false,
  })
  return {
    error,
    scope: error.name === EN.PLAYLIST_ITEM_NOT_FOUND_AT_DELETION ? 'item' : 'operation',
  }
}

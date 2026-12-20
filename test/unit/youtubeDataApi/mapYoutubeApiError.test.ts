import { describe, expect, expectTypeOf, it } from 'vitest'

import { AppError, type AppErrorArgs } from '#src/errors/index'
import {
  type CommentWriteContext,
  mapYoutubeApiError,
  type YoutubeApiRequestContext,
} from '#src/youtubeDataApi/mapYoutubeApiError'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { mapYoutubeApiErrorSuite } from '#test/cases/unit/youtubeDataApi/mapYoutubeApiError'

const cases = mapYoutubeApiErrorSuite.cases
const errorInfoType = 'type.googleapis.com/google.rpc.ErrorInfo'
const firstApiKeyItemPage = {
  method: 'playlistItems.list',
  authMethod: 'api-key',
  hasPageToken: false,
} as const
const firstSearchPage = {
  method: 'search.list',
  authMethod: 'api-key',
  hasPageToken: false,
} as const

const commentRequests = {
  video: {
    method: 'commentThreads.list',
    authMethod: 'oauth',
    target: 'video',
    hasPageToken: false,
  },
  channel: {
    method: 'commentThreads.list',
    authMethod: 'oauth',
    target: 'channel',
    hasPageToken: false,
  },
  'parent comment': { method: 'comments.list', authMethod: 'oauth', hasPageToken: false },
} as const satisfies Record<string, YoutubeApiRequestContext>

const writeAccess = { authMethod: 'oauth', hasPageToken: false } as const
const commentWrites = {
  post: { ...writeAccess, method: 'commentThreads.insert' },
  reply: { ...writeAccess, method: 'comments.insert' },
  editParent: { ...writeAccess, method: 'comments.update', target: 'parent comment' },
  editReply: { ...writeAccess, method: 'comments.update', target: 'reply' },
  delete: { ...writeAccess, method: 'comments.delete', target: 'reply' },
} as const satisfies Record<string, CommentWriteContext>

const publicChannelRequests = [
  { method: 'channels.list', authMethod: 'api-key', hasPageToken: false },
  { method: 'playlists.list', authMethod: 'api-key', hasPageToken: false },
  { method: 'playlists.list', authMethod: 'api-key', hasPageToken: true },
] as const satisfies readonly YoutubeApiRequestContext[]

// Define expected public codes and log levels independently of the production catalog.
const classifications = {
  cursor: { name: 'INPUT_INVALID_PLAYLIST_CURSOR', code: 2008, level: 'info' },
  unavailable: { name: 'PLAYLIST_UNAVAILABLE', code: 3206, level: 'info' },
  channelAccess: { name: 'AUTH_CHANNEL_ACCESS_DENIED', code: 3229, level: 'warn' },
  http: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, level: 'warn' },
  quota: { name: 'YOUTUBE_QUOTA_EXCEEDED', code: 3007, level: 'warn' },
  auth: { name: 'YOUTUBE_AUTH_ERROR', code: 3008, level: 'error' },
  permission: { name: 'YOUTUBE_PERMISSION_ERROR', code: 3009, level: 'error' },
  server: { name: 'YOUTUBE_API_ERROR', code: 3010, level: 'warn' },
  rate: { name: 'YOUTUBE_RATE_LIMITED', code: 3011, level: 'warn' },
  language: { name: 'YOUTUBE_LANGUAGE_REJECTED', code: 3012, level: 'info' },
} as const

type Classification = keyof typeof classifications

/**
 * Check an HTTP failure's classification and diagnostic fields.
 *
 * @param httpStatus - Actual HTTP status of the response.
 * @param body - Error body received by the SDK.
 * @param classification - Test key identifying the expected error category.
 * @param context - Purpose of the SDK request. Omit to check an API-key request.
 * @param playlistReason - Expected internal reason when the playlist is unavailable.
 * @returns The error after verifying its category and diagnostics.
 * @throws If the actual category or diagnostics differ from the expectation.
 */
const expectClassification = (
  httpStatus: number,
  body: unknown,
  classification: Classification,
  context?: YoutubeApiRequestContext | CommentWriteContext,
  playlistReason?: 'access-denied' | 'not-found' | 'unsupported',
): AppError => {
  const error = mapYoutubeApiError(httpStatus, body, context)

  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject(classifications[classification])
  const params =
    playlistReason === undefined ? { httpStatus } : { httpStatus, reason: playlistReason }
  expect(error.params).toStrictEqual(classification === 'cursor' ? {} : params)
  expect(Object.hasOwn(error, 'cause')).toBe(false)
  return error
}

/**
 * Supply each reason in both official error formats and check every permitted status.
 *
 * @param reason - API reason to supply in both formats.
 * @param httpStatuses - HTTP statuses to test with this reason.
 * @param classification - Expected application error classification.
 * @param context - Request context to classify, defaulting to generic API-key access.
 * @returns No value.
 * @throws Fails if either error format produces a different classification.
 */
const expectReasonClassification = (
  reason: string,
  httpStatuses: readonly number[],
  classification: Classification,
  context?: YoutubeApiRequestContext,
): void => {
  for (const httpStatus of httpStatuses) {
    expectClassification(httpStatus, { error: { errors: [{ reason }] } }, classification, context)
    expectClassification(
      httpStatus,
      {
        error: {
          details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason }],
        },
      },
      classification,
      context,
    )
  }
}

describe('mapYoutubeApiError', () => {
  it.each(
    caseRows(cases.quotaReasons, {
      quotaExceeded: 'quotaExceeded',
      dailyLimitExceeded: 'dailyLimitExceeded',
      dailyLimitExceededUnreg: 'dailyLimitExceededUnreg',
    }),
  )('$name', ({ data: reason }) => {
    expectReasonClassification(reason, [403], 'quota')
  })

  it.each(
    caseRows(cases.rateReasons, {
      rateLimitExceeded: 'rateLimitExceeded',
      userRateLimitExceeded: 'userRateLimitExceeded',
      concurrentLimitExceeded: 'concurrentLimitExceeded',
    }),
  )('$name', ({ data: reason }) => {
    expectReasonClassification(reason, [403, 429], 'rate')
  })

  it.each(
    caseRows(cases.authReasons, {
      keyInvalid: 'keyInvalid',
      keyExpired: 'keyExpired',
      apiKeyInvalid: 'API_KEY_INVALID',
    }),
  )('$name', ({ data: reason }) => {
    expectReasonClassification(reason, [400, 403], 'auth')
    expectReasonClassification(reason, [400, 403], 'auth', firstApiKeyItemPage)
  })

  it.each(
    caseRows(cases.permissionReasons, {
      accessNotConfigured: 'accessNotConfigured',
      insufficientPermissions: 'insufficientPermissions',
      forbidden: 'forbidden',
      serviceDisabled: 'SERVICE_DISABLED',
      apiKeyServiceBlocked: 'API_KEY_SERVICE_BLOCKED',
      apiKeyHttpReferrerBlocked: 'API_KEY_HTTP_REFERRER_BLOCKED',
      apiKeyIpAddressBlocked: 'API_KEY_IP_ADDRESS_BLOCKED',
      apiKeyAndroidAppBlocked: 'API_KEY_ANDROID_APP_BLOCKED',
      apiKeyIosAppBlocked: 'API_KEY_IOS_APP_BLOCKED',
    }),
  )('$name', ({ data: reason }) => {
    expectReasonClassification(reason, [400, 403], 'permission')
    expectReasonClassification(reason, [400, 403], 'permission', firstApiKeyItemPage)
  })

  it.each(
    caseRows(cases.languageReasons, {
      invalidLanguage: 'invalidLanguage',
      unsupportedLanguageCode: 'unsupportedLanguageCode',
    }),
  )('$name', ({ data: reason }) => {
    expectReasonClassification(reason, [400], 'language')
  })

  it.each(
    caseRows(cases.statusFallback, {
      notModified: { httpStatus: 304, classification: 'http' },
      badRequest: { httpStatus: 400, classification: 'http' },
      unauthorized: { httpStatus: 401, classification: 'auth' },
      forbidden: { httpStatus: 403, classification: 'permission' },
      notFound: { httpStatus: 404, classification: 'http' },
      rateLimited: { httpStatus: 429, classification: 'rate' },
      serverErrorStart: { httpStatus: 500, classification: 'server' },
      serverErrorEnd: { httpStatus: 599, classification: 'server' },
    } satisfies Record<string, { httpStatus: number; classification: Classification }>),
  )('$name', ({ data: { httpStatus, classification } }) => {
    expectClassification(httpStatus, undefined, classification)
    expectClassification(
      httpStatus,
      { error: { errors: [{ reason: 'videoNotFound' }] } },
      classification,
    )
  })

  it.each(
    caseRows(cases.statusRestrictions, {
      quotaOnBadRequest: { httpStatus: 400, reason: 'quotaExceeded', classification: 'http' },
      rateOnBadRequest: { httpStatus: 400, reason: 'rateLimitExceeded', classification: 'http' },
      authOnRateLimit: { httpStatus: 429, reason: 'keyInvalid', classification: 'rate' },
      permissionOnNotFound: { httpStatus: 404, reason: 'forbidden', classification: 'http' },
      languageOnForbidden: {
        httpStatus: 403,
        reason: 'invalidLanguage',
        classification: 'permission',
      },
    } satisfies Record<
      string,
      { httpStatus: number; reason: string; classification: Classification }
    >),
  )('$name', ({ data: { httpStatus, reason, classification } }) => {
    expectReasonClassification(reason, [httpStatus], classification)
  })

  it(caseTitle(cases.reasonPriority), () => {
    const scenarios = [
      {
        httpStatus: 503,
        reasons: ['forbidden', 'keyInvalid', 'rateLimitExceeded', 'quotaExceeded'],
        classification: 'server',
      },
      {
        httpStatus: 403,
        reasons: ['forbidden', 'keyInvalid', 'rateLimitExceeded', 'quotaExceeded'],
        classification: 'quota',
      },
      {
        httpStatus: 403,
        reasons: ['forbidden', 'keyInvalid', 'rateLimitExceeded'],
        classification: 'rate',
      },
      {
        httpStatus: 403,
        reasons: ['forbidden', 'keyInvalid'],
        classification: 'auth',
      },
      {
        httpStatus: 400,
        reasons: ['forbidden', 'keyInvalid'],
        classification: 'auth',
      },
      {
        httpStatus: 400,
        reasons: ['invalidLanguage', 'keyInvalid'],
        classification: 'auth',
      },
      {
        httpStatus: 400,
        reasons: ['unsupportedLanguageCode', 'forbidden'],
        classification: 'permission',
      },
      {
        httpStatus: 429,
        reasons: ['keyInvalid', 'quotaExceeded', 'rateLimitExceeded'],
        classification: 'rate',
      },
    ] satisfies { httpStatus: number; reasons: string[]; classification: Classification }[]

    for (const { httpStatus, reasons, classification } of scenarios) {
      for (const orderedReasons of [reasons, [...reasons].reverse()]) {
        // Vary both order and the response format containing the higher-priority reason.
        const body = {
          error: {
            errors: orderedReasons.slice(0, 1).map((reason) => ({ reason })),
            details: orderedReasons.slice(1).map((reason) => ({
              '@type': errorInfoType,
              domain: 'googleapis.com',
              reason,
            })),
          },
        }
        expectClassification(httpStatus, body, classification)
      }
    }
  })

  it.each(
    caseRows(cases.playlistUnavailable, {
      unsupported: {
        status: 400,
        reason: 'playlistOperationUnsupported',
        expectedReason: 'unsupported',
        mine: 'http',
      },
      inaccessible: {
        status: 403,
        reason: 'playlistItemsNotAccessible',
        expectedReason: 'access-denied',
        mine: 'permission',
      },
      history: {
        status: 403,
        reason: 'watchHistoryNotAccessible',
        expectedReason: 'unsupported',
        mine: 'permission',
      },
      later: {
        status: 403,
        reason: 'watchLaterNotAccessible',
        expectedReason: 'unsupported',
        mine: 'permission',
      },
      missing: {
        status: 404,
        reason: 'playlistNotFound',
        expectedReason: 'not-found',
        mine: 'http',
      },
    } as const),
  )('$name', ({ data: { status, reason, expectedReason, mine } }) => {
    const body = { error: { errors: [{ reason }] } }
    for (const hasPageToken of [false, true]) {
      for (const authMethod of ['api-key', 'oauth'] as const) {
        expectClassification(
          status,
          body,
          'unavailable',
          { method: 'playlistItems.list', authMethod, hasPageToken },
          expectedReason,
        )
      }
      expectClassification(status, body, mine, {
        method: 'playlists.list',
        authMethod: 'oauth',
        hasPageToken,
      })
    }
    // A known reason with a mismatched status cannot identify a list-specific failure.
    const wrongStatus = status === 400 ? 404 : 400
    for (const authMethod of ['api-key', 'oauth'] as const) {
      expectClassification(wrongStatus, body, 'http', {
        method: 'playlistItems.list',
        authMethod,
        hasPageToken: false,
      })
    }
  })

  it.each(
    caseRows(cases.playlistCursor, {
      continued: { status: 400, hasPageToken: true, expected: 'cursor' },
      first: { status: 400, hasPageToken: false, expected: 'http' },
      forbidden: { status: 403, hasPageToken: true, expected: 'permission' },
      notFound: { status: 404, hasPageToken: true, expected: 'http' },
    } as const),
  )('$name', ({ data: { status, hasPageToken, expected } }) => {
    const body = {
      error: {
        details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason: 'invalidPageToken' }],
      },
    }
    for (const method of ['playlists.list', 'playlistItems.list'] as const) {
      expectClassification(status, body, expected, { method, authMethod: 'oauth', hasPageToken })
    }
    expectClassification(status, body, expected, { ...firstApiKeyItemPage, hasPageToken })
  })

  it.each(
    caseRows(cases.searchConditions, {
      badRequest: 'badRequest',
      filter: 'invalidSearchFilter',
      combination: 'invalidFilters',
    }),
  )('$name', ({ data: reason }) => {
    for (const entries of [
      { errors: [{ reason }] },
      { details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason }] },
    ]) {
      const body = { error: { message: 'private search terms and coordinates', ...entries } }
      for (const hasPageToken of [false, true]) {
        const context = { ...firstSearchPage, hasPageToken }
        const error = mapYoutubeApiError(400, body, context)
        const guidance = 'YouTube rejected the search. Check the filter values and combinations.'
        expect(error).toMatchObject({
          name: 'INPUT_INVALID_SEARCH_CONDITIONS',
          code: 2014,
          level: 'info',
          message: `Invalid search conditions. ${guidance}`,
        })
        expect(error.params).toStrictEqual({ reason: guidance })
        expect(Object.hasOwn(error, 'cause')).toBe(false)
        expectClassification(403, body, 'permission', context)
      }
      expectClassification(400, body, 'http', firstApiKeyItemPage)
      expectClassification(400, body, 'http', 'api-key')
    }
  })

  it(caseTitle(cases.searchCursor), () => {
    const body = {
      error: {
        message: 'private continuation token',
        details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason: 'invalidPageToken' }],
      },
    }
    const continuation = { ...firstSearchPage, hasPageToken: true }
    expectClassification(400, body, 'http', firstSearchPage)
    expectClassification(403, body, 'permission', continuation)
    for (const errors of [[], [{ reason: 'badRequest' }]]) {
      const error = mapYoutubeApiError(400, { error: { ...body.error, errors } }, continuation)
      expect(error).toMatchObject({
        name: 'INPUT_INVALID_SEARCH_CURSOR',
        code: 2015,
        level: 'info',
      })
      expect(error.params).toStrictEqual({})
      expect(error.message).not.toContain(body.error.message)
      expect(Object.hasOwn(error, 'cause')).toBe(false)
    }
  })

  it(caseTitle(cases.subscriptionCursor), () => {
    type SubscriptionContext = Extract<YoutubeApiRequestContext, { method: 'subscriptions.list' }>
    expectTypeOf<SubscriptionContext['authMethod']>().toEqualTypeOf<'oauth'>()
    const body = {
      error: {
        message: 'private subscription token',
        details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason: 'invalidPageToken' }],
      },
    }
    const listing = {
      method: 'subscriptions.list',
      authMethod: 'oauth',
      purpose: 'list',
      hasPageToken: true,
    } as const
    const error = mapYoutubeApiError(400, body, listing)
    expect(error).toMatchObject({
      name: 'INPUT_INVALID_SUBSCRIPTION_CURSOR',
      code: 2017,
      level: 'info',
    })
    expect(error.params).toStrictEqual({})
    expect(error.message).toContain('selected channel')
    expect(error.message).toContain('restart list-my-subscriptions')
    expect(error.message).not.toContain(body.error.message)
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expectClassification(400, body, 'http', { ...listing, hasPageToken: false })
    expectClassification(400, undefined, 'http', listing)
    expectClassification(403, body, 'permission', listing)
    for (const hasPageToken of [false, true]) {
      expectClassification(400, body, 'http', { ...listing, purpose: 'check', hasPageToken })
    }
  })

  it(caseTitle(cases.searchFallback), () => {
    const body = {
      error: { message: 'badRequest invalidPageToken', errors: [{ reason: 'unknownReason' }] },
    }
    for (const hasPageToken of [false, true]) {
      const context = { ...firstSearchPage, hasPageToken }
      expectClassification(400, body, 'http', context)
      expectClassification(400, undefined, 'http', context)
    }
  })

  it.each(
    caseRows(cases.searchPriority, {
      auth: { status: 400, reason: 'API_KEY_INVALID', expected: 'auth' },
      config: { status: 400, reason: 'SERVICE_DISABLED', expected: 'permission' },
      permission: { status: 400, reason: 'insufficientPermissions', expected: 'permission' },
      quota: { status: 403, reason: 'quotaExceeded', expected: 'quota' },
      rate: { status: 403, reason: 'rateLimitExceeded', expected: 'rate' },
      server: { status: 503, reason: 'quotaExceeded', expected: 'server' },
    } as const),
  )('$name', ({ data: { status, reason, expected } }) => {
    const body = {
      error: {
        errors: [{ reason: 'invalidSearchFilter' }, { reason: 'invalidPageToken' }],
        details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason }],
      },
    }
    for (const hasPageToken of [false, true]) {
      expectClassification(status, body, expected, { ...firstSearchPage, hasPageToken })
    }
  })

  it.each(
    caseRows(cases.commentTarget, {
      video: { target: 'video', reason: 'videoNotFound' },
      channel: { target: 'channel', reason: 'channelNotFound' },
      parent: { target: 'parent comment', reason: 'commentNotFound' },
    } as const),
  )('$name', ({ data: { target, reason } }) => {
    const body = { error: { errors: [{ reason }] } }
    const error = mapYoutubeApiError(404, body, commentRequests[target])
    expect(error).toMatchObject({ name: 'YOUTUBE_COMMENT_TARGET_UNAVAILABLE', code: 3014 })
    expect(error.params).toStrictEqual({ target })

    for (const [otherTarget, context] of Object.entries(commentRequests)) {
      if (otherTarget !== target) {
        expectClassification(404, body, 'http', context)
      }
    }
    expectClassification(403, body, 'permission', commentRequests[target])
  })

  it.each(
    caseRows(cases.commentCursor, {
      threads: commentRequests.video,
      replies: commentRequests['parent comment'],
    }),
  )('$name', ({ data: context }) => {
    const body = {
      error: {
        details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason: 'invalidPageToken' }],
      },
    }
    expectClassification(400, body, 'http', context)
    const continuation = { ...context, hasPageToken: true }
    const error = mapYoutubeApiError(400, body, continuation)
    expect(error).toMatchObject({ name: 'INPUT_INVALID_COMMENT_CURSOR', code: 2010 })
    expect(error.params).toStrictEqual({})
    expectClassification(403, body, 'permission', continuation)
  })

  it(caseTitle(cases.commentsDisabled), () => {
    const body = { error: { errors: [{ reason: 'commentsDisabled' }] } }
    for (const request of [commentRequests.video, commentRequests.channel]) {
      const error = mapYoutubeApiError(403, body, request)
      expect(error).toMatchObject({ name: 'YOUTUBE_COMMENTS_DISABLED', code: 3013 })
      expect(error.params).toStrictEqual({})
      expectClassification(404, body, 'http', request)
    }
    expectClassification(403, body, 'permission', commentRequests['parent comment'])
    expectClassification(403, body, 'permission', firstApiKeyItemPage)
  })

  it(caseTitle(cases.commentFallback), () => {
    for (const request of Object.values(commentRequests)) {
      expectReasonClassification('forbidden', [403], 'permission', request)
      expectClassification(404, { error: { message: 'videoNotFound' } }, 'http', request)
    }
  })

  it.each(
    caseRows(cases.commentPriority, {
      quota: { status: 403, reasons: ['quotaExceeded', 'rateLimitExceeded'], expected: 'quota' },
      rate: { status: 403, reasons: ['rateLimitExceeded'], expected: 'rate' },
      tooMany: { status: 429, reasons: [], expected: 'rate' },
      server: { status: 503, reasons: ['quotaExceeded'], expected: 'server' },
    } as const),
  )('$name', ({ data: { status, reasons, expected } }) => {
    const body = {
      error: {
        errors: [{ reason: 'commentsDisabled' }],
        details: reasons.map((reason) => ({
          '@type': errorInfoType,
          domain: 'googleapis.com',
          reason,
        })),
      },
    }
    expectClassification(status, body, expected, commentRequests.video)
  })

  it(caseTitle(cases.commentContextType), () => {
    type Threads = Extract<YoutubeApiRequestContext, { method: 'commentThreads.list' }>
    type Replies = Extract<YoutubeApiRequestContext, { method: 'comments.list' }>
    expectTypeOf<Threads['authMethod']>().toEqualTypeOf<'oauth'>()
    expectTypeOf<Replies['authMethod']>().toEqualTypeOf<'oauth'>()
    expectTypeOf<Threads['target']>().toEqualTypeOf<'video' | 'channel' | 'comment thread'>()
    expectTypeOf<Omit<Threads, 'target'>>().not.toExtend<YoutubeApiRequestContext>()
    type ThreadLookup = Extract<Threads, { target: 'comment thread' }>
    type ReplyLookup = Extract<Replies, { target: 'reply' }>
    expectTypeOf<ThreadLookup['hasPageToken']>().toEqualTypeOf<false>()
    expectTypeOf<ReplyLookup['hasPageToken']>().toEqualTypeOf<false>()
  })

  it.each(
    caseRows(cases.commentWriteTarget, {
      video: { write: 'post', reason: 'videoNotFound', target: 'video' },
      channel: { write: 'post', reason: 'channelNotFound', target: 'channel' },
      parent: { write: 'reply', reason: 'parentCommentNotFound', target: 'parent comment' },
      editParent: { write: 'editParent', reason: 'commentNotFound', target: 'parent comment' },
      editReply: { write: 'editReply', reason: 'commentNotFound', target: 'reply' },
    } as const),
  )('$name', ({ data: { write, reason, target } }) => {
    const body = { error: { errors: [{ reason }] } }
    const context = commentWrites[write]
    const error = mapYoutubeApiError(404, body, context)
    expect(error).toMatchObject({ code: 3014, params: { target } })
    expect(error.message).toContain(target)
    expectClassification(403, body, 'permission', context)
    expectClassification(404, body, 'http', commentWrites.delete)
  })

  it.each(
    caseRows(cases.commentWriteRejected, {
      required: { write: 'post', reason: 'commentTextRequired', guidance: 'nonempty' },
      long: { write: 'reply', reason: 'commentTextTooLong', guidance: 'Shorten' },
      video: { write: 'post', reason: 'channelOrVideoIdMissing', guidance: 'video ID' },
      parent: { write: 'reply', reason: 'parentIdMissing', guidance: 'parentCommentId' },
      metadata: { write: 'editReply', reason: 'invalidCommentMetadata', guidance: 'new text' },
      reply: { write: 'reply', reason: 'operationNotSupported', guidance: 'this reply' },
      edit: { write: 'editParent', reason: 'operationNotSupported', guidance: 'this edit' },
      process: { write: 'post', reason: 'processingFailure', guidance: 'target and text' },
      deletion: {
        write: 'delete',
        reason: 'processingFailure',
        guidance: 'ID and selected channel',
      },
    } as const),
  )('$name', ({ data: { write, reason, guidance } }) => {
    const context = commentWrites[write]
    for (const fields of [
      { errors: [{ reason }] },
      { details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason }] },
    ]) {
      const body = { error: { message: 'private text', ...fields } }
      const error = mapYoutubeApiError(400, body, context)
      expect(error).toMatchObject({ name: 'COMMENT_WRITE_REJECTED', code: 3607 })
      expect(error.message).toContain(guidance)
      expect(error.message).not.toContain('private text')
      expect(Object.hasOwn(error, 'cause')).toBe(false)
      expectClassification(403, body, 'permission', context)
      expectClassification(400, body, 'http', commentRequests.video)
    }
  })

  it(caseTitle(cases.commentWriteFallback), () => {
    for (const context of Object.values(commentWrites)) {
      const body = { error: { errors: [{ reason: 'private text' }] } }
      const error = expectClassification(400, body, 'http', context)
      expect(error.message).not.toContain('private text')
      expectClassification(400, undefined, 'http', context)
      expectClassification(401, undefined, 'http', context)
      expectClassification(403, undefined, 'permission', context)
      expectClassification(429, undefined, 'rate', context)

      const disabled = { reason: 'commentsDisabled' }
      expect(mapYoutubeApiError(403, { error: { errors: [disabled] } }, context).code).toBe(3013)
      expectClassification(
        403,
        { error: { errors: [disabled, { reason: 'quotaExceeded' }] } },
        'quota',
        context,
      )
      expectClassification(
        403,
        { error: { errors: [disabled, { reason: 'rateLimitExceeded' }] } },
        'rate',
        context,
      )
    }
    const wrongMethod = { error: { errors: [{ reason: 'commentTextRequired' }] } }
    expectClassification(400, wrongMethod, 'http', commentWrites.delete)
    expectClassification(400, wrongMethod, 'http', commentWrites.editParent)
  })

  it(caseTitle(cases.commentWriteContext), () => {
    expectTypeOf<CommentWriteContext['authMethod']>().toEqualTypeOf<'oauth'>()
    expectTypeOf<CommentWriteContext['hasPageToken']>().toEqualTypeOf<false>()
    type MissingTarget = typeof writeAccess & { method: 'comments.update' | 'comments.delete' }
    expectTypeOf<MissingTarget>().not.toExtend<CommentWriteContext>()
    expectTypeOf<CommentWriteContext>().not.toExtend<YoutubeApiRequestContext>()
  })

  it.each(
    caseRows(cases.channelLookup, {
      unauthorized: { status: 401, reason: 'keyInvalid', expected: 'http' },
      forbidden: { status: 403, reason: 'playlistItemsNotAccessible', expected: 'permission' },
      missingPlaylist: { status: 404, reason: 'playlistNotFound', expected: 'http' },
      token: { status: 400, reason: 'invalidPageToken', expected: 'http' },
      quota: { status: 403, reason: 'quotaExceeded', expected: 'quota' },
    } as const),
  )('$name', ({ data: { status, reason, expected } }) => {
    expectClassification(status, { error: { errors: [{ reason }] } }, expected, {
      method: 'channels.list',
      authMethod: 'oauth',
      hasPageToken: false,
    })
  })

  it.each(
    caseRows(cases.publicChannelLookup, {
      unauthorized: { status: 401, reasons: [], expected: 'auth' },
      invalidKey: { status: 400, reasons: ['keyInvalid'], expected: 'auth' },
      quota: { status: 403, reasons: ['keyInvalid', 'quotaExceeded'], expected: 'quota' },
    } as const),
  )('$name', ({ data: { status, reasons, expected } }) => {
    const body = {
      error: { message: 'private upstream message', errors: reasons.map((reason) => ({ reason })) },
    }
    const error = expectClassification(status, body, expected, {
      method: 'channels.list',
      authMethod: 'api-key',
      hasPageToken: false,
    })
    expect(error.message).not.toContain(body.error.message)
  })

  it.each(
    caseRows(cases.publicChannelUnavailable, {
      missing: {
        status: 404,
        googleReason: 'channelNotFound',
        publicReason: 'Channel not found. Check the channel ID, handle, or URL',
      },
      closed: {
        status: 403,
        googleReason: 'channelClosed',
        publicReason: 'The requested channel is closed',
      },
      suspended: {
        status: 403,
        googleReason: 'channelSuspended',
        publicReason: 'The requested channel is suspended',
      },
    }),
  )('$name', ({ data: { status, googleReason, publicReason } }) => {
    for (const entries of [
      { errors: [{ reason: googleReason }] },
      { details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason: googleReason }] },
    ]) {
      const body = { error: { message: 'private upstream message', ...entries } }
      for (const context of publicChannelRequests) {
        const error = mapYoutubeApiError(status, body, context)
        expect(error).toMatchObject({
          name: 'PUBLIC_CHANNEL_UNAVAILABLE',
          code: 3235,
          level: 'info',
          message: `${publicReason}.`,
        })
        expect(error.params).toStrictEqual({ reason: publicReason })
        expect(Object.hasOwn(error, 'cause')).toBe(false)
      }
      const fallback = status === 404 ? 'http' : 'permission'
      for (const method of ['channels.list', 'playlists.list'] as const) {
        expectClassification(status, body, fallback, {
          method,
          authMethod: 'oauth',
          hasPageToken: false,
        })
      }
      expectClassification(status, body, fallback, firstApiKeyItemPage)
      expectClassification(status, body, fallback, 'api-key')
    }
  })

  it.each(
    caseRows(cases.publicChannelFallback, {
      wrongForbidden: { status: 403, reasons: ['channelNotFound'], expected: 'permission' },
      wrongNotFound: { status: 404, reasons: ['channelClosed'], expected: 'http' },
      noReason: { status: 404, reasons: [], expected: 'http' },
      quota: { status: 403, reasons: ['channelClosed', 'quotaExceeded'], expected: 'quota' },
      rate: { status: 403, reasons: ['channelClosed', 'rateLimitExceeded'], expected: 'rate' },
      auth: { status: 403, reasons: ['channelClosed', 'keyInvalid'], expected: 'auth' },
      config: {
        status: 403,
        reasons: ['channelClosed', 'SERVICE_DISABLED'],
        expected: 'permission',
      },
      server: { status: 503, reasons: ['channelClosed'], expected: 'server' },
    } as const),
  )('$name', ({ data: { status, reasons, expected } }) => {
    const body = {
      error: {
        message: 'private upstream message: channelNotFound',
        errors: reasons.map((reason) => ({ reason })),
      },
    }
    for (const context of publicChannelRequests) {
      const error = expectClassification(status, body, expected, context)
      expect(error.message).not.toContain(body.error.message)
    }
  })

  it.each(
    caseRows(cases.playlistFallback, {
      unauthorized: { status: 401, reason: 'keyInvalid', expected: 'http' },
      authReason: { status: 400, reason: 'keyInvalid', expected: 'http' },
      languageReason: { status: 400, reason: 'invalidLanguage', expected: 'http' },
      permission: { status: 400, reason: 'insufficientPermissions', expected: 'permission' },
      forbidden: { status: 403, reason: 'unknownReason', expected: 'permission' },
      notFound: { status: 404, reason: 'unknownReason', expected: 'http' },
    } as const),
  )('$name', ({ data: { status, reason, expected } }) => {
    const body = {
      error: { code: 400, message: 'invalidPageToken playlistNotFound', errors: [{ reason }] },
    }
    for (const method of ['playlists.list', 'playlistItems.list'] as const) {
      expectClassification(status, body, expected, {
        method,
        authMethod: 'oauth',
        hasPageToken: true,
      })
    }
  })

  it.each(
    caseRows(cases.playlistPriority, {
      server: {
        status: 503,
        reasons: ['playlistNotFound', 'quotaExceeded', 'keyInvalid'],
        expected: 'server',
      },
      tooMany: {
        status: 429,
        reasons: ['playlistNotFound', 'invalidPageToken', 'API_KEY_INVALID'],
        expected: 'rate',
      },
      quota: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'rateLimitExceeded', 'quotaExceeded', 'keyInvalid'],
        expected: 'quota',
      },
      rate: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'rateLimitExceeded', 'SERVICE_DISABLED'],
        expected: 'rate',
      },
      cursor: {
        status: 400,
        reasons: ['playlistOperationUnsupported', 'invalidPageToken'],
        expected: 'cursor',
      },
      playlist: {
        status: 403,
        reasons: ['forbidden', 'playlistItemsNotAccessible'],
        expected: 'unavailable',
        expectedReason: 'access-denied',
      },
      unauthorized: {
        status: 401,
        reasons: ['unknownReason'],
        expected: 'http',
        apiKeyExpected: 'auth',
      },
      badKeyWithDenial: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'API_KEY_SERVICE_BLOCKED', 'keyInvalid'],
        expected: 'unavailable',
        apiKeyExpected: 'auth',
        expectedReason: 'access-denied',
      },
      configWithDenial: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'API_KEY_IP_ADDRESS_BLOCKED'],
        expected: 'unavailable',
        apiKeyExpected: 'permission',
        expectedReason: 'access-denied',
      },
      badKeyWithCursor: {
        status: 400,
        reasons: ['invalidPageToken', 'API_KEY_INVALID'],
        expected: 'cursor',
        apiKeyExpected: 'auth',
      },
      configWithCursor: {
        status: 400,
        reasons: ['SERVICE_DISABLED', 'invalidPageToken'],
        expected: 'cursor',
        apiKeyExpected: 'permission',
      },
      permissionWithDenial: {
        status: 403,
        reasons: ['insufficientPermissions', 'playlistItemsNotAccessible'],
        expected: 'unavailable',
        expectedReason: 'access-denied',
      },
      keyOnNotFound: {
        status: 404,
        reasons: ['API_KEY_INVALID', 'playlistNotFound'],
        expected: 'unavailable',
        expectedReason: 'not-found',
      },
      history: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'watchHistoryNotAccessible'],
        expected: 'unavailable',
        expectedReason: 'unsupported',
      },
      later: {
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'watchLaterNotAccessible'],
        expected: 'unavailable',
        expectedReason: 'unsupported',
      },
    } as const),
  )('$name', ({ data }) => {
    const { status, reasons, expected } = data
    const expectedReason = 'expectedReason' in data ? data.expectedReason : undefined
    for (const ordered of [reasons, [...reasons].reverse()]) {
      const body = {
        error: {
          code: 401,
          message: 'private-response-body',
          errors: [{ reason: ordered[0] }],
          details: ordered
            .slice(1)
            .map((reason) => ({ '@type': errorInfoType, domain: 'googleapis.com', reason })),
        },
      }
      for (const authMethod of ['api-key', 'oauth'] as const) {
        const classification =
          authMethod === 'api-key' && 'apiKeyExpected' in data ? data.apiKeyExpected : expected
        const error = expectClassification(
          status,
          body,
          classification,
          { method: 'playlistItems.list', authMethod, hasPageToken: true },
          classification === 'unavailable' ? expectedReason : undefined,
        )
        expect(JSON.stringify(error)).not.toContain('private-response-body')
      }
    }
  })

  it.each(
    caseRows(cases.otherContexts, {
      apiKey: 'api-key',
      login: 'channel-login',
    } as const),
  )('$name', ({ data: context }) => {
    expectClassification(
      400,
      { error: { errors: [{ reason: 'invalidPageToken' }] } },
      'http',
      context,
    )
    expectClassification(
      404,
      { error: { errors: [{ reason: 'playlistNotFound' }] } },
      'http',
      context,
    )
    expectClassification(
      403,
      { error: { errors: [{ reason: 'playlistItemsNotAccessible' }] } },
      context === 'api-key' ? 'permission' : 'channelAccess',
      context,
    )
  })

  it(caseTitle(cases.errorInfoMetadata), () => {
    const invalidMetadata = [
      {},
      { '@type': errorInfoType },
      { domain: 'googleapis.com' },
      { '@type': null, domain: 'googleapis.com' },
      { '@type': errorInfoType, domain: null },
      { '@type': 'type.googleapis.com/google.rpc.OtherInfo', domain: 'googleapis.com' },
      { '@type': errorInfoType, domain: 'youtube.googleapis.com' },
      { '@type': ` ${errorInfoType}`, domain: 'googleapis.com' },
      { '@type': errorInfoType, domain: 'GOOGLEAPIS.COM' },
    ]

    for (const metadata of invalidMetadata) {
      const body = { error: { details: [{ ...metadata, reason: 'keyInvalid' }] } }
      expectClassification(400, body, 'http')
    }
  })

  it(caseTitle(cases.malformedBodies), () => {
    const bodies: unknown[] = [
      undefined,
      null,
      true,
      403,
      'quotaExceeded',
      [],
      {},
      { error: null },
      { error: 'quotaExceeded' },
      { error: [] },
      { error: { errors: null, details: null } },
      { error: { errors: { reason: 'quotaExceeded' } } },
      {
        error: {
          details: { '@type': errorInfoType, domain: 'googleapis.com', reason: 'quotaExceeded' },
        },
      },
    ]

    for (const body of bodies) {
      expectClassification(403, body, 'permission')
    }
  })

  it(caseTitle(cases.malformedEntries), () => {
    const errors: unknown[] = [
      null,
      false,
      42,
      'quotaExceeded',
      [],
      {},
      { reason: null },
      { reason: ['quotaExceeded'] },
      { reason: 'unknownReason' },
      { reason: 'QuotaExceeded' },
      { reason: ' quotaExceeded ' },
    ]
    expectClassification(403, { error: { errors } }, 'permission')
    expectClassification(
      403,
      { error: { errors: [...errors, { reason: 'quotaExceeded' }] } },
      'quota',
    )

    const details: unknown[] = [
      null,
      false,
      {},
      { '@type': errorInfoType, domain: 'googleapis.com', reason: null },
      { '@type': errorInfoType, domain: 'googleapis.com', reason: 42 },
      { '@type': errorInfoType, domain: 'googleapis.com', reason: 'unknownReason' },
    ]
    expectClassification(400, { error: { details } }, 'http')
    expectClassification(
      400,
      {
        error: {
          details: [
            ...details,
            { '@type': errorInfoType, domain: 'googleapis.com', reason: 'keyInvalid' },
          ],
        },
      },
      'auth',
    )

    // Retain a valid reason from either array when the other response container is malformed.
    for (const invalidContainer of [null, {}]) {
      expectClassification(
        400,
        {
          error: {
            errors: invalidContainer,
            details: [
              { '@type': errorInfoType, domain: 'googleapis.com', reason: 'API_KEY_INVALID' },
            ],
          },
        },
        'auth',
      )
      expectClassification(
        403,
        { error: { errors: [{ reason: 'quotaExceeded' }], details: invalidContainer } },
        'quota',
      )
    }
  })

  it(caseTitle(cases.publicErrorBoundary), () => {
    const scenarios = [
      {
        httpStatus: 400,
        reason: 'unknownReason',
        classification: 'http',
        message: 'YouTube API returned HTTP 400.',
      },
      {
        httpStatus: 403,
        reason: 'quotaExceeded',
        classification: 'quota',
        message: 'The YouTube API quota has been exceeded.',
      },
      {
        httpStatus: 400,
        reason: 'keyInvalid',
        classification: 'auth',
        message: 'YouTube API authentication failed. Check the server API key.',
      },
      {
        httpStatus: 400,
        reason: 'forbidden',
        classification: 'permission',
        message:
          'Access to the YouTube API was denied. Check the server API configuration and permissions.',
      },
      {
        httpStatus: 503,
        reason: 'unknownReason',
        classification: 'server',
        message: 'The YouTube API returned a server error (HTTP 503).',
      },
      {
        httpStatus: 403,
        reason: 'rateLimitExceeded',
        classification: 'rate',
        message: 'The YouTube API request rate limit has been exceeded.',
      },
      {
        httpStatus: 400,
        reason: 'unsupportedLanguageCode',
        classification: 'language',
        message:
          'YouTube rejected the requested language. Use another language code or omit language.',
      },
    ] satisfies {
      httpStatus: number
      reason: string
      classification: Classification
      message: string
    }[]

    for (const { httpStatus, reason, classification, message } of scenarios) {
      const body = {
        error: {
          code: 401,
          message: 'quotaExceeded keyInvalid private-response-body',
          errors: [{ reason, message: 'private-nested-message' }],
        },
        apiKey: 'private-api-key',
        url: 'https://example.com/private-request-url',
      }
      const before = structuredClone(body)
      const error = expectClassification(httpStatus, body, classification)

      expect(error.message).toBe(message)
      expect(JSON.stringify(error)).not.toContain('private-')
      expect(Object.values(error)).not.toContain(body)
      expect(body).toEqual(before)
    }
  })

  // Run typecheck alongside Vitest because TypeScript evaluates this assertion.
  it(caseTitle(cases.requiredStatusType), () => {
    type AddedName =
      | 'YOUTUBE_QUOTA_EXCEEDED'
      | 'YOUTUBE_AUTH_ERROR'
      | 'YOUTUBE_PERMISSION_ERROR'
      | 'YOUTUBE_API_ERROR'
      | 'YOUTUBE_RATE_LIMITED'
      | 'YOUTUBE_LANGUAGE_REJECTED'
    type ValidArgs = {
      [Name in AddedName]: [Name, { params: { httpStatus: number } }]
    }[AddedName]
    type InvalidArgs = {
      [Name in AddedName]:
        | [Name]
        | [Name, undefined]
        | [Name, Record<string, never>]
        | [Name, { params: undefined }]
        | [Name, { params: null }]
        | [Name, { params: Record<string, never> }]
        | [Name, { params: { httpStatus: null } }]
        | [Name, { params: { httpStatus: undefined } }]
        | [Name, { params: { httpStatus: string } }]
    }[AddedName]

    expectTypeOf<ValidArgs>().toExtend<AppErrorArgs>()
    expectTypeOf<Extract<InvalidArgs, AppErrorArgs>>().toBeNever()
  })
})

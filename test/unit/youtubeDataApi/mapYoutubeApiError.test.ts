// cspell:words Unreg
import { describe, expect, expectTypeOf, it } from 'vitest'

import { AppError, type AppErrorArgs } from '#src/errors/index'
import { mapYoutubeApiError } from '#src/youtubeDataApi/mapYoutubeApiError'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { mapYoutubeApiErrorSuite } from '#test/cases/unit/youtubeDataApi/mapYoutubeApiError'

const cases = mapYoutubeApiErrorSuite.cases
const errorInfoType = 'type.googleapis.com/google.rpc.ErrorInfo'

// 公開番号とログレベルの期待値は，製品側のカタログから読み込まない．
const classifications = {
  http: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, level: 'warn' },
  quota: { name: 'YOUTUBE_QUOTA_EXCEEDED', code: 3007, level: 'warn' },
  auth: { name: 'YOUTUBE_AUTH_ERROR', code: 3008, level: 'error' },
  permission: { name: 'YOUTUBE_PERMISSION_ERROR', code: 3009, level: 'error' },
  server: { name: 'YOUTUBE_API_ERROR', code: 3010, level: 'warn' },
  rate: { name: 'YOUTUBE_RATE_LIMITED', code: 3011, level: 'warn' },
  language: { name: 'YOUTUBE_LANGUAGE_REJECTED', code: 3012, level: 'info' },
} as const

type Classification = keyof typeof classifications

/** 分類と，HTTP 失敗に共通する公開境界を確認する． */
const expectClassification = (
  httpStatus: number,
  body: unknown,
  classification: Classification,
): AppError => {
  const error = mapYoutubeApiError(httpStatus, body)

  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject(classifications[classification])
  expect(error.params).toEqual({ httpStatus })
  expect(Object.hasOwn(error, 'cause')).toBe(false)
  return error
}

/** 同じ reason を二つの公式エラー形式で渡し，許可された status ごとに確認する． */
const expectReasonClassification = (
  reason: string,
  httpStatuses: readonly number[],
  classification: Classification,
): void => {
  for (const httpStatus of httpStatuses) {
    expectClassification(httpStatus, { error: { errors: [{ reason }] } }, classification)
    expectClassification(
      httpStatus,
      {
        error: {
          details: [{ '@type': errorInfoType, domain: 'googleapis.com', reason }],
        },
      },
      classification,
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
        // 順序だけでなく，優先する reason が置かれる本文形式も入れ替える．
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

    // 一方の配列コンテナが不正でも，他方の有効な reason は失わない．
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

  // この検証の成否は TypeScript が判定するため，Vitest に加えて typecheck が必要．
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

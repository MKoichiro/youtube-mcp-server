import { describe, expect, expectTypeOf, it } from 'vitest'

import { AppError } from '#src/errors/index'
import {
  mapPlaylistManagementFailure,
  mapYoutubeApiError,
} from '#src/youtubeDataApi/mapYoutubeApiError'
import type { PlaylistManagementOperation } from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { mapPlaylistManagementFailureSuite } from '#test/cases/unit/youtubeDataApi/mapPlaylistManagementFailure'

const cases = mapPlaylistManagementFailureSuite.cases
const item = 'playlistItems.delete'
const move = 'playlistItems.update'
const playlist = 'playlists.delete'
const update = 'playlists.update'

const missingItemInfo = {
  '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
  domain: 'googleapis.com',
  reason: 'playlistItemNotFound',
}

const errors = {
  3003: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, level: 'warn' },
  3007: { name: 'YOUTUBE_QUOTA_EXCEEDED', code: 3007, level: 'warn' },
  3009: { name: 'YOUTUBE_PERMISSION_ERROR', code: 3009, level: 'error' },
  3011: { name: 'YOUTUBE_RATE_LIMITED', code: 3011, level: 'warn' },
  3305: { name: 'PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE', code: 3305, level: 'info' },
  3306: { name: 'PLAYLIST_ITEM_NOT_FOUND_AT_DELETION', code: 3306, level: 'info' },
  3307: { name: 'PLAYLIST_UPDATE_REJECTED', code: 3307, level: 'info' },
  3308: { name: 'PLAYLIST_UPDATE_CONFLICT', code: 3308, level: 'info' },
  3310: { name: 'PLAYLIST_ITEM_MOVE_REJECTED', code: 3310, level: 'info' },
} as const

/**
 * Includes upstream diagnostics in addition to the two Google reason formats.
 *
 * @param reasons - Entries for the legacy error array.
 * @param details - Details including any Google ErrorInfo entries.
 * @returns The provider response body with private fields that must stay out of public errors.
 */
const providerBody = (reasons: readonly string[], details: readonly unknown[] = []) => ({
  error: {
    message: 'private-provider-text',
    errors: reasons.map((reason) => ({ reason, message: 'private-entry-text' })),
    details,
  },
  apiKey: 'private-api-key',
  url: 'https://example.invalid/private-request-url',
})

/**
 * Checks both public entry points with an independent expected error and scope.
 *
 * @param method - Management operation rejected by YouTube.
 * @param status - HTTP status actually received.
 * @param body - Parsed error response or undefined for an unreadable rejection.
 * @param code - Expected public error code.
 * @param params - Only the diagnostics allowed to reach the public error.
 * @param scope - Whether later items may proceed.
 * @returns No value. The assertions check the public error and continuation scope.
 */
const expectRejection = (
  method: PlaylistManagementOperation['method'],
  status: number,
  body: unknown,
  code: keyof typeof errors,
  params: Record<string, unknown>,
  scope: 'item' | 'operation',
): void => {
  const direct = mapYoutubeApiError(status, body, {
    method,
    authMethod: 'oauth',
    hasPageToken: false,
  })
  const mapped = mapPlaylistManagementFailure({ kind: 'rejected', method, status, body })

  expect(mapped.scope).toBe(scope)
  for (const error of [direct, mapped.error]) {
    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject(errors[code])
    expect(error.params).toStrictEqual(params)
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private-')
    expect(JSON.stringify(error)).not.toContain('private-')
  }
}

describe('mapPlaylistManagementFailure', () => {
  it.each(
    caseRows(cases.specific, {
      unsupportedItem: {
        method: item,
        status: 400,
        reasons: ['playlistOperationUnsupported'],
        code: 3305,
        params: { reason: 'YouTube does not support this operation on the playlist' },
        scope: 'operation',
      },
      unsupportedPlaylist: {
        method: playlist,
        status: 400,
        reasons: ['playlistOperationUnsupported'],
        code: 3305,
        params: { reason: 'YouTube does not support this operation on the playlist' },
        scope: 'operation',
      },
      unsupportedUpdate: {
        method: update,
        status: 400,
        reasons: ['playlistOperationUnsupported'],
        code: 3305,
        params: { reason: 'YouTube does not support this operation on the playlist' },
        scope: 'operation',
      },
      inaccessibleItems: {
        method: item,
        status: 403,
        reasons: ['playlistItemsNotAccessible'],
        code: 3305,
        params: { reason: 'YouTube denied access to the playlist items' },
        scope: 'operation',
      },
      forbiddenUpdate: {
        method: update,
        status: 403,
        reasons: ['playlistForbidden'],
        code: 3305,
        params: { reason: 'YouTube denied this operation on the playlist' },
        scope: 'operation',
      },
      forbiddenDeletion: {
        method: playlist,
        status: 403,
        reasons: ['playlistForbidden'],
        code: 3305,
        params: { reason: 'YouTube denied this operation on the playlist' },
        scope: 'operation',
      },
      missingDuringUpdate: {
        method: update,
        status: 404,
        reasons: ['playlistNotFound'],
        code: 3305,
        params: { reason: 'YouTube could not find the playlist when the update was requested' },
        scope: 'operation',
      },
      missingDuringDeletion: {
        method: playlist,
        status: 404,
        reasons: ['playlistNotFound'],
        code: 3305,
        params: { reason: 'YouTube could not find the playlist when deletion was requested' },
        scope: 'operation',
      },
      missingItem: {
        method: item,
        status: 404,
        reasons: ['playlistItemNotFound'],
        code: 3306,
        params: {},
        scope: 'item',
      },
      title: {
        method: update,
        status: 400,
        reasons: ['playlistTitleRequired'],
        code: 3307,
        params: { reason: 'YouTube requires a playlist title' },
        scope: 'operation',
      },
      snippet: {
        method: update,
        status: 400,
        reasons: ['invalidPlaylistSnippet'],
        code: 3307,
        params: { reason: 'YouTube rejected the playlist details' },
        scope: 'operation',
      },
      conflict: {
        method: update,
        status: 412,
        reasons: [],
        code: 3308,
        params: {},
        scope: 'operation',
      },
    } as const),
  )('$name', ({ data: { method, status, reasons, code, params, scope } }) => {
    expectRejection(method, status, providerBody(reasons), code, params, scope)
  })

  it.each(
    caseRows(cases.common, {
      manualSortOnPlaylistUpdate: {
        method: update,
        status: 400,
        body: providerBody(['manualSortRequired']),
        code: 3003,
      },
      positionOnItemDeletion: {
        method: item,
        status: 400,
        body: providerBody(['invalidPlaylistItemPosition']),
        code: 3003,
      },
      missingItemOnPlaylist: {
        method: playlist,
        status: 404,
        body: providerBody(['playlistItemNotFound']),
        code: 3003,
      },
      missingItemOnUpdate: {
        method: update,
        status: 404,
        body: providerBody(['playlistItemNotFound']),
        code: 3003,
      },
      missingPlaylistOnItem: {
        method: item,
        status: 404,
        body: providerBody(['playlistNotFound']),
        code: 3003,
      },
      itemAccessOnUpdate: {
        method: update,
        status: 403,
        body: providerBody(['playlistItemsNotAccessible']),
        code: 3009,
      },
      itemAccessOnPlaylist: {
        method: playlist,
        status: 403,
        body: providerBody(['playlistItemsNotAccessible']),
        code: 3009,
      },
      playlistForbiddenOnItem: {
        method: item,
        status: 403,
        body: providerBody(['playlistForbidden']),
        code: 3009,
      },
      titleOnPlaylist: {
        method: playlist,
        status: 400,
        body: providerBody(['playlistTitleRequired']),
        code: 3003,
      },
      snippetOnItem: {
        method: item,
        status: 400,
        body: providerBody(['invalidPlaylistSnippet']),
        code: 3003,
      },
      conflictOnItem: { method: item, status: 412, body: providerBody([]), code: 3003 },
      conflictOnPlaylist: { method: playlist, status: 412, body: providerBody([]), code: 3003 },
      missingItemWrongStatus: {
        method: item,
        status: 400,
        body: providerBody(['playlistItemNotFound']),
        code: 3003,
      },
      missingPlaylistWrongStatus: {
        method: playlist,
        status: 403,
        body: providerBody(['playlistNotFound']),
        code: 3009,
      },
      forbiddenWrongStatus: {
        method: update,
        status: 404,
        body: providerBody(['playlistForbidden']),
        code: 3003,
      },
      inaccessibleWrongStatus: {
        method: item,
        status: 404,
        body: providerBody(['playlistItemsNotAccessible']),
        code: 3003,
      },
      unsupportedWrongStatus: {
        method: playlist,
        status: 403,
        body: providerBody(['playlistOperationUnsupported']),
        code: 3009,
      },
      snippetWrongStatus: {
        method: update,
        status: 404,
        body: providerBody(['invalidPlaylistSnippet']),
        code: 3003,
      },
      noReason: { method: playlist, status: 404, body: undefined, code: 3003 },
      unknownForbidden: {
        method: update,
        status: 403,
        body: providerBody(['unknownReason']),
        code: 3009,
      },
      rateStatus: {
        method: item,
        status: 429,
        body: providerBody(['playlistItemNotFound']),
        code: 3011,
      },
    } as const),
  )('$name', ({ data: { method, status, body, code } }) => {
    expectRejection(method, status, body, code, { httpStatus: status }, 'operation')
  })

  it.each(
    caseRows(cases.priority, {
      unknownWithItem: {
        method: item,
        status: 404,
        reasons: ['playlistItemNotFound', 'unknownReason'],
        code: 3003,
        params: { httpStatus: 404 },
      },
      playlistWithItem: {
        method: item,
        status: 404,
        reasons: ['playlistNotFound', 'playlistItemNotFound'],
        code: 3003,
        params: { httpStatus: 404 },
      },
      quotaBeforeTarget: {
        method: update,
        status: 403,
        reasons: ['playlistForbidden', 'quotaExceeded'],
        code: 3007,
        params: { httpStatus: 403 },
      },
      rateBeforeTarget: {
        method: item,
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'rateLimitExceeded'],
        code: 3011,
        params: { httpStatus: 403 },
      },
      quotaBeforeRate: {
        method: playlist,
        status: 403,
        reasons: ['rateLimitExceeded', 'playlistForbidden', 'quotaExceeded'],
        code: 3007,
        params: { httpStatus: 403 },
      },
      targetBeforeFields: {
        method: update,
        status: 400,
        reasons: [
          'playlistTitleRequired',
          'invalidPlaylistSnippet',
          'playlistOperationUnsupported',
        ],
        code: 3305,
        params: { reason: 'YouTube does not support this operation on the playlist' },
      },
      titleBeforeSnippet: {
        method: update,
        status: 400,
        reasons: ['invalidPlaylistSnippet', 'playlistTitleRequired'],
        code: 3307,
        params: { reason: 'YouTube requires a playlist title' },
      },
    } as const),
  )('$name', ({ data: { method, status, reasons, code, params } }) => {
    expectRejection(method, status, providerBody(reasons), code, params, 'operation')
  })

  it.each(
    caseRows(cases.reasonFormats, {
      detailsOnly: {
        body: providerBody([], [missingItemInfo]),
        code: 3306,
        scope: 'item',
        params: {},
      },
      duplicate: {
        body: providerBody(['playlistItemNotFound', 'playlistItemNotFound'], [missingItemInfo]),
        code: 3306,
        scope: 'item',
        params: {},
      },
      otherReasonInDetails: {
        body: providerBody(
          ['playlistItemNotFound'],
          [{ ...missingItemInfo, reason: 'private-other-reason' }],
        ),
        code: 3003,
        scope: 'operation',
        params: { httpStatus: 404 },
      },
      wrongType: {
        body: providerBody([], [{ ...missingItemInfo, '@type': 'example.invalid/Other' }]),
        code: 3003,
        scope: 'operation',
        params: { httpStatus: 404 },
      },
      wrongDomain: {
        body: providerBody([], [{ ...missingItemInfo, domain: 'example.invalid' }]),
        code: 3003,
        scope: 'operation',
        params: { httpStatus: 404 },
      },
      ignoredUntrustedDetails: {
        body: providerBody(
          ['playlistItemNotFound'],
          [{ ...missingItemInfo, domain: 'example.invalid', reason: 'private-other-reason' }],
        ),
        code: 3306,
        scope: 'item',
        params: {},
      },
    } as const),
  )('$name', ({ data: { body, code, scope, params } }) => {
    expectRejection(item, 404, body, code, params, scope)
  })

  it.each(
    caseRows(cases.unconfirmed, {
      item: { method: item, target: 'the target playlist' },
      playlist: { method: playlist, target: 'your playlists' },
      update: { method: update, target: 'the target playlist' },
    } as const),
  )('$name', ({ data: { method, target } }) => {
    const { error, scope } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method })

    expect(scope).toBe('operation')
    expect(error).toMatchObject({ name: 'PLAYLIST_WRITE_UNCONFIRMED', code: 3304, level: 'warn' })
    expect(error.params).toStrictEqual({ target })
    expect(error.message).toBe(
      `The write may have taken effect. Check ${target} on YouTube before deciding whether to try again.`,
    )
    expect(error).not.toHaveProperty('cause')
  })

  it.each(
    caseRows(cases.move, {
      manual: {
        status: 400,
        body: providerBody(['manualSortRequired']),
        code: 3310,
        params: { reason: 'manualSortRequired' },
      },
      position: {
        status: 400,
        body: providerBody(['invalidPlaylistItemPosition']),
        code: 3310,
        params: { reason: 'invalidPlaylistItemPosition' },
      },
      item: {
        status: 404,
        body: providerBody(['playlistItemNotFound']),
        code: 3310,
        params: { reason: 'playlistItemNotFound' },
      },
      errorInfo: {
        status: 404,
        body: providerBody([], [missingItemInfo]),
        code: 3310,
        params: { reason: 'playlistItemNotFound' },
      },
      untrusted: {
        status: 404,
        body: providerBody([], [{ ...missingItemInfo, domain: 'example.invalid' }]),
        code: 3003,
        params: { httpStatus: 404 },
      },
      access: {
        status: 403,
        body: providerBody(['playlistItemsNotAccessible']),
        code: 3305,
        params: { reason: 'YouTube denied access to the playlist items' },
      },
      unsupported: {
        status: 400,
        body: providerBody(['manualSortRequired', 'playlistOperationUnsupported']),
        code: 3305,
        params: { reason: 'YouTube does not support this operation on the playlist' },
      },
      orderBeforePosition: {
        status: 400,
        body: providerBody(['invalidPlaylistItemPosition', 'manualSortRequired']),
        code: 3310,
        params: { reason: 'manualSortRequired' },
      },
      quota: {
        status: 403,
        body: providerBody(['playlistItemsNotAccessible', 'quotaExceeded']),
        code: 3007,
        params: { httpStatus: 403 },
      },
      rate: {
        status: 403,
        body: providerBody(['playlistItemsNotAccessible', 'rateLimitExceeded']),
        code: 3011,
        params: { httpStatus: 403 },
      },
      wrongOrderStatus: {
        status: 403,
        body: providerBody(['manualSortRequired']),
        code: 3009,
        params: { httpStatus: 403 },
      },
      wrongPositionStatus: {
        status: 404,
        body: providerBody(['invalidPlaylistItemPosition']),
        code: 3003,
        params: { httpStatus: 404 },
      },
      wrongItemStatus: {
        status: 400,
        body: providerBody(['playlistItemNotFound']),
        code: 3003,
        params: { httpStatus: 400 },
      },
      playlistMissing: {
        status: 404,
        body: providerBody(['playlistNotFound']),
        code: 3003,
        params: { httpStatus: 404 },
      },
      conflict: {
        status: 412,
        body: providerBody([]),
        code: 3003,
        params: { httpStatus: 412 },
      },
      unreadable: {
        status: 400,
        body: undefined,
        code: 3003,
        params: { httpStatus: 400 },
      },
      unknown: {
        status: 400,
        body: providerBody(['private-provider-reason']),
        code: 3003,
        params: { httpStatus: 400 },
      },
    } as const),
  )('$name', ({ data: { status, body, code, params } }) => {
    expectRejection(move, status, body, code, params, 'operation')
  })

  it(caseTitle(cases.unconfirmedMove), () => {
    const { error, scope } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method: move })

    expect(scope).toBe('operation')
    expect(error).toMatchObject({ name: 'PLAYLIST_WRITE_UNCONFIRMED', code: 3304, level: 'warn' })
    expect(error.params).toStrictEqual({ target: 'the moved playlist item' })
    expect(error.message).toBe(
      'The move may have taken effect. Use list-playlist-items to check the current position of the same playlistItemId before deciding whether to try again.',
    )
    expect(error).not.toHaveProperty('cause')
  })

  it(caseTitle(cases.serverFailure), () => {
    const body = providerBody(['playlistForbidden', 'rateLimitExceeded', 'quotaExceeded'])
    const error = mapYoutubeApiError(503, body, {
      method: update,
      authMethod: 'oauth',
      hasPageToken: false,
    })

    expect(error).toMatchObject({ name: 'YOUTUBE_API_ERROR', code: 3010, level: 'warn' })
    expect(error.params).toStrictEqual({ httpStatus: 503 })
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private-')
  })

  it(caseTitle(cases.failureTypes), () => {
    type Failure = Parameters<typeof mapPlaylistManagementFailure>[0]
    type Context = NonNullable<Parameters<typeof mapYoutubeApiError>[2]>
    type Method =
      'playlistItems.delete' | 'playlistItems.update' | 'playlists.delete' | 'playlists.update'
    type ManagementContext = Extract<Context, { readonly method: Method }>

    expectTypeOf<Failure['kind']>().toEqualTypeOf<'rejected' | 'unconfirmed'>()
    expectTypeOf<Failure['method']>().toEqualTypeOf<Method>()
    expectTypeOf<ManagementContext>().toEqualTypeOf<{
      readonly method: Method
      readonly authMethod: 'oauth'
      readonly hasPageToken: false
    }>()
  })
})

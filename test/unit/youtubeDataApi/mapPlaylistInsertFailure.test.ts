import { describe, expect, it } from 'vitest'

import { AppError } from '#src/errors/index'
import { mapPlaylistInsertFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import type { PlaylistInsertRequest } from '#src/youtubeDataApi/playlists/sendPlaylistInsert'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { mapPlaylistInsertFailureSuite } from '#test/cases/unit/youtubeDataApi/mapPlaylistInsertFailure'

const cases = mapPlaylistInsertFailureSuite.cases
const creation = 'playlists.insert'
const addition = 'playlistItems.insert'

/**
 * Map a refused write carrying private diagnostics and verify the public error boundary.
 *
 * @param method - Insert method that received the response.
 * @param status - Actual HTTP status of the response.
 * @param reasons - YouTube error reasons in the legacy error array.
 * @returns The classified error and scope for assertions specific to each scenario.
 */
const rejection = (
  method: PlaylistInsertRequest['method'],
  status: number,
  ...reasons: string[]
) => {
  const body = {
    error: { message: 'private response data', errors: reasons.map((reason) => ({ reason })) },
  }
  const result = mapPlaylistInsertFailure({ kind: 'rejected', method, status, body })
  expect(result.error).toBeInstanceOf(AppError)
  expect(result.error.message).not.toContain(body.error.message)
  expect(Object.hasOwn(result.error, 'cause')).toBe(false)
  return result
}

describe('mapPlaylistInsertFailure', () => {
  it.each(
    caseRows(cases.creation, {
      limit: { reason: 'maxPlaylistExceeded', detail: 'channel playlist limit reached' },
      title: { reason: 'playlistTitleRequired', detail: 'title required' },
      snippet: { reason: 'invalidPlaylistSnippet', detail: 'invalid playlist details' },
    }),
  )('$name', ({ data: { reason, detail } }) => {
    const { error, scope } = rejection(creation, 400, reason)
    expect(scope).toBe('operation')
    expect(error).toMatchObject({ name: 'PLAYLIST_CREATION_REJECTED', code: 3303, level: 'info' })
    expect(error.params).toStrictEqual({ reason: detail })
    expect(error.message).toContain(detail)
  })

  it.each(
    caseRows(cases.target, {
      full: { status: 403, reasons: ['playlistContainsMaximumNumberOfVideos'] },
      access: { status: 403, reasons: ['playlistItemsNotAccessible'] },
      missing: { status: 404, reasons: ['playlistNotFound'] },
      unsupported: { status: 400, reasons: ['playlistOperationUnsupported'] },
      mixed: { status: 404, reasons: ['videoNotFound', 'playlistNotFound'] },
    }),
  )('$name', ({ data: { status, reasons } }) => {
    const { error, scope } = rejection(addition, status, ...reasons)
    expect(scope).toBe('operation')
    expect(error).toMatchObject({ name: 'PLAYLIST_TARGET_UNAVAILABLE', code: 3302, level: 'info' })
    expect(error.params).toStrictEqual({})
  })

  it.each(
    caseRows(cases.video, {
      missing: { status: 404, reason: 'videoNotFound', detail: 'video not found' },
      duplicate: {
        status: 409,
        reason: 'videoAlreadyInPlaylist',
        detail: 'already in this playlist',
      },
      series: {
        status: 400,
        reason: 'videoAlreadyInAnotherSeriesPlaylist',
        detail: 'already in another series playlist',
      },
    }),
  )('$name', ({ data: { status, reason, detail } }) => {
    const { error, scope } = rejection(addition, status, reason)
    expect(scope).toBe('video')
    expect(error).toMatchObject({ name: 'PLAYLIST_VIDEO_REJECTED', code: 3301, level: 'info' })
    expect(error.params).toStrictEqual({ reason: detail })
    expect(error.message).toContain(detail)
  })

  it.each(
    caseRows(cases.common, {
      quota: {
        method: addition,
        status: 403,
        reasons: ['playlistContainsMaximumNumberOfVideos', 'quotaExceeded'],
        code: 3007,
      },
      rate: {
        method: addition,
        status: 403,
        reasons: ['playlistItemsNotAccessible', 'rateLimitExceeded'],
        code: 3011,
      },
      tooManyRequests: { method: creation, status: 429, reasons: [], code: 3011 },
      unauthorized: { method: addition, status: 401, reasons: [], code: 3003 },
      forbidden: { method: creation, status: 403, reasons: ['unknownReason'], code: 3009 },
      wrongStatus: { method: addition, status: 400, reasons: ['videoNotFound'], code: 3003 },
      mixed: {
        method: addition,
        status: 404,
        reasons: ['videoNotFound', 'unknownReason'],
        code: 3003,
      },
      wrongMethod: { method: creation, status: 404, reasons: ['videoNotFound'], code: 3003 },
      creationReasonOnAddition: {
        method: addition,
        status: 400,
        reasons: ['invalidPlaylistSnippet'],
        code: 3003,
      },
      targetWrongStatus: {
        method: addition,
        status: 400,
        reasons: ['playlistNotFound'],
        code: 3003,
      },
      createWrongStatus: {
        method: creation,
        status: 404,
        reasons: ['playlistTitleRequired'],
        code: 3003,
      },
    } as const),
  )('$name', ({ data: { method, status, reasons, code } }) => {
    const { error, scope } = rejection(method, status, ...reasons)
    expect(scope).toBe('operation')
    expect(error.code).toBe(code)
    expect(error.params).toStrictEqual({ httpStatus: status })
  })

  it(caseTitle(cases.formats), () => {
    const info = {
      '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
      domain: 'googleapis.com',
      reason: 'videoNotFound',
    }
    const legacy = [{ reason: 'videoNotFound' }]
    for (const error of [
      { errors: legacy },
      { details: [info] },
      { errors: legacy, details: [info] },
    ]) {
      const result = mapPlaylistInsertFailure({
        kind: 'rejected',
        method: addition,
        status: 404,
        body: { error },
      })
      expect(result).toMatchObject({ scope: 'video', error: { code: 3301 } })
    }
    const result = mapPlaylistInsertFailure({
      kind: 'rejected',
      method: addition,
      status: 404,
      body: { error: { details: [{ ...info, domain: 'example.com' }] } },
    })
    expect(result).toMatchObject({ scope: 'operation', error: { code: 3003 } })
  })

  it.each(
    caseRows(cases.unconfirmed, {
      creation: { method: creation, target: 'your playlists' },
      addition: { method: addition, target: 'the target playlist' },
    } as const),
  )('$name', ({ data: { method, target } }) => {
    const { error, scope } = mapPlaylistInsertFailure({ kind: 'unconfirmed', method })
    expect(scope).toBe('operation')
    expect(error).toMatchObject({ name: 'PLAYLIST_WRITE_UNCONFIRMED', code: 3304, level: 'warn' })
    expect(error.params).toStrictEqual({ target })
    expect(error.message).toBe(
      `The write may have taken effect. Check ${target} on YouTube before deciding whether to try again.`,
    )
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.notExecuted), () => {
    const original = new AppError('AUTH_STORE_LOCKED')
    const result = mapPlaylistInsertFailure({ kind: 'notExecuted', error: original })
    expect(result.scope).toBe('operation')
    expect(result.error).toBe(original)
  })
})

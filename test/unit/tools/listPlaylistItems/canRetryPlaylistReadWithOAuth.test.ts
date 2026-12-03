import { describe, expect, it } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { canRetryPlaylistReadWithOAuth } from '#src/tools/listPlaylistItems/canRetryPlaylistReadWithOAuth'
import { caseRows } from '#test/cases/helpers'
import { canRetryPlaylistReadWithOAuthSuite } from '#test/cases/unit/tools/listPlaylistItems/canRetryPlaylistReadWithOAuth'

const cases = canRetryPlaylistReadWithOAuthSuite.cases

describe('canRetryPlaylistReadWithOAuth', () => {
  it.each(
    caseRows(cases.eligible, {
      denied: new AppError(EN.PLAYLIST_UNAVAILABLE, {
        params: { httpStatus: 403, reason: 'access-denied' },
      }),
      missing: new AppError(EN.PLAYLIST_UNAVAILABLE, {
        params: { httpStatus: 404, reason: 'not-found' },
      }),
    }),
  )('$name', ({ data }) => {
    expect(canRetryPlaylistReadWithOAuth(data)).toBe(true)
  })

  it.each(
    caseRows(cases.ineligible, {
      unsupported: new AppError(EN.PLAYLIST_UNAVAILABLE, {
        params: { httpStatus: 403, reason: 'unsupported' },
      }),
      invalidKey: new AppError(EN.YOUTUBE_AUTH_ERROR, { params: { httpStatus: 401 } }),
      forbidden: new AppError(EN.YOUTUBE_PERMISSION_ERROR, { params: { httpStatus: 403 } }),
      quota: new AppError(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } }),
      network: new AppError(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', ({ data }) => {
    expect(canRetryPlaylistReadWithOAuth(data)).toBe(false)
  })
})

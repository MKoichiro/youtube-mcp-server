import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { findPlaylistItemIdsInPlaylist } from '#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { caseTitle } from '#test/cases/helpers'
import { findPlaylistItemIdsInPlaylistSuite } from '#test/cases/integration/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = findPlaylistItemIdsInPlaylistSuite.cases
const itemIds = Array.from({ length: 51 }, (_, index) => `item-${index + 1}`)
const firstBatch = itemIds.slice(0, 50)
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })

/**
 * Check the method, endpoint and OAuth header of every request.
 *
 * @returns Item IDs and the optional page token in request order.
 */
const requestedPages = () =>
  send.mock.calls.map(([url, options]) => {
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.pathname).toBe('/youtube/v3/playlistItems')
    expect(options?.method).toBe('GET')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer selected-channel-token')
    return { ids: target.searchParams.getAll('id'), token: target.searchParams.get('pageToken') }
  })

beforeEach(() => {
  send.mockReset()
})

describe('findPlaylistItemIdsInPlaylist', () => {
  it(caseTitle(cases.completeBatches), async () => {
    send
      .mockResolvedValueOnce(
        Response.json({
          items: [
            { id: 'item-1', snippet: { playlistId: 'PL_target' } },
            { id: 'item-2', snippet: { playlistId: 'PL_other' } },
          ],
          nextPageToken: 'more',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [{ id: 'item-50', snippet: { playlistId: 'PL_target' } }],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [{ id: 'item-51', snippet: { playlistId: 'PL_target' } }],
        }),
      )

    const result = await findPlaylistItemIdsInPlaylist(
      'PL_target',
      new Set(itemIds),
      client,
      new AbortController().signal,
    )

    expect(result).toStrictEqual(success(new Set(['item-1', 'item-50', 'item-51'])))
    expect(requestedPages()).toStrictEqual([
      { ids: firstBatch, token: null },
      { ids: firstBatch, token: 'more' },
      { ids: ['item-51'], token: null },
    ])
  })

  it(caseTitle(cases.failedBatch), async () => {
    send
      .mockResolvedValueOnce(
        Response.json({
          items: [{ id: 'item-1', snippet: { playlistId: 'PL_target' } }],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 }),
      )

    const result = await findPlaylistItemIdsInPlaylist(
      'PL_target',
      new Set(itemIds),
      client,
      new AbortController().signal,
    )

    expect(expectFailureResult(result)).toMatchObject({
      name: EN.YOUTUBE_QUOTA_EXCEEDED,
      code: 3007,
    })
    expect(result).not.toHaveProperty('data')
    expect(requestedPages()).toStrictEqual([
      { ids: firstBatch, token: null },
      { ids: ['item-51'], token: null },
    ])
  })
})

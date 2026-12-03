import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchPlaylistItemMembershipPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage'
import { caseTitle } from '#test/cases/helpers'
import { fetchPlaylistItemMembershipPageSuite } from '#test/cases/integration/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchPlaylistItemMembershipPageSuite.cases
const itemIds = ['item.C_12-xy', 'item+/B='] as const
const pageToken = 'next+/page='
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const client = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })

beforeEach(() => {
  send.mockReset()
})

describe('fetchPlaylistItemMembershipPage', () => {
  it(caseTitle(cases.request), async () => {
    const page = {
      items: [
        { id: itemIds[1], snippet: { playlistId: 'PL_other' } },
        { id: itemIds[0], snippet: { playlistId: 'PL_target' } },
      ],
      nextPageToken: pageToken,
    }
    send.mockResolvedValueOnce(Response.json(page))

    const result = await fetchPlaylistItemMembershipPage(
      itemIds,
      undefined,
      client,
      new AbortController().signal,
    )

    expect(result).toStrictEqual(success(page))
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.origin).toBe('https://youtube.googleapis.com')
    expect(target.pathname).toBe('/youtube/v3/playlistItems')
    expect(target.searchParams.getAll('id')).toStrictEqual(itemIds)
    target.searchParams.delete('id')
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
      part: 'snippet',
      maxResults: '50',
      fields: 'nextPageToken,items(id,snippet/playlistId)',
    })
    expect(options?.method).toBe('GET')
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it(caseTitle(cases.rejectedToken), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'invalidPageToken' }] } }, { status: 400 }),
    )

    const result = await fetchPlaylistItemMembershipPage(
      itemIds,
      pageToken,
      client,
      new AbortController().signal,
    )

    expect(expectFailureResult(result)).toMatchObject({
      name: EN.YOUTUBE_RESPONSE_INVALID,
      code: 3006,
    })
    expect(send).toHaveBeenCalledTimes(1)
    const [url] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.searchParams.getAll('id')).toStrictEqual(itemIds)
    expect(target.searchParams.getAll('pageToken')).toStrictEqual([pageToken])
  })
})

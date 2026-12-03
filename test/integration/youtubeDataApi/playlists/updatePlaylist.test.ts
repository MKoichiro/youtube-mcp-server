import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import type { PlaylistUpdateBody } from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { updatePlaylist } from '#src/youtubeDataApi/playlists/updatePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updatePlaylistSuite } from '#test/cases/integration/youtubeDataApi/playlists/updatePlaylist'

const cases = updatePlaylistSuite.cases
const id = 'PL_study-1'
const etag = '"resource-tag"'
const snippet = { title: ' Study ', description: ' First\nSecond ', defaultLanguage: 'ja' }
const original = { id, etag, snippet }
const rename = { title: ' Exam ' }
const renamed = { id, snippet: { ...snippet, ...rename } }
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
// Keep the headers as sent, before Gaxios redacts credentials on transport errors.
auth.transporter.defaults.fetchImplementation = (url, options) =>
  send(url, { ...options, headers: new Headers(options?.headers) })
const channel: ActiveChannelClient = {
  channelId: 'channel-A',
  youtubeClient: youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE }),
  confirmStillActive: () => Promise.resolve(success(undefined)),
}

beforeEach(() => {
  send.mockReset()
})

/**
 * Checks the serialized update and that the SDK made no further request.
 *
 * @param expected - Exact JSON resource expected on the wire.
 * @returns No value.
 */
const expectSingleUpdate = (expected: PlaylistUpdateBody): void => {
  expect(send).toHaveBeenCalledTimes(1)
  const [url, options] = send.mock.calls[0]!
  const target = new URL(url instanceof Request ? url.url : url)
  expect(target.origin).toBe('https://youtube.googleapis.com')
  expect(target.pathname).toBe('/youtube/v3/playlists')
  expect([...target.searchParams]).toStrictEqual(
    (expected.status ? ['snippet', 'status'] : ['snippet']).map((part) => ['part', part]),
  )
  expect(options?.method).toBe('PUT')
  expect(options?.redirect).toBe('error')
  const headers = new Headers(options?.headers)
  expect(headers.get('authorization')).toBe('Bearer example-token')
  expect(headers.get('if-match')).toBe(etag)
  const body = options?.body
  expect(typeof body).toBe('string')
  expect(typeof body === 'string' && JSON.parse(body)).toStrictEqual(expected)
}

describe('updatePlaylist', () => {
  it.each(
    caseRows(cases.write, {
      rename: { current: original, edits: rename, expected: renamed, returned: renamed },
      clear: {
        current: original,
        edits: { description: '' },
        expected: { id, snippet: { ...snippet, description: '' } },
        returned: { id, snippet: { title: snippet.title, defaultLanguage: 'ja' } },
      },
      visibility: {
        current: { ...original, status: { podcastStatus: 'enabled' } },
        edits: { privacyStatus: 'unlisted' },
        expected: { id, snippet, status: { privacyStatus: 'unlisted', podcastStatus: 'enabled' } },
        returned: { id, snippet, status: { privacyStatus: 'unlisted', podcastStatus: 'enabled' } },
      },
      missing: {
        current: { id, etag, snippet: { title: 'Course' }, status: {} },
        edits: { title: 'Later', privacyStatus: 'private' },
        expected: { id, snippet: { title: 'Later' }, status: { privacyStatus: 'private' } },
        returned: { id, snippet: { title: 'Later' }, status: { privacyStatus: 'private' } },
      },
    } as const),
  )('$name', async ({ data: { current, edits, expected, returned } }) => {
    send.mockResolvedValueOnce(Response.json(returned))

    expect(
      await updatePlaylist(current, edits, channel, new AbortController().signal),
    ).toStrictEqual({
      status: 'updated',
    })
    expectSingleUpdate(expected)
  })

  it.each(
    caseRows(cases.rejection, {
      stale: { status: 412, reason: 'conditionNotMet', code: 3308 },
      details: { status: 400, reason: 'invalidPlaylistSnippet', code: 3307 },
      title: { status: 400, reason: 'playlistTitleRequired', code: 3307 },
      quota: { status: 403, reason: 'quotaExceeded', code: 3007 },
    }),
  )('$name', async ({ data: { status, reason, code } }) => {
    send.mockResolvedValueOnce(Response.json({ error: { errors: [{ reason }] } }, { status }))

    expect(
      await updatePlaylist(original, rename, channel, new AbortController().signal),
    ).toMatchObject({
      status: 'failed',
      error: { code },
    })
    expectSingleUpdate(renamed)
  })

  it.each(
    caseRows(cases.unconfirmed, {
      differentId: Response.json({ ...renamed, id: 'PL_other' }),
      differentDescription: Response.json({
        id,
        snippet: { ...renamed.snippet, description: 'Other' },
      }),
      noContent: new Response(null, { status: 204 }),
      invalidJson: new Response('{', { status: 200 }),
      server: new Response(null, { status: 503 }),
    }),
  )('$name', async ({ data: response }) => {
    send.mockResolvedValueOnce(response)

    expect(
      await updatePlaylist(original, rename, channel, new AbortController().signal),
    ).toMatchObject({
      status: 'unconfirmed',
      error: { code: 3304 },
    })
    expectSingleUpdate(renamed)
  })

  it(caseTitle(cases.disconnect), async () => {
    send.mockRejectedValueOnce(new Error('Connection closed'))

    expect(
      await updatePlaylist(original, rename, channel, new AbortController().signal),
    ).toMatchObject({
      status: 'unconfirmed',
      error: { code: 3304 },
    })
    expectSingleUpdate(renamed)
  })
})

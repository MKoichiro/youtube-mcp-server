import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchPlaylistForUpdate } from '#src/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistForUpdateSuite } from '#test/cases/integration/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchPlaylistForUpdateSuite.cases
const playlistId = 'PL_study-1'
const snippet = { title: ' Study ', description: '', defaultLanguage: 'ja' }
const localizations = {
  ja: { title: snippet.title, description: snippet.description },
  en: { title: ' English title ', description: '' },
  fr: { title: 'French title' },
}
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

describe('fetchPlaylistForUpdate', () => {
  it.each(
    caseRows(cases.request, {
      snippet: {
        includeStatus: false,
        parts: ['snippet', 'localizations'],
        fields: 'items(id,etag,snippet(title,description,defaultLanguage),localizations)',
        returned: { localizations },
        expected: { localizations },
      },
      visibilityOnly: {
        includeStatus: true,
        parts: ['snippet', 'localizations', 'status'],
        fields:
          'items(id,etag,snippet(title,description,defaultLanguage),localizations,status(privacyStatus,podcastStatus))',
        returned: { status: { privacyStatus: 'private' } },
        expected: { status: {} },
      },
      podcast: {
        includeStatus: true,
        parts: ['snippet', 'localizations', 'status'],
        fields:
          'items(id,etag,snippet(title,description,defaultLanguage),localizations,status(privacyStatus,podcastStatus))',
        returned: { localizations, status: { privacyStatus: 'private', podcastStatus: 'enabled' } },
        expected: { localizations, status: { podcastStatus: 'enabled' } },
      },
    }),
  )('$name', async ({ data: { includeStatus, parts, fields, returned, expected } }) => {
    send.mockResolvedValueOnce(
      Response.json({
        etag: 'list-version',
        items: [{ id: playlistId, etag: 'item-version', snippet, ...returned }],
      }),
    )

    const result = await fetchPlaylistForUpdate(
      playlistId,
      includeStatus,
      client,
      new AbortController().signal,
    )

    expect(result).toStrictEqual(
      success({ id: playlistId, etag: '"item-version"', snippet, ...expected }),
    )
    expect(send).toHaveBeenCalledTimes(1)
    const [url, options] = send.mock.calls[0]!
    const target = new URL(url instanceof Request ? url.url : url)
    expect(target.origin).toBe('https://youtube.googleapis.com')
    expect(target.pathname).toBe('/youtube/v3/playlists')
    expect(target.searchParams.getAll('part')).toStrictEqual(parts)
    target.searchParams.delete('part')
    expect([...target.searchParams].sort()).toStrictEqual([
      ['fields', fields],
      ['id', playlistId],
    ])
    expect(options?.method).toBe('GET')
    expect(options?.body == null).toBe(true)
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer example-token')
  })

  it.each(
    caseRows(cases.responseFailure, {
      empty: {
        status: 200,
        body: '{"items":[]}',
        name: EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE,
        code: 3305,
      },
      notFound: {
        status: 404,
        body: '{"error":{"errors":[{"reason":"playlistNotFound"}]}}',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
      },
      malformed: { status: 200, body: '{', name: EN.YOUTUBE_BODY_ERROR, code: 3004 },
      invalidTranslation: {
        status: 200,
        body: JSON.stringify({
          items: [
            {
              id: playlistId,
              etag: 'item-version',
              snippet,
              localizations: { ...localizations, fr: { title: 'French title', description: null } },
            },
          ],
        }),
        name: EN.YOUTUBE_RESPONSE_INVALID,
        code: 3006,
      },
      quota: {
        status: 403,
        body: '{"error":{"errors":[{"reason":"quotaExceeded"}]}}',
        name: EN.YOUTUBE_QUOTA_EXCEEDED,
        code: 3007,
      },
    }),
  )('$name', async ({ data: { status, body, name, code } }) => {
    send.mockResolvedValueOnce(new Response(body, { status }))

    const result = await fetchPlaylistForUpdate(
      playlistId,
      false,
      client,
      new AbortController().signal,
    )

    expect(expectFailureResult(result)).toMatchObject({ name, code })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cancelDuringLookup), async () => {
    const controller = new AbortController()
    const reason = new Error('Lookup cancelled')
    send.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(Response.json({ items: [] }))
    })

    await expect(fetchPlaylistForUpdate(playlistId, false, client, controller.signal)).rejects.toBe(
      reason,
    )
    expect(send).toHaveBeenCalledTimes(1)
  })
})

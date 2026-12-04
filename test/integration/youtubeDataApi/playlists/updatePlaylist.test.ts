import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import type { PlaylistUpdateBody } from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { updatePlaylist } from '#src/youtubeDataApi/playlists/updatePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updatePlaylistSuite } from '#test/cases/integration/youtubeDataApi/playlists/updatePlaylist'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = updatePlaylistSuite.cases
const id = 'PL_study-1'
const etag = '"resource-tag"'
const snippet = { title: ' Study ', description: ' First\nSecond ', defaultLanguage: 'ja' }
const original = { id, etag, snippet }
const rename = { title: ' Exam ' }
const renamed = { id, snippet: { ...snippet, ...rename } }
const english = { title: 'English title', description: 'English notes' }
const french = { title: 'French title' }
const translations = { en: english, fr: french }
const translated = {
  ...original,
  localizations: {
    ja: { title: snippet.title, description: snippet.description },
    ...translations,
  },
}
const renamedWithTranslations = { ...renamed, localizations: translations }
const clearedEnglish = {
  id,
  snippet,
  localizations: { ...translations, en: { ...english, description: '' } },
}
const relabeled = {
  id,
  snippet: { ...snippet, defaultLanguage: 'de' },
  localizations: translations,
}
const swapped = {
  id,
  snippet: { ...english, defaultLanguage: 'en' },
  localizations: { ja: { title: snippet.title, description: 'Updated notes' }, fr: french },
}
const frenchOriginal = {
  id,
  snippet: { ...french, defaultLanguage: 'fr' },
  localizations: { en: english, ja: { title: snippet.title, description: snippet.description } },
}
const frenchWithEmptyDescription = { ...french, description: '' }
const returnedFrenchOriginal = {
  ...frenchOriginal,
  snippet: { ...frenchOriginal.snippet, description: '' },
  localizations: { ...frenchOriginal.localizations, fr: frenchWithEmptyDescription },
}
const added = { id, snippet, localizations: { fr: french } }
const visibilityWithTranslations = {
  id,
  snippet,
  localizations: translations,
  status: { privacyStatus: 'unlisted', podcastStatus: 'enabled' },
} as const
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
 * @param rootUrl - SDK endpoint used by the test.
 * @returns No value.
 */
const expectSingleUpdate = (
  expected: PlaylistUpdateBody,
  rootUrl = 'https://youtube.googleapis.com/',
): void => {
  expect(send).toHaveBeenCalledTimes(1)
  const [url, options] = send.mock.calls[0]!
  const target = new URL(url instanceof Request ? url.url : url)
  expect(target.origin).toBe(new URL(rootUrl).origin)
  expect(target.pathname).toBe('/youtube/v3/playlists')
  const parts = ['snippet']
  if (expected.localizations !== undefined) {
    parts.push('localizations')
  }
  if (expected.status !== undefined) {
    parts.push('status')
  }
  expect([...target.searchParams]).toStrictEqual(parts.map((part) => ['part', part]))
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
      renameWithTranslations: {
        current: translated,
        edits: rename,
        expected: renamedWithTranslations,
        returned: renamedWithTranslations,
      },
      clearTranslation: {
        current: translated,
        edits: { targetLanguage: 'EN', description: '' },
        expected: clearedEnglish,
        returned: { id, snippet, localizations: { en: { title: english.title }, fr: french } },
      },
      firstTranslation: {
        current: { id, etag, snippet: { title: snippet.title, description: snippet.description } },
        edits: { originalLanguage: 'ja', targetLanguage: 'fr', title: french.title },
        expected: added,
        returned: added,
      },
      relabelOriginal: {
        current: translated,
        edits: { originalLanguage: 'de' },
        expected: relabeled,
        returned: relabeled,
      },
      swapOriginal: {
        current: translated,
        edits: { originalLanguage: 'EN', targetLanguage: 'ja', description: 'Updated notes' },
        expected: swapped,
        returned: swapped,
      },
      promoteWithoutDescription: {
        current: translated,
        edits: { originalLanguage: 'FR' },
        expected: frenchOriginal,
        returned: returnedFrenchOriginal,
      },
      restoreWithoutDescription: {
        current: { etag, ...returnedFrenchOriginal },
        edits: { originalLanguage: 'ja' },
        expected: { id, snippet, localizations: { en: english, fr: frenchWithEmptyDescription } },
        returned: { id, snippet, localizations: translations },
      },
      translatedVisibility: {
        current: { ...translated, status: { podcastStatus: 'enabled' } },
        edits: { privacyStatus: 'unlisted' },
        expected: visibilityWithTranslations,
        returned: visibilityWithTranslations,
      },
    } as const),
  )('$name', async ({ data: { current, edits, expected, returned } }) => {
    const received: { body: string; ifMatch: string | undefined }[] = []
    const server = await createYoutubeHttpServer((request, response) => {
      request.setEncoding('utf8')
      let body = ''
      request.on('data', (chunk: string) => {
        body += chunk
      })
      request.once('end', () => {
        received.push({ body, ifMatch: request.headers['if-match'] })
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify(returned))
      })
    })
    onTestFinished(server.close)
    send.mockImplementation(fetch)
    const localChannel = {
      ...channel,
      youtubeClient: youtube({
        version: 'v3',
        auth,
        rootUrl: server.rootUrl,
        universeDomain: DEFAULT_UNIVERSE,
      }),
    }

    expect(
      await updatePlaylist(current, edits, localChannel, new AbortController().signal),
    ).toStrictEqual({
      status: 'updated',
    })
    expectSingleUpdate(expected, server.rootUrl)
    expect(received).toHaveLength(1)
    expect(received[0]!.ifMatch).toBe(etag)
    expect(JSON.parse(received[0]!.body)).toStrictEqual(expected)
  })

  it.each(
    caseRows(cases.notSent, {
      newTranslationNeedsTitle: {
        current: translated,
        edits: { targetLanguage: 'de', description: 'New notes' },
        code: 3309,
      },
      ambiguousTranslation: {
        current: { ...translated, localizations: { ...translations, EN: { title: 'Other' } } },
        edits: { targetLanguage: 'en', title: 'Revised title' },
        code: 3006,
      },
    } as const),
  )('$name', async ({ data: { current, edits, code } }) => {
    const result = await updatePlaylist(current, edits, channel, new AbortController().signal)

    expect(result).toMatchObject({ status: 'notExecuted', error: { code } })
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.relabelWithNewTranslation), async () => {
    const current = { id, etag, snippet: { title: snippet.title, defaultLanguage: 'ja' } }
    const edits = { originalLanguage: 'de', targetLanguage: 'ja', title: 'Japanese title' }
    const expected = {
      id,
      snippet: { title: snippet.title, defaultLanguage: 'de' },
      localizations: { ja: { title: edits.title } },
    }
    send.mockResolvedValueOnce(
      Response.json({ ...expected, snippet: { ...expected.snippet, description: '' } }),
    )

    const result = await updatePlaylist(current, edits, channel, new AbortController().signal)

    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expectSingleUpdate(expected)
  })

  it(caseTitle(cases.lostTranslation), async () => {
    send.mockResolvedValueOnce(Response.json({ id, snippet, localizations: { fr: french } }))

    const result = await updatePlaylist(
      translated,
      { targetLanguage: 'en', description: '' },
      channel,
      new AbortController().signal,
    )

    expect(result).toMatchObject({ status: 'unconfirmed', error: { code: 3304 } })
    expectSingleUpdate(clearedEnglish)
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

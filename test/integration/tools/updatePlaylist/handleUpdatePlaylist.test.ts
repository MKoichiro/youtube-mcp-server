import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { createToolRunner } from '#src/tools/runTool'
import { handleUpdatePlaylist } from '#src/tools/updatePlaylist/handleUpdatePlaylist'
import type { UpdatePlaylistInput } from '#src/tools/updatePlaylist/schema/inputSchema'
import { updatePlaylistOutputSchema } from '#src/tools/updatePlaylist/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleUpdatePlaylistSuite } from '#test/cases/integration/tools/updatePlaylist/handleUpdatePlaylist'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleUpdatePlaylistSuite.cases
const id = 'PLstudy'
const playlistUrl = 'https://www.youtube.com/playlist?list=PLstudy'
const rename = { playlist: playlistUrl, title: ' Updated ' }
const snippet = { title: 'Original', description: ' Notes\n', defaultLanguage: 'ja' }
const status = { privacyStatus: 'private', podcastStatus: 'enabled' }
const original = { id, etag: 'resource-tag', snippet, status }

const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
const send = vi.fn<typeof fetch>()
// Capture the original headers before the transport redacts errors.
auth.transporter.defaults.fetchImplementation = (url, options) =>
  send(url, { ...options, headers: new Headers(options?.headers) })
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  send.mockReset()
  confirmStillActive.mockReset().mockResolvedValue(success(undefined))
  getClient
    .mockReset()
    .mockResolvedValue(success({ channelId: 'channel-A', youtubeClient, confirmStillActive }))
})

/**
 * @param input - Playlist reference and edits supplied to the handler.
 * @param isError - Expected error flag on the MCP response.
 * @returns The validated public result shared by structured content and text.
 */
const update = async (input: UpdatePlaylistInput, isError: boolean) => {
  const signal = new AbortController().signal
  const { runTool } = createToolRunner()
  const response = await runTool('update-playlist', signal, (requestSignal) =>
    handleUpdatePlaylist(input, getClient, requestSignal),
  )
  expect(getClient.mock.calls).toStrictEqual([['write', signal]])
  expect(response.isError).toBe(isError)
  const body = updatePlaylistOutputSchema.parse(response.structuredContent)
  expect(body.playlistId).toBe(id)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  return body
}

/** @returns The selected channel's playlists requests in dispatch order. */
const requestHistory = () =>
  send.mock.calls.map(([input, options]) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const headers = new Headers(options?.headers)
    expect(url.pathname).toBe('/youtube/v3/playlists')
    expect(headers.get('authorization')).toBe('Bearer selected-channel-token')
    return [
      options?.method,
      url.searchParams.get('mine'),
      url.searchParams.get('id'),
      url.searchParams.getAll('part'),
      headers.get('if-match'),
    ]
  })

const ownership = ['GET', 'true', null, ['id'], null]
const lookup = ['GET', null, id, ['snippet', 'localizations'], null]
const put = ['PUT', null, null, ['snippet'], '"resource-tag"']

/** @returns A page confirming ownership of the fixture playlist. */
const owned = () => Response.json({ items: [{ id }] })

/** @returns The playlist's original settings and its own resource tag. */
const current = () => Response.json({ etag: 'list-tag', items: [original] })

describe('handleUpdatePlaylist with the YouTube SDK', () => {
  it.each(
    caseRows(cases.updated, {
      rename: {
        input: rename,
        settings: original,
        expected: { id, snippet: { ...snippet, title: rename.title } },
        lookupParts: ['snippet', 'localizations'],
        updateParts: ['snippet'],
      },
      visibility: {
        input: { playlist: id, description: '', privacyStatus: 'unlisted' },
        settings: original,
        expected: {
          id,
          snippet: { ...snippet, description: '' },
          status: { privacyStatus: 'unlisted', podcastStatus: 'enabled' },
        },
        lookupParts: ['snippet', 'localizations', 'status'],
        updateParts: ['snippet', 'status'],
      },
      changeOriginalLanguage: {
        input: { playlist: id, originalLanguage: 'en' },
        settings: {
          ...original,
          localizations: { en: { title: 'Lectures' }, ja: { title: 'Display title' } },
        },
        expected: {
          id,
          snippet: { title: 'Lectures', defaultLanguage: 'en' },
          localizations: { ja: { title: snippet.title, description: snippet.description } },
        },
        lookupParts: ['snippet', 'localizations'],
        updateParts: ['snippet', 'localizations'],
      },
    } as const),
  )('$name', async ({ data: { input, settings, expected, lookupParts, updateParts } }) => {
    send
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(Response.json({ etag: 'list-tag', items: [settings] }))
      .mockResolvedValueOnce(Response.json(expected))
    expect(await update(input, false)).toStrictEqual({
      playlistId: id,
      status: 'updated',
      error: null,
    })
    expect(requestHistory()).toStrictEqual([
      ownership,
      ['GET', null, id, lookupParts, null],
      ['PUT', null, null, updateParts, '"resource-tag"'],
    ])
    const requestBody = send.mock.calls[2]?.[1]?.body
    assert(typeof requestBody === 'string')
    expect(JSON.parse(requestBody)).toStrictEqual(expected)
    expect(confirmStillActive).toHaveBeenCalledOnce()
    const [confirmed] = confirmStillActive.mock.invocationCallOrder
    expect(confirmed).toBeGreaterThan(send.mock.invocationCallOrder[1]!)
    expect(confirmed).toBeLessThan(send.mock.invocationCallOrder[2]!)
  })

  it(caseTitle(cases.notOwned), async () => {
    send.mockResolvedValueOnce(Response.json({ items: [{ id: 'PLother' }] }))
    const result = await update(rename, true)
    expect(result).toMatchObject({ status: 'notExecuted', error: { code: 3305 } })
    expect(requestHistory()).toStrictEqual([ownership])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.missingAtLookup), async () => {
    send.mockResolvedValueOnce(owned()).mockResolvedValueOnce(Response.json({ items: [] }))
    const result = await update(rename, true)
    expect(result).toMatchObject({ status: 'notExecuted', error: { code: 3305 } })
    expect(result.error?.message).toContain('when its current settings were requested')
    expect(requestHistory()).toStrictEqual([ownership, lookup])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.firstTranslationWithoutTitle), async () => {
    send.mockResolvedValueOnce(owned()).mockResolvedValueOnce(current())

    const result = await update({ playlist: id, targetLanguage: 'en', description: 'Notes' }, true)

    expect(result).toMatchObject({
      status: 'notExecuted',
      error: { code: 3309, message: 'Specify title when adding a translation in a new language.' },
    })
    expect(requestHistory()).toStrictEqual([ownership, lookup])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidTranslation), async () => {
    send.mockResolvedValueOnce(owned()).mockResolvedValueOnce(
      Response.json({
        items: [{ ...original, localizations: { en: { description: null } } }],
      }),
    )

    const result = await update(rename, true)
    expect(result).toMatchObject({ status: 'notExecuted', error: { code: 3006 } })
    expect(requestHistory()).toStrictEqual([ownership, lookup])
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.changedChannel), async () => {
    send.mockResolvedValueOnce(owned()).mockResolvedValueOnce(current())
    confirmStillActive.mockResolvedValueOnce(failure(EN.AUTH_REGISTRATION_CHANGED))
    const result = await update(rename, true)
    expect(result).toMatchObject({ status: 'notExecuted', error: { code: 3210 } })
    expect(requestHistory()).toStrictEqual([ownership, lookup])
    expect(confirmStillActive).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.afterDispatch, {
      missing: {
        reply: Response.json(
          { error: { errors: [{ reason: 'playlistNotFound' }] } },
          { status: 404 },
        ),
        status: 'failed',
        code: 3305,
        message: 'when the update was requested',
      },
      conflict: {
        reply: new Response(null, { status: 412 }),
        status: 'failed',
        code: 3308,
        message: 'changed before this update',
      },
      ambiguous: {
        reply: Response.json({ id: 'PLother', snippet }),
        status: 'unconfirmed',
        code: 3304,
        message: 'may have taken effect',
      },
    }),
  )('$name', async ({ data }) => {
    send
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(current())
      .mockResolvedValueOnce(data.reply)
    const result = await update(rename, true)
    expect(result).toMatchObject({ status: data.status, error: { code: data.code } })
    expect(result.error?.message).toContain(data.message)
    expect(requestHistory()).toStrictEqual([ownership, lookup, put])
    expect(confirmStillActive).toHaveBeenCalledOnce()
  })
})

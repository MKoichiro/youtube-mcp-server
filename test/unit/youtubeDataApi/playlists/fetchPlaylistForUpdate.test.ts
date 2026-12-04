import { youtube } from '@googleapis/youtube'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistForUpdate } from '#src/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { parsePlaylistForUpdate } from '#src/youtubeDataApi/playlists/parsePlaylistForUpdate'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistForUpdateSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')
vi.mock('#src/youtubeDataApi/playlists/parsePlaylistForUpdate', { spy: true })

const cases = fetchPlaylistForUpdateSuite.cases
const requestApi = vi.mocked(requestYoutubeApi)
const parse = vi.mocked(parsePlaylistForUpdate)
const client = youtube({ version: 'v3' })
const signal = new AbortController().signal
const playlistId = 'PLstudy'
const snippet = { title: 'Study', description: '', defaultLanguage: 'ja' }
const localizations = { en: { title: 'Study' } }
const item = {
  id: playlistId,
  etag: 'revision-1',
  snippet,
  localizations,
  status: { privacyStatus: 'private', podcastStatus: 'enabled' },
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('fetchPlaylistForUpdate', () => {
  it.each(
    caseRows(cases.original, {
      snippet: { includeStatus: false, extra: {} },
      withStatus: { includeStatus: true, extra: { status: { podcastStatus: 'enabled' } } },
    }),
  )('$name', async ({ data: { includeStatus, extra } }) => {
    const body = { etag: 'list-tag', items: [item] }
    requestApi.mockResolvedValueOnce(success(body))

    const result = await fetchPlaylistForUpdate(playlistId, includeStatus, client, signal)

    expect(requestApi).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'playlists.list',
      authMethod: 'oauth',
      hasPageToken: false,
    })
    expect(parse).toHaveBeenCalledExactlyOnceWith(body, playlistId, includeStatus)
    expect(result).toStrictEqual(
      success({ id: playlistId, etag: '"revision-1"', snippet, localizations, ...extra }),
    )
  })

  it(caseTitle(cases.absent), async () => {
    requestApi.mockResolvedValueOnce(success({ items: [] }))

    const error = expectFailureResult(
      await fetchPlaylistForUpdate(playlistId, false, client, signal),
    )

    expect(error.name).toBe(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE)
    expect(error.code).toBe(3305)
    expect(error.params.reason).toBe(
      'YouTube did not return the playlist when its current settings were requested',
    )
    expect(requestApi).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.invalid), async () => {
    requestApi.mockResolvedValueOnce(success({ items: [{ ...item, id: 'PLother' }] }))

    const result = await fetchPlaylistForUpdate(playlistId, false, client, signal)

    const parsed = parse.mock.results[0]
    assert(parsed?.type === 'return')
    expect(result).toBe(parsed.value)
    const error = expectFailureResult(result)
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items.0.id' }])
  })

  it(caseTitle(cases.readFailure), async () => {
    const original = failure(EN.YOUTUBE_HTTP_ERROR, { params: { httpStatus: 404 } })
    requestApi.mockResolvedValueOnce(original)

    expect(await fetchPlaylistForUpdate(playlistId, true, client, signal)).toBe(original)
    expect(parse).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preAborted), async () => {
    const reason = new Error('Cancelled before reading playlist settings')

    await expect(
      fetchPlaylistForUpdate(playlistId, true, client, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(requestApi).not.toHaveBeenCalled()
    expect(parse).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      success: success({ items: [] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled while reading playlist settings')
    requestApi.mockResolvedValueOnce(data)

    const pending = fetchPlaylistForUpdate(playlistId, false, client, controller.signal)
    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(requestApi).toHaveBeenCalledTimes(1)
    expect(parse).not.toHaveBeenCalled()
  })
})

import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, assert, describe, expect, expectTypeOf, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { UpdatePlaylistInput } from '#src/tools/updatePlaylist/schema/inputSchema'
import * as classifier from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import type { PlaylistForUpdate } from '#src/youtubeDataApi/playlists/parsePlaylistForUpdate'
import { type PlaylistEdits, updatePlaylist } from '#src/youtubeDataApi/playlists/updatePlaylist'
import * as transport from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { updatePlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/updatePlaylist'

const cases = updatePlaylistSuite.cases
const original: PlaylistForUpdate = {
  id: 'PLstudy',
  etag: '"version-1"',
  snippet: { title: 'Study' },
}
const edits: PlaylistEdits = { title: 'Exam' }

/**
 * Prepares an active channel and isolates the transport from the network.
 *
 * @returns The channel, its selection check, and spies for sending and classifying the update.
 */
const createFixture = () => {
  const youtubeClient = youtube({ version: 'v3' })
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const channel: ActiveChannelClient = {
    channelId: 'channel-a',
    youtubeClient,
    confirmStillActive: confirm,
  }
  const send = vi
    .spyOn(transport, 'sendYoutubeApiRequest')
    .mockRejectedValue(new Error('Unexpected dispatch'))
  const classify = vi.spyOn(classifier, 'classifyPlaylistManagementResponse')
  return { channel, confirm, send, classify }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('updatePlaylist', () => {
  it(caseTitle(cases.dispatch), async () => {
    const { channel, confirm, send, classify } = createFixture()
    let confirmChannel!: (result: Result<void>) => void
    const confirmation = new Promise<Result<void>>((resolve) => {
      confirmChannel = resolve
    })
    confirm.mockReturnValueOnce(confirmation)
    const playlists: {
      update: (
        params: youtube_v3.Params$Resource$Playlists$Update,
        options: StreamMethodOptions,
      ) => ReturnType<transport.YoutubeApiCall>
    } = channel.youtubeClient.playlists
    const sdk = vi
      .spyOn(playlists, 'update')
      .mockResolvedValueOnce({ status: 200, data: Readable.from([]) })
    const body = { id: original.id, snippet: { title: 'Exam' } }
    const response = { kind: 'response', status: 200, body } as const
    const { signal } = new AbortController()
    const headers = new Headers({ 'X-Test': 'preserved', 'If-Match': '"another-version"' })
    send.mockImplementationOnce(async (call) => {
      await call({ headers, signal, responseType: 'stream', retry: false })
      return response
    })
    const pending = updatePlaylist(original, edits, channel, signal)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    confirmChannel(success(undefined))
    await expect(pending).resolves.toStrictEqual({ status: 'updated' })
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal)
    expect(sdk).toHaveBeenCalledExactlyOnceWith(
      { part: ['snippet'], requestBody: body },
      {
        headers: new Headers({ 'X-Test': 'preserved', 'If-Match': original.etag }),
        signal,
        responseType: 'stream',
        retry: false,
        redirect: 'error',
      },
    )
    expect(headers.get('If-Match')).toBe('"another-version"')
    expect(classify).toHaveBeenCalledExactlyOnceWith(
      { method: 'playlists.update', body, edits },
      response,
    )
  })

  it.each(
    caseRows(cases.mergeValues, {
      originalEmpty: {
        current: {
          ...original,
          snippet: { title: 'Study', description: '', defaultLanguage: 'ja' },
          status: { podcastStatus: 'enabled' },
        },
        changes: { title: '  Exam  ' },
        expected: {
          id: original.id,
          snippet: { title: '  Exam  ', description: '', defaultLanguage: 'ja' },
        },
      },
      clear: {
        current: { ...original, snippet: { title: 'Study', description: 'Old' }, status: {} },
        changes: { description: '', privacyStatus: 'unlisted' },
        expected: {
          id: original.id,
          snippet: { title: 'Study', description: '' },
          status: { privacyStatus: 'unlisted' },
        },
      },
      preservePodcast: {
        current: { ...original, status: { podcastStatus: 'disabled' } },
        changes: { description: 'before\nafter', privacyStatus: 'public' },
        expected: {
          id: original.id,
          snippet: { title: 'Study', description: 'before\nafter' },
          status: { podcastStatus: 'disabled', privacyStatus: 'public' },
        },
      },
    } as const),
  )('$name', async ({ data: { current, changes, expected } }) => {
    const { channel, send, classify } = createFixture()
    const response = { kind: 'response', status: 200, body: expected } as const
    send.mockResolvedValueOnce(response)
    await expect(
      updatePlaylist(current, changes, channel, new AbortController().signal),
    ).resolves.toStrictEqual({ status: 'updated' })
    expect(classify).toHaveBeenCalledExactlyOnceWith(
      { method: 'playlists.update', body: expected, edits: changes },
      response,
    )
  })

  it.each(
    caseRows(cases.absentDescription, {
      explicitClear: { changes: { title: 'Exam', description: '' }, outcome: 'updated' },
      preserved: { changes: { title: 'Exam' }, outcome: 'unconfirmed' },
    } as const),
  )('$name', async ({ data: { changes, outcome } }) => {
    const { channel, send } = createFixture()
    const current = { ...original, snippet: { title: 'Study', description: '' } }
    send.mockResolvedValueOnce({
      kind: 'response',
      status: 200,
      body: { id: current.id, snippet: { title: 'Exam' } },
    })
    const result = await updatePlaylist(current, changes, channel, new AbortController().signal)
    expect(result.status).toBe(outcome)
    if (result.status === 'unconfirmed') {
      expect(result.error.code).toBe(3304)
    }
    expect(send).toHaveBeenCalledOnce()
  })

  const english: PlaylistForUpdate = {
    ...original,
    snippet: { ...original.snippet, defaultLanguage: 'en' },
  }
  it.each(
    caseRows(cases.preparationFailure, {
      firstTranslation: {
        current: original,
        changes: { targetLanguage: 'ja', title: '初回' },
        reason: 'originalLanguageRequired',
      },
      newTranslation: {
        current: english,
        changes: { targetLanguage: 'ja', description: '' },
        reason: 'translationTitleRequired',
      },
      promotionWithoutTitle: {
        current: { ...english, localizations: { ja: { description: '説明' } } },
        changes: { originalLanguage: 'ja' },
        reason: 'originalTitleRequired',
      },
      ambiguousTranslation: {
        current: { ...english, localizations: { ja: { title: '一' }, JA: { title: '二' } } },
        changes: { targetLanguage: 'ja', title: '更新' },
        reason: undefined,
      },
      previousLanguageUnknown: {
        current: { ...original, localizations: { ja: { title: '翻訳' } } },
        changes: { originalLanguage: 'ja' },
        reason: undefined,
      },
    } as const),
  )('$name', async ({ data: { current, changes, reason } }) => {
    const { channel, confirm, send } = createFixture()
    const put = vi.spyOn(channel.youtubeClient.playlists, 'update')
    const result = await updatePlaylist(current, changes, channel, new AbortController().signal)
    assert(result.status === 'notExecuted')
    expect(result.error.name).toBe(
      reason === undefined ? EN.YOUTUBE_RESPONSE_INVALID : EN.PLAYLIST_UPDATE_INPUT_INCOMPLETE,
    )
    expect(result.error.code).toBe(reason === undefined ? 3006 : 3309)
    expect(result.error.params).toStrictEqual(reason === undefined ? {} : { reason })
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.missingStatus), async () => {
    const { channel, confirm, send } = createFixture()
    const result = await updatePlaylist(
      original,
      { privacyStatus: 'private' },
      channel,
      new AbortController().signal,
    )
    assert(result.status === 'notExecuted')
    expect(result.error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(result.error.code).toBe(3006)
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.channelFailure, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      locked: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data: refused }) => {
    const { channel, confirm, send } = createFixture()
    confirm.mockResolvedValueOnce(refused)
    const result = await updatePlaylist(original, edits, channel, new AbortController().signal)
    assert(result.status === 'notExecuted')
    expect(result.error).toBe(refused.error)
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preAborted), async () => {
    const { channel, confirm, send } = createFixture()
    const reason = new Error('Stopped before selection')
    await expect(updatePlaylist(original, edits, channel, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAtCheck, {
      confirmed: success(undefined),
      refused: failure(EN.AUTH_REGISTRATION_CHANGED),
    }),
  )('$name', async ({ data: checked }) => {
    const { channel, confirm, send } = createFixture()
    const controller = new AbortController()
    const reason = new Error('Stopped at channel confirmation')
    confirm.mockResolvedValueOnce(checked)
    const pending = updatePlaylist(original, edits, channel, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.cancelledAfterSend, { updated: 200, rejected: 412, unknown: 503 }))(
    '$name',
    async ({ data: status }) => {
      const { channel, send, classify } = createFixture()
      const controller = new AbortController()
      const reason = new Error('Stopped after dispatch')
      send.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve({
          kind: 'response',
          status,
          body: { id: original.id, snippet: { title: edits.title } },
        })
      })
      await expect(updatePlaylist(original, edits, channel, controller.signal)).rejects.toBe(reason)
      expect(send).toHaveBeenCalledOnce()
      expect(classify).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.inputType), () => {
    expectTypeOf<UpdatePlaylistInput>().toExtend<PlaylistEdits>()
    expectTypeOf<{ originalLanguage: string }>().toExtend<PlaylistEdits>()
    expectTypeOf<{
      targetLanguage: string
      description: ''
      privacyStatus: 'private'
    }>().toExtend<PlaylistEdits>()
    expectTypeOf<{ targetLanguage: string }>().not.toExtend<PlaylistEdits>()
    expectTypeOf<{ description: '' }>().toExtend<PlaylistEdits>()
    expectTypeOf<
      Extract<Record<string, never> | { title: null } | { privacyStatus: 'unknown' }, PlaylistEdits>
    >().toBeNever()
  })
})

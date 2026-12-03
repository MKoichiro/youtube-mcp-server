import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import * as classifier from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { deletePlaylist } from '#src/youtubeDataApi/playlists/deletePlaylist'
import * as transport from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { deletePlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/deletePlaylist'

const cases = deletePlaylistSuite.cases
const playlistId = 'PL_study-10'

/**
 * Prepares a selected channel and isolates the transport from the network.
 *
 * @returns The channel, its selection check, and spies on dispatch and classification.
 */
const createFixture = () => {
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const channel: ActiveChannelClient = {
    channelId: 'channel-a',
    youtubeClient: youtube({ version: 'v3' }),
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

describe('deletePlaylist', () => {
  it(caseTitle(cases.dispatch), async () => {
    const { channel, confirm, send, classify } = createFixture()
    let confirmChannel!: (value: Result<void>) => void
    const confirmation = new Promise<Result<void>>((resolve) => {
      confirmChannel = resolve
    })
    confirm.mockReturnValueOnce(confirmation)
    const playlists: {
      delete: (
        params: youtube_v3.Params$Resource$Playlists$Delete,
        options: StreamMethodOptions,
      ) => ReturnType<transport.YoutubeApiCall>
    } = channel.youtubeClient.playlists
    const sdk = vi.spyOn(playlists, 'delete').mockResolvedValueOnce({
      status: 204,
      data: Readable.from([]),
    })
    const { signal } = new AbortController()
    const options = {
      headers: new Headers({ 'X-Test': 'preserved' }),
      signal,
      responseType: 'stream',
      retry: false,
    } as const
    const response = { kind: 'noContent', status: 204 } as const
    send.mockImplementationOnce(async (call) => {
      await call(options)
      return response
    })

    const pending = deletePlaylist(playlistId, channel, signal)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(sdk).not.toHaveBeenCalled()
    confirmChannel(success(undefined))

    await expect(pending).resolves.toStrictEqual({ status: 'deleted' })
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal)
    expect(sdk).toHaveBeenCalledExactlyOnceWith(
      { id: playlistId },
      { ...options, redirect: 'error' },
    )
    expect(classify).toHaveBeenCalledExactlyOnceWith({ method: 'playlists.delete' }, response)
  })

  it.each(
    caseRows(cases.notExecuted, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      locked: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data: original }) => {
    const { channel, confirm, send } = createFixture()
    confirm.mockResolvedValueOnce(original)
    const outcome = await deletePlaylist(playlistId, channel, new AbortController().signal)
    assert(outcome.status === 'notExecuted')
    expect(outcome).toStrictEqual({ status: 'notExecuted', error: original.error })
    expect(outcome.error).toBe(original.error)
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preAborted), async () => {
    const { channel, confirm, send } = createFixture()
    const reason = new Error('Cancelled before deletion')
    await expect(deletePlaylist(playlistId, channel, AbortSignal.abort(reason))).rejects.toBe(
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
    const reason = new Error('Cancelled during channel confirmation')
    confirm.mockResolvedValueOnce(checked)
    const pending = deletePlaylist(playlistId, channel, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAfterSend, {
      deleted: { kind: 'noContent', status: 204 },
      rejected: { kind: 'response', status: 404, body: {} },
      unknown: {
        kind: 'bodyError',
        status: 503,
        cause: new Error('Invalid JSON'),
        timedOut: false,
      },
    } as const),
  )('$name', async ({ data: observed }) => {
    const { channel, send, classify } = createFixture()
    const controller = new AbortController()
    const reason = new Error('Cancelled after dispatch')
    send.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(observed)
    })
    await expect(deletePlaylist(playlistId, channel, controller.signal)).rejects.toBe(reason)
    expect(send).toHaveBeenCalledOnce()
    expect(classify).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.setupFailure, { check: false, transport: true }))(
    '$name',
    async ({ data: atTransport }) => {
      const { channel, confirm, send, classify } = createFixture()
      const original = new Error('Unexpected setup failure')
      if (atTransport) {
        send.mockRejectedValueOnce(original)
      } else {
        confirm.mockRejectedValueOnce(original)
      }
      await expect(deletePlaylist(playlistId, channel, new AbortController().signal)).rejects.toBe(
        original,
      )
      expect(confirm).toHaveBeenCalledOnce()
      expect(send).toHaveBeenCalledTimes(atTransport ? 1 : 0)
      expect(classify).not.toHaveBeenCalled()
    },
  )
})

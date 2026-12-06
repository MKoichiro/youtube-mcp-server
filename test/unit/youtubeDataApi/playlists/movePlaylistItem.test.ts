import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { PlaylistItemForMove } from '#src/youtubeDataApi/playlists/fetchPlaylistItemForMove'
import { movePlaylistItem } from '#src/youtubeDataApi/playlists/movePlaylistItem'
import * as transport from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { movePlaylistItemSuite } from '#test/cases/unit/youtubeDataApi/playlists/movePlaylistItem'

const cases = movePlaylistItemSuite.cases
const item: PlaylistItemForMove = {
  id: 'item.B_2+xy',
  snippet: {
    playlistId: 'PLstudy',
    resourceId: { kind: 'youtube#video', videoId: '01234567890' },
  },
}
const responseBody = { id: item.id, snippet: { playlistId: item.snippet.playlistId, position: 0 } }
const sendRequest = transport.sendYoutubeApiRequest

/**
 * Creates an active channel with a controlled selection check and a local SDK update spy.
 *
 * @returns The channel, its selection check, and spies for the transport and the SDK update.
 */
const createFixture = () => {
  const youtubeClient = youtube({ version: 'v3' })
  const items: {
    update: (
      params: youtube_v3.Params$Resource$Playlistitems$Update,
      options: StreamMethodOptions,
    ) => ReturnType<transport.YoutubeApiCall>
  } = youtubeClient.playlistItems
  const update = vi.spyOn(items, 'update').mockRejectedValue(new Error('Unexpected SDK request'))
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const channel: ActiveChannelClient = {
    channelId: 'selected',
    youtubeClient,
    confirmStillActive: confirm,
  }
  const send = vi.spyOn(transport, 'sendYoutubeApiRequest')
  return { channel, confirm, send, update }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('movePlaylistItem', () => {
  it(caseTitle(cases.dispatch), async () => {
    const { channel, confirm, send, update } = createFixture()
    let finishCheck!: (result: Result<void>) => void
    confirm.mockReturnValueOnce(
      new Promise<Result<void>>((resolve) => {
        finishCheck = resolve
      }),
    )
    update.mockResolvedValueOnce({
      status: 200,
      data: Readable.from([JSON.stringify(responseBody)]),
    })
    const { signal } = new AbortController()
    const pending = movePlaylistItem(item, 1, channel, signal)

    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    finishCheck(success(undefined))
    await expect(pending).resolves.toStrictEqual({ status: 'moved', playlistPosition: 1 })
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal)
    expect(send.mock.calls[0]?.[1]).toBe(signal)
    expect(update).toHaveBeenCalledExactlyOnceWith(
      {
        part: ['snippet'],
        fields: 'id,snippet(playlistId,position)',
        requestBody: { id: item.id, snippet: { ...item.snippet, position: 0 } },
      },
      {
        redirect: 'error',
        retry: false,
        responseType: 'stream',
        signal: expect.any(AbortSignal) as unknown,
        validateStatus: expect.any(Function) as unknown,
      },
    )
  })

  it.each(
    caseRows(cases.notExecuted, {
      changed: failure(EN.AUTH_REGISTRATION_CHANGED),
      locked: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data: refused }) => {
    const { channel, confirm, send, update } = createFixture()
    confirm.mockResolvedValueOnce(refused)
    const result = await movePlaylistItem(item, 1, channel, new AbortController().signal)
    assert(result.status === 'notExecuted')
    expect(result).toStrictEqual({ status: 'notExecuted', error: refused.error })
    expect(result.error).toBe(refused.error)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.rejected), async () => {
    const { channel, update } = createFixture()
    const body = { error: { errors: [{ reason: 'manualSortRequired' }] } }
    update.mockResolvedValueOnce({ status: 400, data: Readable.from([JSON.stringify(body)]) })
    const result = await movePlaylistItem(item, 1, channel, new AbortController().signal)
    assert(result.status === 'failed')
    expect(result).toStrictEqual({ status: 'failed', error: result.error })
    expect(result.error).toBeInstanceOf(AppError)
    expect(result.error.code).toBe(3310)
    expect(result.error.params).toStrictEqual({ reason: 'manualSortRequired' })
    expect(update).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.unconfirmed), async () => {
    const { channel, update } = createFixture()
    update.mockRejectedValueOnce(new Error('private-network-detail'))
    const result = await movePlaylistItem(item, 1, channel, new AbortController().signal)
    assert(result.status === 'unconfirmed')
    expect(result).toStrictEqual({ status: 'unconfirmed', error: result.error })
    expect(result.error.code).toBe(3304)
    expect(result.error.params).toStrictEqual({ target: 'the moved playlist item' })
    expect(result.error).not.toHaveProperty('cause')
    expect(update).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.preAborted), async () => {
    const { channel, confirm, send, update } = createFixture()
    const reason = new Error('Cancelled before selection')
    await expect(movePlaylistItem(item, 1, channel, AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAtCheck, {
      confirmed: success(undefined),
      refused: failure(EN.AUTH_REGISTRATION_CHANGED),
    }),
  )('$name', async ({ data: checked }) => {
    const { channel, confirm, send, update } = createFixture()
    const controller = new AbortController()
    const reason = new Error('Cancelled during confirmation')
    confirm.mockResolvedValueOnce(checked)
    const pending = movePlaylistItem(item, 1, channel, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledAfterSend), async () => {
    const { channel, send, update } = createFixture()
    const controller = new AbortController()
    const reason = new Error('Cancelled after reading the response')
    update.mockResolvedValueOnce({
      status: 200,
      data: Readable.from([JSON.stringify(responseBody)]),
    })
    send.mockImplementationOnce(async (call, signal) => {
      const response = await sendRequest(call, signal)
      controller.abort(reason)
      return response
    })
    await expect(movePlaylistItem(item, 1, channel, controller.signal)).rejects.toBe(reason)
    expect(send).toHaveBeenCalledOnce()
    expect(update).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.setupFailure, { check: false, transport: true }))(
    '$name',
    async ({ data: atTransport }) => {
      const { channel, confirm, send, update } = createFixture()
      const reason = new Error('Unexpected setup failure')
      if (atTransport) {
        send.mockRejectedValueOnce(reason)
      } else {
        confirm.mockRejectedValueOnce(reason)
      }
      await expect(movePlaylistItem(item, 1, channel, new AbortController().signal)).rejects.toBe(
        reason,
      )
      expect(confirm).toHaveBeenCalledOnce()
      expect(send).toHaveBeenCalledTimes(atTransport ? 1 : 0)
      expect(update).not.toHaveBeenCalled()
    },
  )
})

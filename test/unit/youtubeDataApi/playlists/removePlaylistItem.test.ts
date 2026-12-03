import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import * as classifier from '#src/youtubeDataApi/playlists/classifyPlaylistManagementResponse'
import { removePlaylistItem } from '#src/youtubeDataApi/playlists/removePlaylistItem'
import * as transport from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { removePlaylistItemSuite } from '#test/cases/unit/youtubeDataApi/playlists/removePlaylistItem'

const cases = removePlaylistItemSuite.cases
const playlistItemId = 'item.C_12+xy'
const sendRequest = transport.sendYoutubeApiRequest

/**
 * Creates an isolated SDK client with a programmable channel check and a deletion spy.
 *
 * @returns The channel, programmable confirmation, transport spy and local SDK deletion spy.
 */
const createFixture = () => {
  const client = youtube({ version: 'v3' })
  const items: {
    delete: (
      params: youtube_v3.Params$Resource$Playlistitems$Delete,
      options: StreamMethodOptions,
    ) => ReturnType<transport.YoutubeApiCall>
  } = client.playlistItems
  const sdkDelete = vi.spyOn(items, 'delete').mockRejectedValue(new Error('Unexpected SDK request'))
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const send = vi.spyOn(transport, 'sendYoutubeApiRequest')
  const channel: ActiveChannelClient = {
    channelId: 'selected',
    youtubeClient: client,
    confirmStillActive: confirm,
  }
  return { channel, confirm, send, sdkDelete }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('removePlaylistItem', () => {
  it(caseTitle(cases.removed), async () => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    let confirmChannel!: (result: Result<void>) => void
    const confirmation = new Promise<Result<void>>((resolve) => {
      confirmChannel = resolve
    })
    confirm.mockReturnValueOnce(confirmation)
    sdkDelete.mockResolvedValueOnce({ status: 204, data: Readable.from([]) })
    const { signal } = new AbortController()
    const pending = removePlaylistItem(playlistItemId, channel, signal)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(sdkDelete).not.toHaveBeenCalled()
    confirmChannel(success(undefined))
    await expect(pending).resolves.toStrictEqual({ status: 'removed' })
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal)
    expect(send.mock.calls[0]?.[1]).toBe(signal)
    expect(sdkDelete).toHaveBeenCalledExactlyOnceWith(
      { id: playlistItemId },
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
  )('$name', async ({ data: original }) => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    confirm.mockResolvedValueOnce(original)
    const outcome = await removePlaylistItem(playlistItemId, channel, new AbortController().signal)
    assert(outcome.status === 'notExecuted')
    expect(outcome).toStrictEqual({
      status: 'notExecuted',
      error: original.error,
      scope: 'operation',
    })
    expect(outcome.error).toBe(original.error)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(sdkDelete).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.rejected, {
      missing: { status: 404, reasons: ['playlistItemNotFound'], code: 3306, scope: 'item' },
      otherNotFound: { status: 404, reasons: [], code: 3003, scope: 'operation' },
      denied: {
        status: 403,
        reasons: ['playlistItemsNotAccessible'],
        code: 3305,
        scope: 'operation',
      },
    }),
  )('$name', async ({ data: { status, reasons, code, scope } }) => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    const body = {
      error: { message: 'private-provider-detail', errors: reasons.map((reason) => ({ reason })) },
    }
    sdkDelete.mockResolvedValueOnce({ status, data: Readable.from([JSON.stringify(body)]) })
    const outcome = await removePlaylistItem(playlistItemId, channel, new AbortController().signal)
    assert(outcome.status === 'failed')
    expect(outcome).toStrictEqual({ status: 'failed', error: outcome.error, scope })
    expect(outcome.error).toBeInstanceOf(AppError)
    expect(outcome.error.code).toBe(code)
    expect(outcome.error.message).not.toContain(body.error.message)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
    expect(sdkDelete).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.unconfirmed), async () => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    const cause = new Error('private-network-detail')
    sdkDelete.mockRejectedValueOnce(cause)
    const outcome = await removePlaylistItem(playlistItemId, channel, new AbortController().signal)
    assert(outcome.status === 'unconfirmed')
    expect(outcome).toStrictEqual({
      status: 'unconfirmed',
      error: outcome.error,
      scope: 'operation',
    })
    expect(outcome.error.name).toBe(EN.PLAYLIST_WRITE_UNCONFIRMED)
    expect(outcome.error.code).toBe(3304)
    expect(outcome.error.params).toStrictEqual({ target: 'the target playlist' })
    expect(outcome.error).not.toHaveProperty('cause')
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
    expect(sdkDelete).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.preAborted), async () => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    const reason = new Error('Cancelled before removal')
    await expect(
      removePlaylistItem(playlistItemId, channel, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    expect(sdkDelete).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAtCheck, {
      confirmed: success(undefined),
      refused: failure(EN.AUTH_REGISTRATION_CHANGED),
    }),
  )('$name', async ({ data: checkResult }) => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    const controller = new AbortController()
    const reason = new Error('Cancelled during confirmation')
    confirm.mockResolvedValueOnce(checkResult)
    const pending = removePlaylistItem(playlistItemId, channel, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
    expect(sdkDelete).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAfterSend, {
      confirmed: 204,
      rejected: 403,
      uncertain: 503,
    }),
  )('$name', async ({ data: status }) => {
    const { channel, confirm, send, sdkDelete } = createFixture()
    const classify = vi.spyOn(classifier, 'classifyPlaylistManagementResponse')
    const controller = new AbortController()
    const reason = new Error('Cancelled after receiving the response')
    sdkDelete.mockResolvedValueOnce({ status, data: Readable.from(status === 204 ? [] : ['{}']) })
    send.mockImplementationOnce(async (call, signal) => {
      const response = await sendRequest(call, signal)
      controller.abort(reason)
      return response
    })
    await expect(removePlaylistItem(playlistItemId, channel, controller.signal)).rejects.toBe(
      reason,
    )
    expect(confirm).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
    expect(sdkDelete).toHaveBeenCalledOnce()
    expect(classify).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.setupFailure, { check: false, transport: true }))(
    '$name',
    async ({ data: atTransport }) => {
      const { channel, confirm, send, sdkDelete } = createFixture()
      const original = new Error('Unexpected setup failure')
      if (atTransport) {
        send.mockRejectedValueOnce(original)
      } else {
        confirm.mockRejectedValueOnce(original)
      }
      await expect(
        removePlaylistItem(playlistItemId, channel, new AbortController().signal),
      ).rejects.toBe(original)
      expect(confirm).toHaveBeenCalledOnce()
      expect(send).toHaveBeenCalledTimes(atTransport ? 1 : 0)
      expect(sdkDelete).not.toHaveBeenCalled()
    },
  )
})

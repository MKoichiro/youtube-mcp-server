import { Readable } from 'node:stream'

import { type StreamMethodOptions, youtube, type youtube_v3 } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import {
  type PlaylistInsertRequest,
  sendPlaylistInsert,
} from '#src/youtubeDataApi/playlists/sendPlaylistInsert'
import type { YoutubeApiStreamResponse } from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { sendPlaylistInsertSuite } from '#test/cases/unit/youtubeDataApi/playlists/sendPlaylistInsert'

const cases = sendPlaylistInsertSuite.cases
const create = {
  method: 'playlists.insert',
  body: { snippet: { title: 'Test playlist' }, status: { privacyStatus: 'private' } },
} as const satisfies PlaylistInsertRequest
const add = {
  method: 'playlistItems.insert',
  body: {
    snippet: {
      playlistId: 'PL_target',
      resourceId: { kind: 'youtube#video', videoId: '12345678901' },
    },
  },
} as const satisfies PlaylistInsertRequest

/**
 * Streaming overload of the SDK insert method under test.
 *
 * @typeParam Params - Parameters for the selected insert method.
 * @param params - Parts and body prepared for that method.
 * @param options - Transport options supplied by the application.
 * @returns A promise resolving to the HTTP status and body.
 */
type Insert<Params> = (
  params: Params,
  options: StreamMethodOptions,
) => Promise<YoutubeApiStreamResponse>
const client = youtube({ version: 'v3' })
const playlists: { insert: Insert<youtube_v3.Params$Resource$Playlists$Insert> } = client.playlists
const items: { insert: Insert<youtube_v3.Params$Resource$Playlistitems$Insert> } =
  client.playlistItems
const insertPlaylist = vi
  .spyOn(playlists, 'insert')
  .mockRejectedValue(new Error('Unexpected playlist insert'))
const insertItem = vi.spyOn(items, 'insert').mockRejectedValue(new Error('Unexpected item insert'))
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const channel: ActiveChannelClient = {
  channelId: 'selected',
  youtubeClient: client,
  confirmStillActive: confirm,
}

beforeEach(() => {
  vi.clearAllMocks()
  confirm.mockResolvedValue(success(undefined))
})

describe('sendPlaylistInsert', () => {
  it.each(
    caseRows(cases.inserted, {
      playlist: { request: create, id: 'PL_created-1', parts: ['snippet', 'status'] },
      item: { request: add, id: 'opaque/item+1', parts: ['snippet'] },
    }),
  )('$name', async ({ data: { request, id, parts } }) => {
    const sdk = request.method === 'playlists.insert' ? insertPlaylist : insertItem
    sdk.mockResolvedValueOnce({ status: 201, data: Readable.from([JSON.stringify({ id })]) })
    const result = await sendPlaylistInsert(request, channel, new AbortController().signal)

    expect(result).toStrictEqual({ kind: 'inserted', id })
    expect(confirm).toHaveBeenCalledOnce()
    expect(confirm).toHaveBeenCalledBefore(sdk)
    expect(sdk).toHaveBeenCalledExactlyOnceWith(
      { part: parts, requestBody: request.body },
      {
        retry: false,
        redirect: 'error',
        responseType: 'stream',
        validateStatus: expect.any(Function) as unknown,
        signal: expect.any(AbortSignal) as unknown,
      },
    )
    expect(sdk.mock.calls[0]?.[0].requestBody).toBe(request.body)
    expect(
      request.method === 'playlists.insert' ? insertItem : insertPlaylist,
    ).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.notExecuted), async () => {
    const refused = failure(EN.AUTH_STORE_LOCKED)
    confirm.mockResolvedValueOnce(refused)
    const result = await sendPlaylistInsert(create, channel, new AbortController().signal)

    expect(result).toStrictEqual({ kind: 'notExecuted', error: refused.error })
    expect(result.kind === 'notExecuted' && result.error).toBe(refused.error)
    expect(insertPlaylist).not.toHaveBeenCalled()
    expect(insertItem).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preCancelled), async () => {
    const reason = new Error('Client cancelled')
    await expect(sendPlaylistInsert(add, channel, AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(confirm).not.toHaveBeenCalled()
    expect(insertPlaylist).not.toHaveBeenCalled()
    expect(insertItem).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledAtCheck, {
      confirmed: success(undefined),
      failed: failure(EN.AUTH_STORE_LOCKED),
    }),
  )('$name', async ({ data: checkResult }) => {
    const controller = new AbortController()
    const reason = 'cancelled during confirmation'
    confirm.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(checkResult)
    })
    await expect(sendPlaylistInsert(add, channel, controller.signal)).rejects.toBe(reason)
    expect(confirm).toHaveBeenCalledOnce()
    expect(insertPlaylist).not.toHaveBeenCalled()
    expect(insertItem).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.rejected, {
      creation: {
        request: create,
        status: 400,
        json: '{"reason":"playlistTitleRequired"}',
        body: { reason: 'playlistTitleRequired' },
      },
      addition: {
        request: add,
        status: 404,
        json: '{"reason":"videoNotFound"}',
        body: { reason: 'videoNotFound' },
      },
      broken: { request: add, status: 403, json: '{', body: undefined },
    }),
  )('$name', async ({ data: { request, status, json, body } }) => {
    const sdk = request.method === 'playlists.insert' ? insertPlaylist : insertItem
    sdk.mockResolvedValueOnce({ status, data: Readable.from([json]) })
    expect(await sendPlaylistInsert(request, channel, new AbortController().signal)).toStrictEqual({
      kind: 'rejected',
      method: request.method,
      status,
      body,
    })
    expect(sdk).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.unconfirmed, {
      timeout: { request: add, status: 408, json: '{"error":"timeout"}' },
      serverError: { request: create, status: 503, json: '{"error":"unavailable"}' },
      redirect: { request: add, status: 307, json: '{"id":"item-A"}' },
      broken: { request: create, status: 201, json: '{' },
      missing: { request: add, status: 201, json: '{}' },
      invalidType: { request: add, status: 201, json: '{"id":42}' },
      empty: { request: add, status: 200, json: '{"id":""}' },
      invalidPlaylist: { request: create, status: 201, json: '{"id":"bad/id"}' },
    }),
  )('$name', async ({ data: { request, status, json } }) => {
    const sdk = request.method === 'playlists.insert' ? insertPlaylist : insertItem
    sdk.mockResolvedValueOnce({ status, data: Readable.from([json]) })
    expect(await sendPlaylistInsert(request, channel, new AbortController().signal)).toStrictEqual({
      kind: 'unconfirmed',
      method: request.method,
    })
    expect(sdk).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.requestError, { disconnect: false, deadline: true }))(
    '$name',
    async ({ data: timedOut }) => {
      const deadline = new AbortController()
      using timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      insertPlaylist.mockImplementationOnce(() => {
        if (timedOut) {
          deadline.abort()
        }
        return Promise.reject(new Error('SDK request failed'))
      })
      expect(await sendPlaylistInsert(create, channel, new AbortController().signal)).toStrictEqual(
        {
          kind: 'unconfirmed',
          method: create.method,
        },
      )
      expect(timeout).toHaveBeenCalledOnce()
      expect(insertPlaylist).toHaveBeenCalledOnce()
    },
  )

  it(caseTitle(cases.cancelledInFlight), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancellation after dispatch')
    insertItem.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.reject(new Error('SDK request aborted'))
    })
    await expect(sendPlaylistInsert(add, channel, controller.signal)).rejects.toBe(reason)
    expect(insertItem).toHaveBeenCalledOnce()
    expect(insertItem.mock.calls[0]?.[1].signal?.reason).toBe(reason)
  })

  it(caseTitle(cases.setupError), async () => {
    const cause = new Error('Deadline setup failed')
    using timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementationOnce(() => {
      throw cause
    })
    await expect(sendPlaylistInsert(add, channel, new AbortController().signal)).rejects.toBe(cause)
    expect(confirm).toHaveBeenCalledOnce()
    expect(timeout).toHaveBeenCalledOnce()
    expect(insertPlaylist).not.toHaveBeenCalled()
    expect(insertItem).not.toHaveBeenCalled()
  })
})

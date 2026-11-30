import { youtube } from '@googleapis/youtube'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { addVideoToPlaylist } from '#src/youtubeDataApi/playlists/addVideoToPlaylist'
import { sendPlaylistInsert } from '#src/youtubeDataApi/playlists/sendPlaylistInsert'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { addVideoToPlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/addVideoToPlaylist'

vi.mock('#src/youtubeDataApi/playlists/sendPlaylistInsert', () => ({
  sendPlaylistInsert: vi.fn(),
}))

const cases = addVideoToPlaylistSuite.cases
const send = vi.mocked(sendPlaylistInsert)
const channel: ActiveChannelClient = {
  channelId: 'selected-channel',
  youtubeClient: youtube({ version: 'v3' }),
  confirmStillActive: vi.fn(),
}
const request = { playlistId: 'PL_example', videoId: '01234567890' }
const inserted = { kind: 'inserted', id: 'playlist-item-id' } as const

beforeEach(() => {
  send.mockReset()
})

describe('addVideoToPlaylist', () => {
  it.each(caseRows(cases.added, { owned: request.playlistId, liked: 'LL_example' }))(
    '$name',
    async ({ data: playlistId }) => {
      const { signal } = new AbortController()
      const { videoId } = request
      send.mockResolvedValueOnce(inserted)

      const outcome = await addVideoToPlaylist({ playlistId, videoId }, channel, signal)

      expect(send).toHaveBeenCalledTimes(1)
      const [sent, selected, cancellation] = send.mock.calls[0]!
      expect(sent).toStrictEqual({
        method: 'playlistItems.insert',
        body: { snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } },
      })
      expect(selected).toBe(channel)
      expect(cancellation).toBe(signal)
      expect(outcome).toStrictEqual({ status: 'added', playlistItemId: inserted.id })
    },
  )

  it.each(
    caseRows(cases.rejected, {
      video: {
        status: 404,
        upstreamReason: 'videoNotFound',
        scope: 'video',
        name: EN.PLAYLIST_VIDEO_REJECTED,
        code: 3301,
        params: { reason: 'video not found' },
      },
      operation: {
        status: 404,
        upstreamReason: 'playlistNotFound',
        scope: 'operation',
        name: EN.PLAYLIST_TARGET_UNAVAILABLE,
        code: 3302,
        params: {},
      },
    }),
  )('$name', async ({ data: { status, upstreamReason, scope, name, code, params } }) => {
    const body = {
      error: { message: 'private response details', errors: [{ reason: upstreamReason }] },
    }
    send.mockResolvedValueOnce({ kind: 'rejected', method: 'playlistItems.insert', status, body })

    const outcome = await addVideoToPlaylist(request, channel, new AbortController().signal)

    assert(outcome.status === 'failed')
    expect(outcome).toStrictEqual({ status: 'failed', error: outcome.error, scope })
    expect(outcome.error).toBeInstanceOf(AppError)
    expect(outcome.error.name).toBe(name)
    expect(outcome.error.code).toBe(code)
    expect(outcome.error.params).toStrictEqual(params)
    expect(outcome.error.message).not.toContain(body.error.message)
    expect(Object.hasOwn(outcome.error, 'cause')).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.notExecuted), async () => {
    const error = new AppError(EN.AUTH_REGISTRATION_CHANGED)
    send.mockResolvedValueOnce({ kind: 'notExecuted', error })

    const outcome = await addVideoToPlaylist(request, channel, new AbortController().signal)

    assert(outcome.status === 'notExecuted')
    expect(outcome).toStrictEqual({ status: 'notExecuted', error, scope: 'operation' })
    expect(outcome.error).toBe(error)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.unconfirmed), async () => {
    send.mockResolvedValueOnce({ kind: 'unconfirmed', method: 'playlistItems.insert' })

    const outcome = await addVideoToPlaylist(request, channel, new AbortController().signal)

    assert(outcome.status === 'unconfirmed')
    expect(outcome).toStrictEqual({
      status: 'unconfirmed',
      error: outcome.error,
      scope: 'operation',
    })
    expect(outcome.error.name).toBe(EN.PLAYLIST_WRITE_UNCONFIRMED)
    expect(outcome.error.code).toBe(3304)
    expect(outcome.error.params).toStrictEqual({ target: 'the target playlist' })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cancelled), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled before processing the insert response')
    send.mockResolvedValueOnce(inserted)

    const pending = addVideoToPlaylist(request, channel, controller.signal)
    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.exception), async () => {
    const error = new Error('Unexpected insert failure')
    send.mockRejectedValueOnce(error)

    await expect(addVideoToPlaylist(request, channel, new AbortController().signal)).rejects.toBe(
      error,
    )
    expect(send).toHaveBeenCalledTimes(1)
  })
})

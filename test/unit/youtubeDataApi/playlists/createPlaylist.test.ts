import { youtube } from '@googleapis/youtube'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError } from '#src/errors/index'
import { createPlaylist } from '#src/youtubeDataApi/playlists/createPlaylist'
import { sendPlaylistInsert } from '#src/youtubeDataApi/playlists/sendPlaylistInsert'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createPlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/createPlaylist'

vi.mock('#src/youtubeDataApi/playlists/sendPlaylistInsert', () => ({
  sendPlaylistInsert: vi.fn(),
}))

const cases = createPlaylistSuite.cases
const send = vi.mocked(sendPlaylistInsert)
const channel: ActiveChannelClient = {
  channelId: 'selected',
  youtubeClient: youtube({ version: 'v3' }),
  confirmStillActive: vi.fn(),
}
const title = '  復習用  '
const request = { title, privacyStatus: 'private' } as const
const inserted = { kind: 'inserted', id: 'PL_new' } as const

beforeEach(() => {
  send.mockReset()
})

describe('createPlaylist', () => {
  it.each(
    caseRows(cases.created, {
      private: { input: request, expectedSnippet: { title } },
      unlisted: {
        input: { title, privacyStatus: 'unlisted', description: '' },
        expectedSnippet: { title, description: '' },
      },
      public: {
        input: { title, privacyStatus: 'public', description: 'Review notes' },
        expectedSnippet: { title, description: 'Review notes' },
      },
    } as const),
  )('$name', async ({ data: { input, expectedSnippet } }) => {
    const { signal } = new AbortController()
    send.mockResolvedValueOnce(inserted)

    const outcome = await createPlaylist(input, channel, signal)

    expect(send).toHaveBeenCalledTimes(1)
    const [sent, selected, cancellation] = send.mock.calls[0]!
    expect(sent).toStrictEqual({
      method: 'playlists.insert',
      body: { snippet: expectedSnippet, status: { privacyStatus: input.privacyStatus } },
    })
    expect(selected).toBe(channel)
    expect(cancellation).toBe(signal)
    expect(outcome).toStrictEqual({ status: 'created', playlistId: inserted.id })
  })

  it(caseTitle(cases.notExecuted), async () => {
    const error = new AppError('AUTH_REGISTRATION_CHANGED')
    send.mockResolvedValueOnce({ kind: 'notExecuted', error })

    const outcome = await createPlaylist(request, channel, new AbortController().signal)

    expect(outcome).toStrictEqual({ status: 'notExecuted', error })
    assert(outcome.status === 'notExecuted')
    expect(outcome.error).toBe(error)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.rejected), async () => {
    const body = {
      error: { message: 'private response data', errors: [{ reason: 'invalidPlaylistSnippet' }] },
    }
    send.mockResolvedValueOnce({ kind: 'rejected', method: 'playlists.insert', status: 400, body })

    const outcome = await createPlaylist(request, channel, new AbortController().signal)

    assert(outcome.status === 'failed')
    expect(outcome).toStrictEqual({ status: 'failed', error: outcome.error })
    expect(outcome.error).toBeInstanceOf(AppError)
    expect(outcome.error.code).toBe(3303)
    expect(outcome.error.params).toStrictEqual({ reason: 'invalid playlist details' })
    expect(outcome.error.message).not.toContain(body.error.message)
    expect(Object.hasOwn(outcome.error, 'cause')).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.unconfirmed), async () => {
    send.mockResolvedValueOnce({ kind: 'unconfirmed', method: 'playlists.insert' })

    const outcome = await createPlaylist(request, channel, new AbortController().signal)

    assert(outcome.status === 'unconfirmed')
    expect(outcome).toStrictEqual({ status: 'unconfirmed', error: outcome.error })
    expect(outcome.error).toBeInstanceOf(AppError)
    expect(outcome.error.code).toBe(3304)
    expect(outcome.error.params).toStrictEqual({ target: 'your playlists' })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.cancelled), async () => {
    const controller = new AbortController()
    const reason = new Error('Client cancelled')
    send.mockResolvedValueOnce(inserted)

    const pending = createPlaylist(request, channel, controller.signal)
    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.exception), async () => {
    const error = new Error('Unexpected send failure')
    send.mockRejectedValueOnce(error)

    await expect(createPlaylist(request, channel, new AbortController().signal)).rejects.toBe(error)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

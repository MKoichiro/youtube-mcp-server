import { youtube } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { isPlaylistOwnedByChannel } from '#src/youtubeDataApi/playlists/isPlaylistOwnedByChannel'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { confirmOwnedPlaylistTargetSuite } from '#test/cases/unit/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/isPlaylistOwnedByChannel', () => ({
  isPlaylistOwnedByChannel: vi.fn(),
}))
vi.mock('#src/youtubeDataApi/channels/fetchLikedPlaylistId', () => ({
  fetchLikedPlaylistId: vi.fn(),
}))

const cases = confirmOwnedPlaylistTargetSuite.cases
const search = vi.mocked(isPlaylistOwnedByChannel)
const liked = vi.mocked(fetchLikedPlaylistId)
const channel: ActiveChannelClient = {
  channelId: 'selected-channel',
  youtubeClient: youtube({ version: 'v3' }),
  confirmStillActive: vi.fn(),
}
const target = 'PLtarget'

beforeEach(() => {
  search.mockReset()
  liked.mockReset()
})

describe('confirmOwnedPlaylistTarget', () => {
  it.each(caseRows(cases.reserved, { later: 'WL', history: 'HL' }))(
    '$name',
    async ({ data: id }) => {
      const result = await confirmOwnedPlaylistTarget(id, channel, new AbortController().signal)

      const error = expectAuthFailure(result, EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, 3305, {
        reason: 'This reserved playlist cannot be managed with this tool',
      })
      expect(error.level).toBe('info')
      expect(error.message).toBe(
        'This reserved playlist cannot be managed with this tool. Check the channel and playlist ID.',
      )
      expect(search).not.toHaveBeenCalled()
      expect(liked).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.owned), async () => {
    const { signal } = new AbortController()
    search.mockResolvedValueOnce(success(true))

    expect(await confirmOwnedPlaylistTarget(target, channel, signal)).toStrictEqual(
      success(undefined),
    )
    expect(search.mock.calls).toStrictEqual([[target, channel.youtubeClient, signal]])
    expect(liked).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.missing, { other: 'PLother', liked: 'LLselected' }))(
    '$name',
    async ({ data: id }) => {
      const { signal } = new AbortController()
      search.mockResolvedValueOnce(success(false))
      liked.mockResolvedValue(success('LLselected'))

      const result = await confirmOwnedPlaylistTarget(id, channel, signal)

      const error = expectAuthFailure(result, EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, 3305, {
        reason: 'The playlist was not found among those owned by the selected channel',
      })
      expect(error.level).toBe('info')
      expect(error.message).toBe(
        'The playlist was not found among those owned by the selected channel. Check the channel and playlist ID.',
      )
      expect(search.mock.calls).toStrictEqual([[id, channel.youtubeClient, signal]])
      expect(liked).not.toHaveBeenCalled()
    },
  )

  it.each(
    caseRows(cases.searchFailure, {
      network: failure(EN.YOUTUBE_NETWORK_ERROR),
      cycle: failure(EN.YOUTUBE_RESPONSE_INVALID),
    }),
  )('$name', async ({ data: error }) => {
    const { signal } = new AbortController()
    search.mockResolvedValueOnce(error)

    expect(await confirmOwnedPlaylistTarget(target, channel, signal)).toBe(error)
    expect(search.mock.calls).toStrictEqual([[target, channel.youtubeClient, signal]])
    expect(liked).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before checking the playlist')

    await expect(confirmOwnedPlaylistTarget('WL', channel, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(search).not.toHaveBeenCalled()
    expect(liked).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      match: success(true),
      missing: success(false),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled as the ownership search completed')
    search.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(confirmOwnedPlaylistTarget(target, channel, controller.signal)).rejects.toBe(
      reason,
    )
    expect(search.mock.calls).toStrictEqual([[target, channel.youtubeClient, controller.signal]])
    expect(liked).not.toHaveBeenCalled()
  })
})

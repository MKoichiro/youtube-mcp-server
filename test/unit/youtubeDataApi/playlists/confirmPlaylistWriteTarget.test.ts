import { youtube } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'
import { confirmPlaylistWriteTarget } from '#src/youtubeDataApi/playlists/confirmPlaylistWriteTarget'
import { fetchOwnedPlaylistIdsPage } from '#src/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage'
import * as ownership from '#src/youtubeDataApi/playlists/isPlaylistOwnedByChannel'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { confirmPlaylistWriteTargetSuite } from '#test/cases/unit/youtubeDataApi/playlists/confirmPlaylistWriteTarget'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage', () => ({
  fetchOwnedPlaylistIdsPage: vi.fn(),
}))
vi.mock('#src/youtubeDataApi/channels/fetchLikedPlaylistId', () => ({
  fetchLikedPlaylistId: vi.fn(),
}))

const cases = confirmPlaylistWriteTargetSuite.cases
const owned = vi.mocked(fetchOwnedPlaylistIdsPage)
const liked = vi.mocked(fetchLikedPlaylistId)
const channel: ActiveChannelClient = {
  channelId: 'selected-channel',
  youtubeClient: youtube({ version: 'v3' }),
  confirmStillActive: vi.fn(),
}
const target = 'target_123'

beforeEach(() => {
  owned.mockReset()
  liked.mockReset()
})

describe('confirmPlaylistWriteTarget', () => {
  it.each(caseRows(cases.reserved, { later: 'WL', history: 'HL' }))('$name', async ({ data }) => {
    const result = await confirmPlaylistWriteTarget(data, channel, new AbortController().signal)

    expectAuthFailure(result, EN.PLAYLIST_TARGET_UNAVAILABLE, 3302)
    expect(owned).not.toHaveBeenCalled()
    expect(liked).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.firstPage), async () => {
    const { signal } = new AbortController()
    owned.mockResolvedValueOnce(success({ items: [{ id: target }], nextPageToken: 'unused' }))

    expect(await confirmPlaylistWriteTarget(target, channel, signal)).toStrictEqual(
      success(undefined),
    )
    expect(owned.mock.calls).toStrictEqual([[undefined, channel.youtubeClient, signal]])
    expect(liked).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.laterPage), async () => {
    const { signal } = new AbortController()
    owned
      .mockResolvedValueOnce(success({ items: [{ id: 'other' }], nextPageToken: 'second' }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'third' }))
      .mockResolvedValueOnce(success({ items: [{ id: target }], nextPageToken: 'unused' }))

    expect(await confirmPlaylistWriteTarget(target, channel, signal)).toStrictEqual(
      success(undefined),
    )
    expect(owned.mock.calls).toStrictEqual([
      [undefined, channel.youtubeClient, signal],
      ['second', channel.youtubeClient, signal],
      ['third', channel.youtubeClient, signal],
    ])
    expect(liked).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.cycle, { same: ['a', 'a'], previous: ['a', 'b', 'a'] }))(
    '$name',
    async ({ data: tokens }) => {
      const { signal } = new AbortController()
      for (const nextPageToken of tokens) {
        owned.mockResolvedValueOnce(success({ items: [], nextPageToken }))
      }

      const result = await confirmPlaylistWriteTarget(target, channel, signal)

      expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006)
      expect(owned.mock.calls.map(([token]) => token)).toStrictEqual([
        undefined,
        ...tokens.slice(0, -1),
      ])
      expect(liked).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.liked), async () => {
    const { signal } = new AbortController()
    owned
      .mockResolvedValueOnce(success({ items: [{ id: 'other' }], nextPageToken: 'last' }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: null }))
    liked.mockImplementationOnce(() => {
      expect(owned).toHaveBeenCalledTimes(2)
      return Promise.resolve(success(target))
    })

    expect(await confirmPlaylistWriteTarget(target, channel, signal)).toStrictEqual(
      success(undefined),
    )
    expect(owned.mock.calls).toStrictEqual([
      [undefined, channel.youtubeClient, signal],
      ['last', channel.youtubeClient, signal],
    ])
    expect(liked.mock.calls).toStrictEqual([[channel.channelId, channel.youtubeClient, signal]])
  })

  it.each(
    caseRows(cases.unavailable, {
      mismatch: success('different'),
      missing: failure(EN.LIKED_PLAYLIST_ID_UNAVAILABLE),
    }),
  )('$name', async ({ data }) => {
    const { signal } = new AbortController()
    owned.mockResolvedValueOnce(success({ items: [] }))
    liked.mockResolvedValueOnce(data)

    const result = await confirmPlaylistWriteTarget(target, channel, signal)

    expectAuthFailure(result, EN.PLAYLIST_TARGET_UNAVAILABLE, 3302)
    expect(owned).toHaveBeenCalledTimes(1)
    expect(liked.mock.calls).toStrictEqual([[channel.channelId, channel.youtubeClient, signal]])
  })

  it(caseTitle(cases.pageError), async () => {
    const error = failure(EN.YOUTUBE_RESPONSE_INVALID)
    owned
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'next' }))
      .mockResolvedValueOnce(error)

    expect(await confirmPlaylistWriteTarget(target, channel, new AbortController().signal)).toBe(
      error,
    )
    expect(owned).toHaveBeenCalledTimes(2)
    expect(liked).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.likedError, {
      channel: failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH),
      malformed: failure(EN.YOUTUBE_RESPONSE_INVALID),
    }),
  )('$name', async ({ data: error }) => {
    owned.mockResolvedValueOnce(success({ items: [] }))
    liked.mockResolvedValueOnce(error)

    expect(await confirmPlaylistWriteTarget(target, channel, new AbortController().signal)).toBe(
      error,
    )
    expect(owned).toHaveBeenCalledTimes(1)
    expect(liked).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.preCancelled), async () => {
    const reason = new Error('Cancelled before checking the target')

    await expect(confirmPlaylistWriteTarget('WL', channel, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(owned).not.toHaveBeenCalled()
    expect(liked).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledPage), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during a page request')
    owned.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(success({ items: [{ id: target }] }))
    })

    await expect(confirmPlaylistWriteTarget(target, channel, controller.signal)).rejects.toBe(
      reason,
    )
    expect(owned).toHaveBeenCalledTimes(1)
    expect(liked).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledOwnership, {
      match: success(true),
      missing: success(false),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled as the ownership search completed')
    using search = vi.spyOn(ownership, 'isPlaylistOwnedByChannel').mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(confirmPlaylistWriteTarget(target, channel, controller.signal)).rejects.toBe(
      reason,
    )
    expect(search.mock.calls).toStrictEqual([[target, channel.youtubeClient, controller.signal]])
    expect(liked).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledLiked), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during the Liked videos lookup')
    owned.mockResolvedValueOnce(success({ items: [] }))
    liked.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.LIKED_PLAYLIST_ID_UNAVAILABLE))
    })

    await expect(confirmPlaylistWriteTarget(target, channel, controller.signal)).rejects.toBe(
      reason,
    )
    expect(owned).toHaveBeenCalledTimes(1)
    expect(liked).toHaveBeenCalledTimes(1)
  })
})

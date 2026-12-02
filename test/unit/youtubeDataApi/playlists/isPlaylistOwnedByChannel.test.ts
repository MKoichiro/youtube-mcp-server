import { youtube } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchOwnedPlaylistIdsPage } from '#src/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage'
import { isPlaylistOwnedByChannel } from '#src/youtubeDataApi/playlists/isPlaylistOwnedByChannel'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { isPlaylistOwnedByChannelSuite } from '#test/cases/unit/youtubeDataApi/playlists/isPlaylistOwnedByChannel'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage', () => ({
  fetchOwnedPlaylistIdsPage: vi.fn(),
}))

const cases = isPlaylistOwnedByChannelSuite.cases
const fetchPage = vi.mocked(fetchOwnedPlaylistIdsPage)
const youtubeClient = youtube({ version: 'v3' })
const target = 'target_123'

beforeEach(() => {
  fetchPage.mockReset()
})

describe('isPlaylistOwnedByChannel', () => {
  it(caseTitle(cases.firstPage), async () => {
    const { signal } = new AbortController()
    fetchPage.mockResolvedValueOnce(success({ items: [{ id: target }], nextPageToken: 'unused' }))

    expect(await isPlaylistOwnedByChannel(target, youtubeClient, signal)).toStrictEqual(
      success(true),
    )
    expect(fetchPage.mock.calls).toStrictEqual([[undefined, youtubeClient, signal]])
  })

  it(caseTitle(cases.laterPage), async () => {
    const { signal } = new AbortController()
    fetchPage
      .mockResolvedValueOnce(success({ items: [{ id: target + '0' }], nextPageToken: 'second' }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'third' }))
      .mockResolvedValueOnce(
        success({ items: [{ id: 'other' }, { id: target }], nextPageToken: 'unused' }),
      )

    expect(await isPlaylistOwnedByChannel(target, youtubeClient, signal)).toStrictEqual(
      success(true),
    )
    expect(fetchPage.mock.calls).toStrictEqual([
      [undefined, youtubeClient, signal],
      ['second', youtubeClient, signal],
      ['third', youtubeClient, signal],
    ])
  })

  it.each(caseRows(cases.missing, { omitted: {}, explicit: { nextPageToken: null } }))(
    '$name',
    async ({ data }) => {
      const { signal } = new AbortController()
      fetchPage
        .mockResolvedValueOnce(success({ items: [], nextPageToken: 'last' }))
        .mockResolvedValueOnce(success({ items: [{ id: 'other' }], ...data }))

      expect(await isPlaylistOwnedByChannel(target, youtubeClient, signal)).toStrictEqual(
        success(false),
      )
      expect(fetchPage.mock.calls).toStrictEqual([
        [undefined, youtubeClient, signal],
        ['last', youtubeClient, signal],
      ])
    },
  )

  it.each(caseRows(cases.cycle, { immediate: ['a', 'a'], earlier: ['a', 'b', 'a'] }))(
    '$name',
    async ({ data: tokens }) => {
      const { signal } = new AbortController()
      for (const nextPageToken of tokens) {
        fetchPage.mockResolvedValueOnce(success({ items: [], nextPageToken }))
      }

      const result = await isPlaylistOwnedByChannel(target, youtubeClient, signal)

      expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006)
      expect(fetchPage.mock.calls.map(([token]) => token)).toStrictEqual([
        undefined,
        ...tokens.slice(0, -1),
      ])
    },
  )

  it(caseTitle(cases.pageFailure), async () => {
    const { signal } = new AbortController()
    const error = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'second' }))
      .mockResolvedValueOnce(error)

    expect(await isPlaylistOwnedByChannel(target, youtubeClient, signal)).toBe(error)
    expect(fetchPage.mock.calls).toStrictEqual([
      [undefined, youtubeClient, signal],
      ['second', youtubeClient, signal],
    ])
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const reason = new Error('Cancelled before the search')

    await expect(
      isPlaylistOwnedByChannel(target, youtubeClient, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelledPage, {
      match: success({ items: [{ id: target }] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during the page request')
    fetchPage.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(data)
    })

    await expect(isPlaylistOwnedByChannel(target, youtubeClient, controller.signal)).rejects.toBe(
      reason,
    )
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })
})

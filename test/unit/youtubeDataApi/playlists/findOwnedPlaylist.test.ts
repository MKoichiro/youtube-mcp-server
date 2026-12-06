import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { findOwnedPlaylist } from '#src/youtubeDataApi/playlists/findOwnedPlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { findOwnedPlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/findOwnedPlaylist'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

interface CountsPage {
  items: { id: string; contentDetails: { itemCount: number } }[]
  nextPageToken?: string | null
}

const cases = findOwnedPlaylistSuite.cases
const fetchPage = vi.fn<(pageToken: string | undefined) => Promise<Result<CountsPage>>>()
const target = 'PLtarget'

beforeEach(() => {
  fetchPage.mockReset()
})

describe('findOwnedPlaylist', () => {
  it.each(caseRows(cases.match, { zero: 0, populated: 7 }))('$name', async ({ data: count }) => {
    const row = { id: target, contentDetails: { itemCount: count } }
    const other = { id: target + '0', contentDetails: { itemCount: 20 } }
    fetchPage
      .mockResolvedValueOnce(success({ items: [other], nextPageToken: 'second' }))
      .mockResolvedValueOnce(success({ items: [other, row], nextPageToken: 'unused' }))

    const result = await findOwnedPlaylist(target, fetchPage, new AbortController().signal)

    expect(result).toStrictEqual(success(row))
    expect(fetchPage.mock.calls).toStrictEqual([[undefined], ['second']])
  })

  it(caseTitle(cases.missing), async () => {
    fetchPage
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'last' }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: null }))

    expect(await findOwnedPlaylist(target, fetchPage, new AbortController().signal)).toStrictEqual(
      success(null),
    )
    expect(fetchPage.mock.calls).toStrictEqual([[undefined], ['last']])
  })

  it(caseTitle(cases.failure), async () => {
    const error = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage
      .mockResolvedValueOnce(success({ items: [], nextPageToken: 'second' }))
      .mockResolvedValueOnce(error)

    expect(await findOwnedPlaylist(target, fetchPage, new AbortController().signal)).toBe(error)
    expect(fetchPage.mock.calls).toStrictEqual([[undefined], ['second']])
  })

  it(caseTitle(cases.cycle), async () => {
    for (const nextPageToken of ['a', 'b', 'a']) {
      fetchPage.mockResolvedValueOnce(success({ items: [], nextPageToken }))
    }

    const result = await findOwnedPlaylist(target, fetchPage, new AbortController().signal)

    expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006)
    expect(fetchPage.mock.calls).toStrictEqual([[undefined], ['a'], ['b']])
  })

  it(caseTitle(cases.cancelled), async () => {
    const controller = new AbortController()
    const reason = new Error('Cancelled while reading an owned playlist page')
    fetchPage.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(success({ items: [{ id: target, contentDetails: { itemCount: 0 } }] }))
    })

    await expect(findOwnedPlaylist(target, fetchPage, controller.signal)).rejects.toBe(reason)
    expect(fetchPage.mock.calls).toStrictEqual([[undefined]])
  })
})

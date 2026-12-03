import { youtube } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistItemCandidates } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidates'
import { fetchPlaylistItemCandidatesPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchPlaylistItemCandidatesSuite } from '#test/cases/unit/youtubeDataApi/playlists/fetchPlaylistItemCandidates'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage')

const cases = fetchPlaylistItemCandidatesSuite.cases
const fetchPage = vi.mocked(fetchPlaylistItemCandidatesPage)
const request = { playlistId: 'PLstudy', videoId: YTF.VIDEO_ID.DEFAULT }
const client = youtube({ version: 'v3' })
const signal = new AbortController().signal
const first = {
  playlistItemId: 'entry-A',
  playlistPosition: 7,
  videoId: request.videoId,
  title: 'Practice',
}
const second = { ...first, playlistItemId: 'entry-B', playlistPosition: 2, title: null }
const sameId = { ...second, playlistItemId: first.playlistItemId }
const samePosition = { ...second, playlistPosition: first.playlistPosition }
const tokens = ['Second +/=', 'Third 表', 'Fourth'] as const

beforeEach(() => {
  fetchPage.mockReset()
})

describe('fetchPlaylistItemCandidates', () => {
  it.each(
    caseRows(cases.single, {
      empty: [],
      populated: [first, second],
    }),
  )('$name', async ({ data: items }) => {
    const result = await fetchPlaylistItemCandidates(
      request,
      { items, nextPageToken: null },
      client,
      'api-key',
      signal,
    )
    expect(result).toStrictEqual(success(items))
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.pages, {
      key: { authMethod: 'api-key', initialItems: [first] },
      oauth: { authMethod: 'oauth', initialItems: [] },
    } as const),
  )('$name', async ({ data: { authMethod, initialItems } }) => {
    const full = Array.from({ length: 50 }, (_, index) => ({
      ...first,
      playlistItemId: 'entry-' + String(index),
      playlistPosition: 60 - index,
    }))
    fetchPage
      .mockResolvedValueOnce(success({ items: full, nextPageToken: tokens[1] }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: tokens[2] }))
      .mockResolvedValueOnce(success({ items: [second], nextPageToken: null }))

    const result = await fetchPlaylistItemCandidates(
      request,
      { items: initialItems, nextPageToken: tokens[0] },
      client,
      authMethod,
      signal,
    )
    expect(result).toStrictEqual(success([...initialItems, ...full, second]))
    expect(fetchPage.mock.calls).toHaveLength(tokens.length)
    for (const [index, token] of tokens.entries()) {
      const call = fetchPage.mock.calls[index]!
      expect(call[0]).toStrictEqual({ ...request, pageToken: token })
      expect(call[1]).toBe(client)
      expect(call[2]).toBe(authMethod)
      expect(call[3]).toBe(signal)
    }
  })

  it.each(
    caseRows(cases.duplicates, {
      firstId: [[first, sameId]],
      firstPosition: [[first, samePosition]],
      laterId: [[], [first, sameId]],
      laterPosition: [[], [first, samePosition]],
      acrossId: [[first], [], [sameId]],
      acrossPosition: [[first], [], [samePosition]],
    } as const),
  )('$name', async ({ data: [initialItems, ...laterPages] }) => {
    for (const [index, items] of laterPages.entries()) {
      fetchPage.mockResolvedValueOnce(success({ items, nextPageToken: tokens[index + 1]! }))
    }
    const result = await fetchPlaylistItemCandidates(
      request,
      { items: initialItems, nextPageToken: tokens[0] },
      client,
      'oauth',
      signal,
    )
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expect(fetchPage.mock.calls.map(([page]) => page.pageToken)).toStrictEqual(
      tokens.slice(0, laterPages.length),
    )
  })

  it.each(
    caseRows(cases.cycle, {
      immediate: [tokens[0]],
      earlier: [tokens[1], tokens[0]],
    }),
  )('$name', async ({ data: nextTokens }) => {
    for (const nextPageToken of nextTokens) {
      fetchPage.mockResolvedValueOnce(success({ items: [], nextPageToken }))
    }
    const result = await fetchPlaylistItemCandidates(
      request,
      { items: [first], nextPageToken: tokens[0] },
      client,
      'api-key',
      signal,
    )
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expect(fetchPage.mock.calls.map(([page]) => page.pageToken)).toStrictEqual(
      tokens.slice(0, nextTokens.length),
    )
  })

  it(caseTitle(cases.failure), async () => {
    const original = failure(EN.YOUTUBE_NETWORK_ERROR)
    fetchPage
      .mockResolvedValueOnce(success({ items: [second], nextPageToken: tokens[1] }))
      .mockResolvedValueOnce(original)
    const result = await fetchPlaylistItemCandidates(
      request,
      { items: [first], nextPageToken: tokens[0] },
      client,
      'oauth',
      signal,
    )
    expect(result).toBe(original)
    expect(fetchPage.mock.calls.map(([page]) => page.pageToken)).toStrictEqual(tokens.slice(0, 2))
  })

  it.each(
    caseRows(cases.alreadyAborted, {
      final: null,
      continued: tokens[0],
    }),
  )('$name', async ({ data: nextPageToken }) => {
    const reason = new Error('Cancelled before the search')
    await expect(
      fetchPlaylistItemCandidates(
        request,
        { items: [first], nextPageToken },
        client,
        'api-key',
        AbortSignal.abort(reason),
      ),
    ).rejects.toBe(reason)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      final: success({ items: [second], nextPageToken: null }),
      continued: success({ items: [second], nextPageToken: tokens[1] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data: response }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during a continuation')
    fetchPage.mockResolvedValueOnce(response)
    const pending = fetchPlaylistItemCandidates(
      request,
      { items: [first], nextPageToken: tokens[0] },
      client,
      'oauth',
      controller.signal,
    )
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { ...request, pageToken: tokens[0] },
      client,
      'oauth',
      controller.signal,
    )
  })
})

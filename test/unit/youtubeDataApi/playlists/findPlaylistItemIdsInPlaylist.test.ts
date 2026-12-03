import { youtube } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { fetchPlaylistItemMembershipPage } from '#src/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage'
import { findPlaylistItemIdsInPlaylist } from '#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { findPlaylistItemIdsInPlaylistSuite } from '#test/cases/unit/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage')

const cases = findPlaylistItemIdsInPlaylistSuite.cases
const fetchPage = vi.mocked(fetchPlaylistItemMembershipPage)
const client = youtube({ version: 'v3' })
const signal = new AbortController().signal
const playlistId = 'PLstudy'
const inPlaylist = { playlistId }
const elsewhere = { playlistId: 'PLother' }
const first = { id: 'item.C_12-xy', snippet: inPlaylist }
const second = { id: 'second', snippet: inPlaylist }
const other = { id: 'other-item', snippet: elsewhere }
const last = { id: 'final-entry', snippet: inPlaylist }
const batch = [first.id, second.id, other.id, ...Array.from({ length: 47 }, (_, i) => 'entry-' + i)]
const tokens = [' next +/=', '次のページ'] as const

beforeEach(() => {
  fetchPage.mockReset()
})

describe('findPlaylistItemIdsInPlaylist', () => {
  it(caseTitle(cases.emptyInput), async () => {
    expect(
      await findPlaylistItemIdsInPlaylist(playlistId, new Set(), client, signal),
    ).toStrictEqual(success(new Set()))
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.onePage, {
      missing: { rows: [], expected: [] },
      elsewhere: { rows: [other], expected: [] },
      mixed: { rows: [other, second, first], expected: [first.id, second.id] },
    }),
  )('$name', async ({ data: { rows, expected } }) => {
    fetchPage.mockResolvedValueOnce(success({ items: rows }))
    const result = await findPlaylistItemIdsInPlaylist(playlistId, new Set(batch), client, signal)
    expect(result).toStrictEqual(success(new Set(expected)))
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(batch, undefined, client, signal)
  })

  it(caseTitle(cases.batches), async () => {
    const ids = new Set([...batch, last.id])
    fetchPage
      .mockResolvedValueOnce(success({ items: [other, first], nextPageToken: tokens[0] }))
      .mockResolvedValueOnce(success({ items: [], nextPageToken: tokens[1] }))
      .mockResolvedValueOnce(success({ items: [second], nextPageToken: null }))
      .mockResolvedValueOnce(success({ items: [last], nextPageToken: tokens[0] }))
      .mockResolvedValueOnce(success({ items: [] }))

    const result = await findPlaylistItemIdsInPlaylist(playlistId, ids, client, signal)
    expect(result).toStrictEqual(success(new Set([first.id, second.id, last.id])))
    expect(fetchPage.mock.calls.map(([ids, token]) => [ids, token])).toStrictEqual([
      [batch, undefined],
      [batch, tokens[0]],
      [batch, tokens[1]],
      [[last.id], undefined],
      [[last.id], tokens[0]],
    ])
    for (const [, , receivedClient, receivedSignal] of fetchPage.mock.calls) {
      expect(receivedClient).toBe(client)
      expect(receivedSignal).toBe(signal)
    }
  })

  it.each(
    caseRows(cases.repeatedId, {
      targetTwice: { initial: first, repeated: first },
      otherThenTarget: { initial: other, repeated: { ...other, snippet: inPlaylist } },
      targetThenOther: { initial: first, repeated: { ...first, snippet: elsewhere } },
    }),
  )('$name', async ({ data: { initial, repeated } }) => {
    fetchPage
      .mockResolvedValueOnce(success({ items: [initial], nextPageToken: tokens[0] }))
      .mockResolvedValueOnce(success({ items: [repeated], nextPageToken: tokens[1] }))
    const result = await findPlaylistItemIdsInPlaylist(
      playlistId,
      new Set([...batch, last.id]),
      client,
      signal,
    )
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expect(fetchPage.mock.calls.map(([ids, token]) => [ids, token])).toStrictEqual([
      [batch, undefined],
      [batch, tokens[0]],
    ])
  })

  it.each(
    caseRows(cases.tokenCycle, {
      immediate: [tokens[0], tokens[0]],
      earlier: [tokens[0], tokens[1], tokens[0]],
    } as const),
  )('$name', async ({ data: nextTokens }) => {
    fetchPage.mockResolvedValueOnce(success({ items: [first], nextPageToken: nextTokens[0] }))
    for (const token of nextTokens.slice(1)) {
      fetchPage.mockResolvedValueOnce(success({ items: [], nextPageToken: token }))
    }
    const result = await findPlaylistItemIdsInPlaylist(
      playlistId,
      new Set([...batch, last.id]),
      client,
      signal,
    )
    expect(expectFailureResult(result).code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expect(fetchPage.mock.calls.map(([ids, token]) => [ids, token])).toStrictEqual(
      [undefined, ...nextTokens.slice(0, -1)].map((token) => [batch, token]),
    )
  })

  it.each(
    caseRows(cases.readFailure, {
      firstBatch: false,
      finalBatch: true,
    }),
  )('$name', async ({ data: finalBatch }) => {
    const original = failure(EN.YOUTUBE_NETWORK_ERROR)
    if (finalBatch) {
      fetchPage.mockResolvedValueOnce(success({ items: [first] }))
    }
    fetchPage.mockResolvedValueOnce(original)
    const result = await findPlaylistItemIdsInPlaylist(
      playlistId,
      new Set([...batch, last.id]),
      client,
      signal,
    )
    expect(result).toBe(original)
    expect(result).not.toHaveProperty('data')
    expect(fetchPage.mock.calls.map(([ids, token]) => [ids, token])).toStrictEqual(
      finalBatch
        ? [
            [batch, undefined],
            [[last.id], undefined],
          ]
        : [[batch, undefined]],
    )
  })

  it(caseTitle(cases.preAborted), async () => {
    const reason = new Error('Cancelled before checking memberships')
    await expect(
      findPlaylistItemIdsInPlaylist(
        playlistId,
        new Set([first.id]),
        client,
        AbortSignal.abort(reason),
      ),
    ).rejects.toBe(reason)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelled, {
      final: success({ items: [first] }),
      continuation: success({ items: [first], nextPageToken: tokens[0] }),
      failure: failure(EN.YOUTUBE_NETWORK_ERROR),
    }),
  )('$name', async ({ data: response }) => {
    const controller = new AbortController()
    const reason = new Error('Cancelled during the lookup')
    fetchPage.mockResolvedValueOnce(response)
    const pending = findPlaylistItemIdsInPlaylist(
      playlistId,
      new Set([...batch, last.id]),
      client,
      controller.signal,
    )
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(batch, undefined, client, controller.signal)
  })
})

import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { lookupSubscriptions } from '#src/tools/checkMySubscriptions/lookupSubscriptions'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/fetchSubscriptionsPage'
import { parseSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/parseSubscriptionsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { lookupSubscriptionsSuite } from '#test/cases/unit/tools/checkMySubscriptions/lookupSubscriptions'
import { subscriberId } from '#test/fixtures/subscriptions'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/subscriptions/fetchSubscriptionsPage')

const cases = lookupSubscriptionsSuite.cases
const fetchPage = vi.mocked(fetchSubscriptionsPage)
const active = { channelId: subscriberId, youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY) }
const signal = new AbortController().signal
const ids = Array.from({ length: 50 }, (_, i) => 'UC' + String(i).padStart(22, '0'))
const [a, b, c, d] = [ids[0]!, ids[1]!, ids[2]!, ids[3]!]

/**
 * Builds a subscription row with distinct source, destination and registration IDs.
 *
 * @param id - Destination channel ID.
 * @returns A raw row for the selected subscriber.
 */
const row = (id: string) => ({
  id: 'sub-' + id,
  snippet: { channelId: subscriberId, resourceId: { kind: 'youtube#channel', channelId: id } },
})

/**
 * Applies the production parser before testing the group coordinator.
 *
 * @param items - Raw subscription rows.
 * @param nextPageToken - Optional continuation, absent for the last page.
 * @param totalResults - Optional total across pages.
 * @returns The page result including any ownership or row errors.
 */
const page = (items: unknown[], nextPageToken?: string, totalResults?: number) =>
  parseSubscriptionsPage({ items, nextPageToken, pageInfo: { totalResults } }, subscriberId, true)

beforeEach(() => {
  fetchPage.mockReset().mockResolvedValue(page([]))
})

describe('lookupSubscriptions', () => {
  it.each(
    caseRows(cases.split, {
      empty: { count: 0, groups: [] },
      below: { count: 1, groups: [[a]] },
      exact: { count: 2, groups: [[a, b]] },
      above: { count: 3, groups: [[a, b], [c]] },
      remainder: { count: 5, groups: [[a, b], [c, d], [ids[4]!]] },
      maximum: { count: 50, groups: [ids] },
    }),
  )('$name', async ({ data }) => {
    const targets = ids.slice(0, data.count)
    const res = await lookupSubscriptions(
      targets,
      active,
      false,
      signal,
      data.count === 50 ? undefined : 2,
    )
    assert(res.ok)
    expect(fetchPage.mock.calls).toStrictEqual(
      data.groups.map((channelIds) => [
        { kind: 'check', activeChannelId: subscriberId, channelIds, includeDescription: false },
        active.youtubeClient,
        signal,
      ]),
    )
    expect([...res.data.byChannelId]).toStrictEqual(targets.map((id) => [id, success(null)]))
    expect(res.data.pageError).toBeUndefined()
  })

  it.each(
    caseRows(cases.guard, {
      zero: { ids: [a], size: 0 },
      large: { ids: [a], size: 51 },
      fraction: { ids: [a], size: 1.5 },
      duplicate: { ids: [a, a], size: 1 },
    }),
  )('$name', async ({ data }) => {
    await expect(lookupSubscriptions(data.ids, active, true, signal, data.size)).rejects.toThrow(
      RangeError,
    )
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.complete), async () => {
    fetchPage.mockResolvedValueOnce(page([row(b)], 'next', 2)).mockResolvedValueOnce(page([row(a)]))
    const res = await lookupSubscriptions([a, b, c], active, true, signal)
    assert(res.ok)
    expect([...res.data.byChannelId.keys()]).toStrictEqual([b, a, c])
    expect(res.data.byChannelId.get(a)).toEqual(success(row(a)))
    expect(res.data.byChannelId.get(b)).toEqual(success(row(b)))
    expect(res.data.byChannelId.get(c)).toEqual(success(null))
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage.mock.calls[1]![0]).toStrictEqual({
      ...fetchPage.mock.calls[0]![0],
      pageToken: 'next',
    })
    expect(res.data.pageError).toBeUndefined()
  })

  it.each(
    caseRows(cases.incomplete, {
      timeout: {
        first: page([row(a)], 'next'),
        second: failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10000 } }),
        code: 3001,
      },
      network: {
        first: page([row(a)], 'next'),
        second: failure(EN.YOUTUBE_NETWORK_ERROR),
        code: 3002,
      },
      cycle: { first: page([row(a)], 'next'), second: page([row(b)], 'next'), code: 3006 },
      noProgress: { first: page([row(a)], 'next'), second: page([], 'other'), code: 3006 },
      invalidOnly: {
        first: page([row(a)], 'next'),
        second: page([{ ...row(b), id: '' }], 'other'),
        code: 3006,
      },
      total: { first: page([row(a)], 'next', 3), second: page([row(b)]), code: 3006 },
      changed: {
        first: page([row(a)], 'next', 3),
        second: page([row(b)], undefined, 2),
        code: 3006,
      },
      excess: { first: page([row(a)], 'next', 4), second: null, code: 3006 },
      under: { first: page([row(a)], undefined, 0), second: null, code: 3006 },
    }),
  )('$name', async ({ data }) => {
    fetchPage.mockResolvedValueOnce(data.first)
    if (data.second) {
      fetchPage.mockResolvedValueOnce(data.second)
    }
    fetchPage.mockResolvedValueOnce(page([row(d)]))
    const res = await lookupSubscriptions([a, b, c, d], active, true, signal, 3)
    assert(res.ok)
    const { byChannelId, pageError } = res.data
    expect(byChannelId.get(a)).toEqual(success(row(a)))
    expect(byChannelId.get(c)).toMatchObject({ ok: false, error: { code: data.code } })
    expect(byChannelId.get(d)).toEqual(success(row(d)))
    expect(pageError?.code).toBe(data.code)
    expect(fetchPage).toHaveBeenCalledTimes(data.second ? 3 : 2)
    expect(fetchPage.mock.calls.at(-1)?.[0]).toMatchObject({ kind: 'check', channelIds: [d] })
  })

  it.each(
    caseRows(cases.ambiguous, { foreign: row(c), repeated: row(a), unidentified: { id: 'bad' } }),
  )('$name', async ({ data }) => {
    fetchPage
      .mockResolvedValueOnce(page([row(a)], 'next'))
      .mockResolvedValueOnce(page([data]))
      .mockResolvedValueOnce(page([row(c)]))
    const res = await lookupSubscriptions([a, b, c], active, true, signal, 2)
    assert(res.ok)
    for (const id of [a, b]) {
      expect(res.data.byChannelId.get(id)).toMatchObject({ ok: false, error: { code: 3006 } })
    }
    expect(res.data.byChannelId.get(c)).toEqual(success(row(c)))
    expect(fetchPage).toHaveBeenCalledTimes(3)
  })

  it(caseTitle(cases.identified), async () => {
    fetchPage.mockResolvedValueOnce(page([{ ...row(b), id: '' }, row(a)], undefined, 2))
    const res = await lookupSubscriptions([a, b, c], active, true, signal)
    assert(res.ok)
    expect(res.data.byChannelId.get(a)).toEqual(success(row(a)))
    expect(res.data.byChannelId.get(b)).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(res.data.byChannelId.get(c)).toEqual(success(null))
  })

  it(caseTitle(cases.identity), async () => {
    fetchPage
      .mockResolvedValueOnce(page([row(a)]))
      .mockResolvedValueOnce(page([{ ...row(b), subscriberSnippet: { channelId: c } }]))
    const res = await lookupSubscriptions([a, b, c], active, true, signal, 1)
    expect(res).toMatchObject({ ok: false, error: { code: 3211 } })
    expect(res).not.toHaveProperty('data')
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.abort), async () => {
    const caller = new AbortController()
    fetchPage.mockImplementationOnce(() => {
      caller.abort(new Error('cancel group'))
      return Promise.resolve(page([row(a)], 'next'))
    })
    await expect(lookupSubscriptions([a, b, c], active, true, caller.signal, 2)).rejects.toBe(
      caller.signal.reason,
    )
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })
})

import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ReadConnectedChannels } from '#src/auth/channelAccess/readConnectedChannels'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListConnectedChannels } from '#src/tools/listConnectedChannels/handleListConnectedChannels'
import { listConnectedChannelsOutputSchema } from '#src/tools/listConnectedChannels/schema/structuredContentSchema'
import { fetchChannelTitles } from '#src/youtubeDataApi/channels/fetchChannelTitles'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListConnectedChannelsSuite } from '#test/cases/unit/tools/listConnectedChannels/handleListConnectedChannels'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/channels/fetchChannelTitles')

const cases = handleListConnectedChannelsSuite.cases
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const read = vi.fn<ReadConnectedChannels>()
const lookup = vi.mocked(fetchChannelTitles)
const signal = new AbortController().signal
const ids = Array.from({ length: 51 }, (_, index) => `channel-${index + 1}`)
const registered = success({ channelIds: ids, activeChannelId: 'channel-1' })
const disconnected = success({ channelIds: [], activeChannelId: null })
const lookupFailure = failure(EN.YOUTUBE_RESPONSE_INVALID, {
  params: { details: [{ path: 'items', message: 'internal detail' }] },
})

beforeEach(() => {
  vi.resetAllMocks()
  read.mockResolvedValue(registered)
  lookup.mockImplementation((batch) =>
    Promise.resolve(success(new Map(batch.toReversed().map((id) => [id, `Title of ${id}`])))),
  )
})

describe('handleListConnectedChannels', () => {
  it.each(
    caseRows(cases.batches, {
      zero: { count: 0, requests: 0 },
      single: { count: 1, requests: 1 },
      full: { count: 50, requests: 1 },
      split: { count: 51, requests: 2 },
    }),
  )('$name', async ({ data: { count, requests } }) => {
    const channelIds = ids.slice(0, count)
    const activeChannelId = channelIds.at(-1) ?? null
    read.mockResolvedValue(success({ channelIds, activeChannelId }))

    const result = await handleListConnectedChannels(youtubeClient, read, signal)
    const expected = {
      activeChannelId,
      channels: channelIds.map((channelId) => ({
        channelId,
        channelTitle: `Title of ${channelId}`,
      })),
    }
    expect(result).toStrictEqual(success(expected))
    expect(listConnectedChannelsOutputSchema.parse(result.data)).toStrictEqual(expected)
    expect(read).toHaveBeenCalledTimes(count === 0 ? 1 : 2)
    expect(lookup).toHaveBeenCalledTimes(requests)
    const [firstRead, lastRead] = read.mock.invocationCallOrder
    for (let index = 0; index < requests; index++) {
      assert(firstRead !== undefined && lastRead !== undefined)
      expect(lookup).toHaveBeenNthCalledWith(
        index + 1,
        channelIds.slice(index * 50, (index + 1) * 50),
        youtubeClient,
        signal,
      )
      expect(lookup.mock.invocationCallOrder[index]).toBeGreaterThan(firstRead)
      expect(lookup.mock.invocationCallOrder[index]).toBeLessThan(lastRead)
    }
  })

  it(caseTitle(cases.missingTitle), async () => {
    lookup.mockResolvedValueOnce(success(new Map(ids.slice(0, 50).map((id) => [id, null]))))
    const result = await handleListConnectedChannels(youtubeClient, read, signal)
    assert(result.ok)
    expect(result.data).not.toHaveProperty('error')
    expect(result.data.channels).toHaveLength(51)
    expect(result.data.channels[0]).toStrictEqual({ channelId: 'channel-1', channelTitle: null })
    expect(result.data.channels[50]).toStrictEqual({
      channelId: 'channel-51',
      channelTitle: 'Title of channel-51',
    })
    expect(lookup).toHaveBeenCalledTimes(2)
  })

  it.each(caseRows(cases.failedLookup, { first: 1, second: 2 }))(
    '$name',
    async ({ data: failedBatch }) => {
      if (failedBatch === 2) {
        lookup.mockResolvedValueOnce(
          success(new Map(ids.slice(0, 50).map((id) => [id, 'Shared name']))),
        )
      }
      lookup.mockResolvedValueOnce(lookupFailure)
      const result = await handleListConnectedChannels(youtubeClient, read, signal)
      assert(!result.ok)
      expect(result.error).toBe(lookupFailure.error)
      const expected = {
        activeChannelId: 'channel-1',
        channels: ids.map((channelId, index) => ({
          channelId,
          channelTitle: failedBatch === 2 && index < 50 ? 'Shared name' : null,
        })),
        error: { code: 3006, message: 'Invalid YouTube API response.' },
      }
      expect(result.data).toStrictEqual(expected)
      expect(listConnectedChannelsOutputSchema.parse(result.data)).toStrictEqual(expected)
      expect(lookup).toHaveBeenCalledTimes(failedBatch)
      expect(read).toHaveBeenCalledTimes(2)
    },
  )

  it.each(
    caseRows(cases.currentSelection, {
      selection: ids,
      reordered: ids.toReversed(),
      removed: ['channel-51', 'channel-2'],
    }),
  )('$name', async ({ data: channelIds }) => {
    const activeChannelId = 'channel-51'
    read
      .mockResolvedValueOnce(registered)
      .mockResolvedValueOnce(success({ channelIds, activeChannelId }))
    const result = await handleListConnectedChannels(youtubeClient, read, signal)
    expect(result).toStrictEqual(
      success({
        activeChannelId,
        channels: channelIds.map((channelId) => ({
          channelId,
          channelTitle: `Title of ${channelId}`,
        })),
      }),
    )
    expect(lookup).toHaveBeenCalledTimes(2)
  })

  it.each(caseRows(cases.newRegistration, { normal: false, failed: true }))(
    '$name',
    async ({ data: failed }) => {
      read
        .mockResolvedValueOnce(registered)
        .mockResolvedValueOnce(
          success({ channelIds: ['channel-1', 'new-channel'], activeChannelId: 'new-channel' }),
        )
      if (failed) {
        lookup.mockResolvedValueOnce(lookupFailure)
      }
      const result = await handleListConnectedChannels(youtubeClient, read, signal)
      expect(result).toMatchObject({
        ok: false,
        error: { name: EN.AUTH_REGISTRATION_CHANGED, code: 3210 },
      })
      expect(result).not.toHaveProperty('data')
      expect(lookup).toHaveBeenCalledTimes(failed ? 1 : 2)
    },
  )

  it(caseTitle(cases.disconnected), async () => {
    read.mockResolvedValueOnce(registered).mockResolvedValueOnce(disconnected)
    lookup.mockResolvedValueOnce(lookupFailure)
    expect(await handleListConnectedChannels(youtubeClient, read, signal)).toStrictEqual(
      success({ activeChannelId: null, channels: [] }),
    )
    expect(lookup).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.storeFailure, {
      initial: { first: true, problem: failure(EN.AUTH_STORE_LOCKED) },
      revoking: { first: false, problem: failure(EN.AUTH_REVOCATION_IN_PROGRESS) },
      final: { first: false, problem: failure(EN.AUTH_STORE_UNAVAILABLE) },
    }),
  )('$name', async ({ data: { first, problem } }) => {
    if (!first) {
      read.mockResolvedValueOnce(registered)
      lookup.mockResolvedValueOnce(lookupFailure)
    }
    read.mockResolvedValueOnce(problem)
    expect(await handleListConnectedChannels(youtubeClient, read, signal)).toBe(problem)
    expect(read).toHaveBeenCalledTimes(first ? 1 : 2)
    expect(lookup).toHaveBeenCalledTimes(first ? 0 : 1)
  })

  it.each(
    caseRows(cases.cancelled, {
      before: { reads: 0, lookups: 0 },
      initial: { reads: 1, lookups: 0 },
      batch: { reads: 1, lookups: 1 },
      final: { reads: 2, lookups: 2 },
    }),
  )('$name', async ({ data: { reads, lookups } }) => {
    const controller = new AbortController()
    const reason = new Error('cancelled')
    if (reads === 0) {
      controller.abort(reason)
    } else if (lookups === 1) {
      lookup.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(lookupFailure)
      })
    } else {
      if (reads === 2) {
        read.mockResolvedValueOnce(registered)
      }
      read.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(registered)
      })
    }
    await expect(handleListConnectedChannels(youtubeClient, read, controller.signal)).rejects.toBe(
      reason,
    )
    expect(read).toHaveBeenCalledTimes(reads)
    expect(lookup).toHaveBeenCalledTimes(lookups)
  })
})

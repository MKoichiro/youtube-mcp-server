import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { handleGetChannelInfo } from '#src/tools/getChannelInfo/handleGetChannelInfo'
import { getChannelInfoOutputSchema } from '#src/tools/getChannelInfo/schema/structuredContentSchema'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetChannelInfoSuite } from '#test/cases/unit/tools/getChannelInfo/handleGetChannelInfo'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')

const cases = handleGetChannelInfoSuite.cases
const client = createYoutubeClient(YTF.API_KEY.DUMMY)
const request = vi.mocked(requestYoutubeApi)
const signal = new AbortController().signal
const ids = Array.from({ length: 50 }, (_, i) => 'UC' + String(i).padStart(22, '0'))
const [id, second, third] = [ids[0]!, ids[1]!, ids[2]!]
const handles = Array.from({ length: 11 }, (_, i) => '@walk' + i)
const single = success({ items: [{ id, snippet: { title: 'Walks' } }] })
const empty = success({ items: [] })
const timeout = failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10000 } })

/**
 * Holds one mocked API response until the test chooses its completion order.
 *
 * @returns A response promise and its resolver.
 */
const deferred = () => {
  let resolve!: (value: Result<unknown>) => void
  const promise = new Promise<Result<unknown>>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => {
  request.mockReset().mockResolvedValue(empty)
})

describe('handleGetChannelInfo', () => {
  it(caseTitle(cases.invalid), async () => {
    const channels = ['京都散歩', 'youtube.com/user/walk', '']
    const result = await handleGetChannelInfo({ channels }, client, signal)
    assert(result.ok)
    expect(result.data.results).toMatchObject(
      channels.map((input) => ({ input, result: null, error: { code: 2009 } })),
    )
    expect(request).not.toHaveBeenCalled()
  })
  it(caseTitle(cases.overflow), async () => {
    const result = await handleGetChannelInfo({ channels: [id, ...handles] }, client, signal)
    expect(result).toMatchObject({ ok: false, error: { code: 2016 } })
    expect(result).not.toHaveProperty('data')
    expect(request).not.toHaveBeenCalled()
  })
  it(caseTitle(cases.aliases), async () => {
    request.mockResolvedValueOnce(
      success({
        items: [
          {
            id,
            snippet: { description: '京都' },
            localizations: { en: { title: 'Walks', description: 'Kyoto' } },
            contentDetails: { relatedPlaylists: { likes: 'LL' } },
          },
        ],
      }),
    )
    const channels = [id, '@walk', 'youtube.com/%40walk/videos', 'youtube.com/channel/' + id, id]
    const result = await handleGetChannelInfo(
      { channels, includeLocalizations: true, descriptionMaxChars: 1 },
      client,
      signal,
    )
    assert(result.ok)
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      authMethod: 'api-key',
      method: 'channels.list',
      hasPageToken: false,
    })
    expect(result.data.results).toMatchObject(
      channels.map((input) => ({
        input,
        error: null,
        result: {
          channelId: id,
          description: '京',
          descriptionTruncated: true,
          localizations: { en: { title: 'Walks', description: 'K', descriptionTruncated: true } },
        },
      })),
    )
    expect(result.data.results[0]?.result).not.toBe(result.data.results[1]?.result)
    expect(getChannelInfoOutputSchema.parse(result.data)).toStrictEqual(result.data)
  })
  it(caseTitle(cases.order), async () => {
    const first = deferred()
    request
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(success({ items: [{ id, snippet: { title: 'Other' } }] }))
    const call = handleGetChannelInfo({ channels: ['@walk', id, '@Walk'] }, client, signal)
    expect(request).toHaveBeenCalledTimes(2)
    first.resolve(single)
    const result = await call
    assert(result.ok)
    expect(result.data.results.map((row) => row.result?.title)).toStrictEqual([
      'Walks',
      'Walks',
      'Walks',
    ])
    expect(request).toHaveBeenCalledTimes(2)
  })
  it(caseTitle(cases.slots), async () => {
    const waiting = Array.from({ length: 6 }, () => deferred())
    for (const entry of waiting) {
      request.mockReturnValueOnce(entry.promise)
    }
    const channels = handles.slice(0, 6)
    const call = handleGetChannelInfo({ channels }, client, signal)
    expect(request).toHaveBeenCalledTimes(5)
    waiting[2]!.resolve(success({ items: [{ id: third }] }))
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(6))
    for (const index of [5, 4, 3, 1, 0]) {
      waiting[index]!.resolve(index === 1 ? timeout : success({ items: [{ id: ids[index] }] }))
    }
    const result = await call
    assert(!result.ok && result.data)
    expect(result.error).toBe(timeout.error)
    expect(result.data.results.map((row) => row.input)).toStrictEqual(channels)
    expect(
      result.data.results.map((row) => row.result?.channelId ?? row.error?.code),
    ).toStrictEqual([id, 3001, third, ...ids.slice(3, 6)])
    expect(getChannelInfoOutputSchema.parse(result.data)).toStrictEqual(result.data)
  })
  it(caseTitle(cases.isolation), async () => {
    const waiting = deferred()
    request.mockReturnValue(waiting.promise)
    const calls = Array.from({ length: 2 }, () =>
      handleGetChannelInfo({ channels: handles.slice(0, 6) }, client, signal),
    )
    expect(request).toHaveBeenCalledTimes(10)
    waiting.resolve(empty)
    const outcomes = await Promise.all(calls)
    expect(outcomes.every((outcome) => outcome.ok)).toBe(true)
    expect(request).toHaveBeenCalledTimes(12)
  })
  it(caseTitle(cases.cancelled), async () => {
    const controller = new AbortController()
    const waiting = deferred()
    request.mockReturnValue(waiting.promise)
    const call = handleGetChannelInfo(
      { channels: [id, ...handles.slice(0, 6)] },
      client,
      controller.signal,
    )
    expect(request).toHaveBeenCalledTimes(5)
    expect(request.mock.calls.every(([, s]) => s === controller.signal)).toBe(true)
    const reason = new Error('stop')
    controller.abort(reason)
    waiting.resolve(timeout)
    await expect(call).rejects.toBe(reason)
    expect(request).toHaveBeenCalledTimes(5)
  })
  it(caseTitle(cases.maximum), async () => {
    for (const id of ids.slice(40)) {
      request.mockResolvedValueOnce(success({ items: [{ id }] }))
    }
    request.mockResolvedValueOnce(
      success({
        items: ids
          .slice(0, 40)
          .toReversed()
          .map((id) => ({ id })),
      }),
    )
    const result = await handleGetChannelInfo(
      { channels: [...ids.slice(0, 40), ...handles.slice(0, 10)] },
      client,
      signal,
    )
    assert(result.ok)
    expect(result.data.results.map((row) => row.result?.channelId)).toStrictEqual(ids)
    expect(request).toHaveBeenCalledTimes(11)
  })
  it(caseTitle(cases.firstFailure), async () => {
    request
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(failure(EN.YOUTUBE_NETWORK_ERROR))
      .mockResolvedValueOnce(timeout)
    const result = await handleGetChannelInfo(
      { channels: ['bad', '@none', id, '@other', id] },
      client,
      signal,
    )
    assert(!result.ok && result.data)
    expect(result.error).toBe(timeout.error)
    expect(result.data.results.map((row) => row.error?.code)).toStrictEqual([
      2009, 3235, 3001, 3002, 3001,
    ])
    expect(request).toHaveBeenCalledTimes(3)
  })
  it.each(
    caseRows(cases.partial, {
      row: {
        response: success({ items: [{ id: second }, { id: third, statistics: { viewCount: 1 } }] }),
        codes: [null, null, 3006],
      },
      page: { response: success({ items: [{ id: second }, {}] }), codes: [null, 3006, 3006] },
      transport: { response: failure(EN.YOUTUBE_NETWORK_ERROR), codes: [null, 3002, 3002] },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValueOnce(single).mockResolvedValueOnce(data.response)
    const result = await handleGetChannelInfo(
      { channels: ['@walk', second, third] },
      client,
      signal,
    )
    assert(!result.ok && result.data)
    expect(result.data.results[0]?.result?.title).toBe('Walks')
    expect(result.data.results.map((row) => row.error?.code ?? null)).toStrictEqual(data.codes)
    expect(request).toHaveBeenCalledTimes(2)
  })
  it(caseTitle(cases.empty), async () => {
    const result = await handleGetChannelInfo({ channels: ['@none', id] }, client, signal)
    assert(result.ok)
    expect(result.data.results.map((row) => row.error?.code)).toStrictEqual([3235, 3235])
    expect(request).toHaveBeenCalledTimes(2)
  })
})

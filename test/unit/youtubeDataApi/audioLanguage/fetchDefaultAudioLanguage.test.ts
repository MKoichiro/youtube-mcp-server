import { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#src/result/index'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi, type YoutubeApiCall } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchDefaultAudioLanguageSuite } from '#test/cases/unit/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')
const request = vi.mocked(requestYoutubeApi)
const cases = fetchDefaultAudioLanguageSuite.cases
const id = YTF.VIDEO_ID.DEFAULT

/**
 * Creates an isolated audio language lookup with a guarded SDK client.
 *
 * @returns The list spy, controller, and lookup function.
 */
const setup = () => {
  const client = createYoutubeClient(YTF.API_KEY.DUMMY)
  const videos: {
    /**
     * Describes the streaming SDK call used by the audio language lookup.
     *
     * @param params - Request parameters for one video.
     * @param options - Stream and cancellation options for the SDK call.
     * @returns A promise resolving to the SDK response stream.
     * @throws Rejects if the SDK call fails.
     */
    list: (
      params: youtube_v3.Params$Resource$Videos$List,
      options: StreamMethodOptions,
    ) => ReturnType<YoutubeApiCall>
  } = client.videos
  const list = vi.spyOn(videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  const controller = new AbortController()
  return {
    list,
    controller,
    /**
     * Runs the default audio language lookup for the fixture video.
     *
     * @returns A promise resolving to the language lookup result.
     * @throws Rejects if the request is cancelled.
     */
    fetchLanguage: () => fetchDefaultAudioLanguage(id, client, controller.signal),
  }
}

beforeEach(() => {
  request.mockReset()
})

describe('fetchDefaultAudioLanguage', () => {
  it(caseTitle(cases.request), async () => {
    const { list, controller, fetchLanguage } = setup()
    const options: StreamMethodOptions = { retry: false, responseType: 'stream' }
    const response = { status: 200, data: Readable.from([]) }
    list.mockResolvedValue(response)
    request.mockImplementation(async (call) => {
      expect(await call(options)).toBe(response)
      return success({
        items: [{ id, snippet: { defaultAudioLanguage: '  en-US ', defaultLanguage: 'ja' } }],
      })
    })
    await expect(fetchLanguage()).resolves.toStrictEqual(success('en-US'))
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(Function), controller.signal)
    expect(list).toHaveBeenCalledExactlyOnceWith(
      { id: [id], part: ['id', 'snippet'], fields: 'items(id,snippet/defaultAudioLanguage)' },
      options,
    )
    expect(list.mock.calls[0]?.[1]).toBe(options)
  })

  it.each(
    caseRows(cases.missing, {
      video: { items: [] },
      snippet: { items: [{ id }] },
      nullSnippet: { items: [{ id, snippet: null }] },
      field: { items: [{ id, snippet: { defaultLanguage: 'ja' } }] },
      nullField: { items: [{ id, snippet: { defaultAudioLanguage: null } }] },
      blank: { items: [{ id, snippet: { defaultAudioLanguage: '  ' } }] },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValue(success(data))
    await expect(setup().fetchLanguage()).resolves.toStrictEqual(success(null))
  })

  it.each(
    caseRows(cases.invalid, {
      items: { body: {}, path: '$.items' },
      itemsType: { body: { items: null }, path: '$.items' },
      id: { body: { items: [{ id: YTF.VIDEO_ID.MISSING }] }, path: '$.items.0.id' },
      missingId: {
        body: { items: [{ snippet: { defaultAudioLanguage: 'en' } }] },
        path: '$.items.0.id',
      },
      duplicate: { body: { items: [{ id }, { id }] }, path: '$.items' },
      snippet: { body: { items: [{ id, snippet: 7 }] }, path: '$.items.0.snippet' },
      language: {
        body: { items: [{ id, snippet: { defaultAudioLanguage: 7 } }] },
        path: '$.items.0.snippet.defaultAudioLanguage',
      },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValue(success(data.body))
    await expect(setup().fetchLanguage()).resolves.toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_RESPONSE_INVALID', params: { details: [{ path: data.path }] } },
    })
  })

  it(caseTitle(cases.failure), async () => {
    const failureResult = failure('YOUTUBE_NETWORK_ERROR')
    request.mockResolvedValue(failureResult)
    await expect(setup().fetchLanguage()).resolves.toBe(failureResult)
  })

  it(caseTitle(cases.abort), async () => {
    const { controller, fetchLanguage } = setup()
    const reason = new Error('cancelled')
    request.mockImplementation(() => {
      controller.abort(reason)
      return Promise.resolve(failure('YOUTUBE_NETWORK_ERROR'))
    })
    await expect(fetchLanguage()).rejects.toBe(reason)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'

const videoId = 'dQw4w9WgXcQ'
const apiKey = 'test-api-key'
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('fetchVideoInfo', () => {
  it('returns the response JSON unchanged', async () => {
    const responseBody = {
      items: [{ id: videoId, snippet: { title: 'Test video' } }],
    }

    // 準備：fetch が返す応答を決める．
    fetchMock.mockResolvedValue(Response.json(responseBody))

    // 実行：テスト対象の関数を呼ぶ．
    const result = await fetchVideoInfo(videoId, apiKey)

    // 確認：戻り値と呼び出し回数を調べる．
    expect(result).toEqual(responseBody)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('sends a GET request with the expected endpoint and parameters', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))

    await fetchVideoInfo(videoId, apiKey)

    const call = fetchMock.mock.calls[0]
    if (!call) {
      throw new Error('fetch was not called')
    }
    const [input, options] = call
    const request = new Request(input, options)
    const url = new URL(request.url)

    expect(request.method).toBe('GET')
    expect(url.origin).toBe('https://www.googleapis.com')
    expect(url.pathname).toBe('/youtube/v3/videos')
    expect(url.searchParams.get('id')).toBe(videoId)
    expect(url.searchParams.get('key')).toBe(apiKey)
    const parts = (url.searchParams.get('part') ?? '').split(',')
    expect(parts).toEqual(expect.arrayContaining(['snippet', 'contentDetails']))
  })

  it('throws an error for an unsuccessful HTTP response', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, statusText: 'Forbidden' }))

    await expect(fetchVideoInfo(videoId, apiKey)).rejects.toThrow('403')
  })

  it('propagates network errors', async () => {
    const error = new TypeError('Network failure')
    fetchMock.mockRejectedValue(error)

    await expect(fetchVideoInfo(videoId, apiKey)).rejects.toBe(error)
  })

  it('throws when the response body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('not JSON'))

    await expect(fetchVideoInfo(videoId, apiKey)).rejects.toThrow(SyntaxError)
  })

  it('sets a 10-second timeout and propagates cancellation', async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)

    fetchMock.mockImplementation(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = options?.signal
          if (!signal) {
            reject(new Error('No abort signal was provided'))
            return
          }
          signal.addEventListener('abort', () => reject(timeoutError), { once: true })
        }),
    )

    const promise = fetchVideoInfo(videoId, apiKey)
    const assertion = expect(promise).rejects.toBe(timeoutError)

    controller.abort(timeoutError)

    await assertion
    expect(timeoutMock).toHaveBeenCalledWith(10_000)
  })
})

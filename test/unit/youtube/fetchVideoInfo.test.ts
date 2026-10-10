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
  it('returns a success result containing the response JSON', async () => {
    const responseBody = {
      items: [{ id: videoId, snippet: { title: 'Test video' } }],
    }

    // 準備：fetch が返す応答を決める．
    fetchMock.mockResolvedValue(Response.json(responseBody))

    // 実行：テスト対象の関数を呼ぶ．
    const result = await fetchVideoInfo(videoId, apiKey)

    // 確認：戻り値と呼び出し回数を調べる．
    expect(result).toEqual({ ok: true, data: responseBody })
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

  it('returns a failure result for an unsuccessful HTTP response', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, statusText: 'Forbidden' }))

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('403')
    }
  })

  it('returns a failure result for network errors', async () => {
    const error = new TypeError('Network failure')
    fetchMock.mockRejectedValue(error)

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('request could not be completed')
    }
  })

  it('returns a failure result when the response body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('not JSON'))

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('read or parsed as JSON')
    }
  })

  it('sets a 10-second timeout and returns a failure result on cancellation', async () => {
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

    controller.abort(timeoutError)

    const result = await promise
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('timed out')
    }
    expect(timeoutMock).toHaveBeenCalledWith(10_000)
  })

  it('returns a failure result when the response body cannot be decoded', async () => {
    const response = new Response()
    vi.spyOn(response, 'json').mockRejectedValue(new TypeError('Unable to decode the body'))
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('read or parsed as JSON')
    }
  })

  it('returns a failure result when the timeout occurs while reading the response body', async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)

    const response = new Response()
    vi.spyOn(response, 'json').mockImplementation(() => {
      controller.abort(timeoutError)
      return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
    })
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('timed out')
    }
  })

  it.each([
    { label: 'Error', reason: new Error('Unexpected failure') },
    { label: 'a string', reason: 'Unexpected failure' },
    { label: 'null', reason: null },
  ])('returns a failure result when fetch rejects with $label', async ({ reason }) => {
    fetchMock.mockRejectedValue(reason)

    const result = await fetchVideoInfo(videoId, apiKey)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('request could not be completed')
    }
  })
})

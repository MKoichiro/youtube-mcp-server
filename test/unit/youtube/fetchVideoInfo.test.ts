import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'
import { YTF } from '../../fixtures/youtube.ts'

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
  // 正常：正常な JSON 応答を取得できた場合の返却値と通信回数を確認する．
  it('returns a success result containing the response JSON', async () => {
    const responseBody = {
      items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Test video' } }],
    }

    // 準備：fetch が返す応答を決める．
    fetchMock.mockResolvedValue(Response.json(responseBody))

    // 実行：テスト対象の関数を呼ぶ．
    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 確認：戻り値と呼び出し回数を調べる．
    // 応答 JSON が成功結果の data に入り，fetch は 1 回だけ呼ばれる．
    expect(result).toEqual({ ok: true, data: responseBody })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // 正常：動画情報の取得に必要な HTTP メソッド，送信先，クエリパラメーターを確認する．
  it('sends a GET request with the expected endpoint and parameters', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))

    await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    const call = fetchMock.mock.calls[0]
    if (!call) {
      throw new Error('fetch was not called')
    }
    const [input, options] = call
    const request = new Request(input, options)
    const url = new URL(request.url)

    // videos API へ GET でアクセスし，動画 ID・API キー・snippet と contentDetails を指定する．
    expect(request.method).toBe('GET')
    expect(url.origin).toBe('https://www.googleapis.com')
    expect(url.pathname).toBe('/youtube/v3/videos')
    expect(url.searchParams.get('id')).toBe(YTF.VIDEO_ID.DEFAULT)
    expect(url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    const parts = (url.searchParams.get('part') ?? '').split(',')
    expect(parts).toEqual(expect.arrayContaining(['snippet', 'contentDetails']))
  })

  // 異常：HTTP 403 の応答を，動画情報を取得できなかった結果として扱うことを確認する．
  it('returns a failure result for an unsuccessful HTTP response', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, statusText: 'Forbidden' }))

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，メッセージに HTTP ステータスの 403 が含まれる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('403')
    }
  })

  // 異常：通信が TypeError で失敗した場合に，例外を失敗結果へ変換することを確認する．
  it('returns a failure result for network errors', async () => {
    const error = new TypeError('Network failure')
    fetchMock.mockRejectedValue(error)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，リクエストを完了できなかったことを示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('request could not be completed')
    }
  })

  // 異常：応答本文が JSON として不正な場合の扱いを確認する．
  it('returns a failure result when the response body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('not JSON'))

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('read or parsed as JSON')
    }
  })

  // 異常：通信中のキャンセルを再現し，タイムアウト設定と失敗結果を確認する．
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

    const promise = fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    controller.abort(timeoutError)

    const result = await promise
    // 10_000 ミリ秒のタイムアウトが設定され，キャンセル時はタイムアウトを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('timed out')
    }
    expect(timeoutMock).toHaveBeenCalledWith(10_000)
  })

  // 異常：本文のデコードに失敗した場合も，本文取得の失敗として扱うことを確認する．
  it('returns a failure result when the response body cannot be decoded', async () => {
    const response = new Response()
    vi.spyOn(response, 'json').mockRejectedValue(new TypeError('Unable to decode the body'))
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('read or parsed as JSON')
    }
  })

  // 異常：応答受信後の本文読み取り中にも，タイムアウトを判別できることを確認する．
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

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 本文取得が AbortError で中断されても，タイムアウトを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('timed out')
    }
  })

  // 異常：fetch が Error・文字列・null で拒否された場合も，失敗結果として扱うことを確認する．
  it.each([
    { label: 'Error', reason: new Error('Unexpected failure') },
    { label: 'a string', reason: 'Unexpected failure' },
    { label: 'null', reason: null },
  ])('returns a failure result when fetch rejects with $label', async ({ reason }) => {
    fetchMock.mockRejectedValue(reason)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 拒否理由の型によらず，リクエストを完了できなかったことを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('request could not be completed')
    }
  })
})

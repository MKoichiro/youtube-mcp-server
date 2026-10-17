import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../../src/lib/logger/index.ts'
import { fetchVideoInfo } from '../../../src/youtube/fetchVideoInfo.ts'
import { YTF } from '../../fixtures/youtube.ts'

// ログ出力だけを置き換え，fetchVideoInfo 自体の通信処理と失敗分類を検証する．
vi.mock('../../../src/lib/logger/index.ts', () => ({ logger: { debug: vi.fn() } }))

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.mocked(logger.debug).mockClear()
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

    // 準備：fetch の応答と計測時刻を固定する．
    fetchMock.mockResolvedValue(Response.json(responseBody))
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(112.5)

    // 実行：テスト対象の関数を呼ぶ．
    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 確認：戻り値と呼び出し回数を調べる．
    // 応答 JSON が成功結果の data に入り，fetch は 1 回だけ呼ばれる．
    expect(result).toEqual({ ok: true, data: responseBody })
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'success', durationMs: 12.5 }],
    ])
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
    expect(parts).toEqual(['snippet', 'contentDetails'])
    expect(options?.signal).toBeInstanceOf(AbortSignal)
  })

  // 異常：HTTP 非成功時は本文を読まず，ステータスだけを失敗結果に残す．
  it.each([400, 403, 404, 429, 500, 503])(
    'returns an HTTP failure without reading a response body for status %s',
    async (status) => {
      const response = new Response('private-response-body', {
        status,
        statusText: 'private-status-text',
      })
      const jsonSpy = vi.spyOn(response, 'json')
      const textSpy = vi.spyOn(response, 'text')
      fetchMock.mockResolvedValue(response)

      const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

      expect(result).toMatchObject({
        ok: false,
        error: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, params: { httpStatus: status } },
      })
      expect(jsonSpy).not.toHaveBeenCalled()
      expect(textSpy).not.toHaveBeenCalled()
      expect(response.bodyUsed).toBe(false)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      if (result.ok) throw new Error('Expected an HTTP failure')
      expect(result.error.cause).toBeUndefined()
      expect(result.error.message).not.toContain('private-')
    },
  )

  // 異常：通信が TypeError で失敗した場合に，例外を失敗結果へ変換することを確認する．
  it('returns a failure result for network errors', async () => {
    const error = new TypeError('Network failure')
    fetchMock.mockRejectedValue(error)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，リクエストを完了できなかったことを示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatchObject({
        name: 'YOUTUBE_NETWORK_ERROR',
        code: 3002,
        params: {},
      })
      expect(result.error.cause).toBe(error)
    }
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  // 異常：応答本文が JSON として不正な場合の扱いを確認する．
  it('returns a failure result when the response body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('not JSON'))

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
      expect(result.error.cause).toBeInstanceOf(SyntaxError)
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
      expect(result.error).toMatchObject({
        name: 'YOUTUBE_TIMEOUT',
        code: 3001,
        params: { timeoutMs: 10_000 },
      })
      expect(result.error.cause).toBe(timeoutError)
    }
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal)
  })

  // 異常：本文のデコードに失敗した場合も，本文取得の失敗として扱うことを確認する．
  it('returns a failure result when the response body cannot be decoded', async () => {
    const response = new Response()
    const cause = new TypeError('Unable to decode the body')
    vi.spyOn(response, 'json').mockRejectedValue(cause)
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.name).toBe('YOUTUBE_BODY_ERROR')
      expect(result.error.cause).toBe(cause)
    }
  })

  // 異常：応答受信後の本文読み取り中にも，タイムアウトを判別できることを確認する．
  it('returns a failure result when the timeout occurs while reading the response body', async () => {
    const controller = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)

    const response = new Response()
    const bodyError = new DOMException('The operation was aborted.', 'AbortError')
    vi.spyOn(response, 'json').mockImplementation(() => {
      controller.abort(timeoutError)
      return Promise.reject(bodyError)
    })
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 本文取得が AbortError で中断されても，タイムアウトを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatchObject({
        name: 'YOUTUBE_TIMEOUT',
        code: 3001,
        params: { timeoutMs: 10_000 },
      })
      expect(result.error.cause).toBe(bodyError)
    }
    // 本文読み取りのために期限を作り直さず，fetch に渡した signal を共用する．
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal)
  })

  // 異常：fetch が Error・文字列・null で拒否された場合も，失敗結果として扱うことを確認する．
  it.each([
    { label: 'Error', reason: new Error('Unexpected failure') },
    { label: 'a string', reason: 'Unexpected failure' },
    { label: 'null', reason: null },
    { label: 'undefined', reason: undefined },
    { label: 'a number', reason: 42 },
    { label: 'a boolean', reason: false },
  ])('returns a failure result when fetch rejects with $label', async ({ reason }) => {
    fetchMock.mockRejectedValue(reason)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 拒否理由の型によらず，リクエストを完了できなかったことを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.name).toBe('YOUTUBE_NETWORK_ERROR')
      expect(result.error.cause).toBe(reason)
    }
  })
})

// 原因は内部診断用に保持し，公開用の説明と params には転載しない．
it('preserves the original JSON error without copying it into the public message', async () => {
  const cause = new SyntaxError('private-body is not valid JSON')
  const originalStack = cause.stack
  const response = new Response()
  vi.spyOn(response, 'json').mockRejectedValue(cause)
  fetchMock.mockResolvedValue(response)

  const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

  if (result.ok) throw new Error('Expected a body error')
  expect(result.error.message).not.toContain('private-body')
  expect(result.error.params).toEqual({})
  expect(result.error.cause).toBe(cause)
  expect(cause.message).toBe('private-body is not valid JSON')
  expect(cause.stack).toBe(originalStack)
  expect(result.error.stack).toContain('fetchVideoInfo')
})

describe('fetchVideoInfo boundaries', () => {
  // 成功した JSON の構造検証は parseVideoInfo が担当する．
  it.each([null, false, 42, 'a JSON string', [], { unexpected: 'field' }])(
    'returns unvalidated JSON unchanged: %j',
    async (body) => {
      fetchMock.mockResolvedValue(Response.json(body))

      expect(await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)).toEqual({
        ok: true,
        data: body,
      })
    },
  )

  // 特殊文字を含むキーでも，値を分割せず所定のクエリ項目へ送る．
  it('encodes API key characters without adding unintended query parameters', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))
    const apiKey = 'dummy-key&part=private+value#fragment'

    await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, apiKey)

    const call = fetchMock.mock.calls[0]
    if (!call) throw new Error('fetch was not called')
    const url = new URL(new Request(call[0], call[1]).url)
    expect([...url.searchParams.keys()].sort()).toEqual(['id', 'key', 'part'])
    expect(url.searchParams.get('key')).toBe(apiKey)
    expect(url.searchParams.get('part')).toBe('snippet,contentDetails')
    expect(url.hash).toBe('')
  })

  // 例外の名前だけでタイムアウトと判断せず，実際の signal の状態を確認する．
  it.each(['request', 'body'])('does not classify an un-aborted %s as a timeout', async (stage) => {
    const controller = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    const cause = new DOMException('External timeout', 'TimeoutError')
    if (stage === 'request') {
      fetchMock.mockRejectedValue(cause)
    } else {
      const response = new Response()
      vi.spyOn(response, 'json').mockRejectedValue(cause)
      fetchMock.mockResolvedValue(response)
    }

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    if (result.ok) throw new Error('Expected a failure')
    expect(result.error.name).toBe(
      stage === 'request' ? 'YOUTUBE_NETWORK_ERROR' : 'YOUTUBE_BODY_ERROR',
    )
    expect(result.error.cause).toBe(cause)
  })

  // 通信前の予期しない例外も原因を保って返し，完了を 1 回だけ記録する．
  it('returns an unexpected failure if request setup throws before fetch', async () => {
    const cause = new Error('Failed to create timeout signal')
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      throw cause
    })
    vi.spyOn(performance, 'now').mockReturnValueOnce(200).mockReturnValueOnce(207)

    const result = await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'UNEXPECTED_ERROR', code: 9001, params: {} },
    })
    if (result.ok) throw new Error('Expected an unexpected failure')
    expect(result.error.cause).toBe(cause)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 7 }],
    ])
  })

  // API キー・URL・元例外は，下位の通信ログの引数へ渡さない．
  it('logs only the outcome and duration without the request or external cause', async () => {
    const cause = new Error('private-external-message')
    fetchMock.mockRejectedValue(cause)
    vi.spyOn(performance, 'now').mockReturnValueOnce(300).mockReturnValueOnce(305.5)

    await fetchVideoInfo(YTF.VIDEO_ID.DEFAULT, 'private-api-key')

    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 5.5 }],
    ])
  })
})

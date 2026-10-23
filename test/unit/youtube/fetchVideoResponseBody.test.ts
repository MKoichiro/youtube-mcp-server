import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { fetchVideoResponseBody } from '#src/youtube/fetchVideoResponseBody'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchVideoResponseBodySuite } from '#test/cases/unit/youtube/fetchVideoResponseBody'
import { YTF } from '#test/fixtures/youtube'

const cases = fetchVideoResponseBodySuite.cases

// ログ出力だけを置き換え，fetchVideoResponseBody 自体の通信処理と失敗分類を検証する．
vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn() } }))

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

describe('fetchVideoResponseBody', () => {
  // 正常：正常な JSON 応答を取得できた場合の返却値と通信回数を確認する．
  it(caseTitle(cases.success), async () => {
    const responseBody = {
      items: [{ id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'Test video' } }],
    }

    // 準備：fetch の応答と計測時刻を固定する．
    fetchMock.mockResolvedValue(Response.json(responseBody))
    vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(112.5)

    // 実行：テスト対象の関数を呼ぶ．
    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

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
  it(caseTitle(cases.requestParameters), async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))

    await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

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

  // 異常：HTTP 非成功時は本文を解析せずキャンセルし，ステータスだけを失敗結果に残す．
  it.each(
    caseRows(cases.httpFailure, {
      badRequest: 400,
      forbidden: 403,
      notFound: 404,
      tooManyRequests: 429,
      internalServerError: 500,
      serviceUnavailable: 503,
    }),
  )('$name', async ({ data: status }) => {
    const response = new Response('private-response-body', {
      status,
      statusText: 'private-status-text',
    })
    if (response.body === null) {
      throw new Error('Expected a response body')
    }
    const cancelSpy = vi.spyOn(response.body, 'cancel')
    const jsonSpy = vi.spyOn(response, 'json')
    const textSpy = vi.spyOn(response, 'text')
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, params: { httpStatus: status } },
    })
    expect(jsonSpy).not.toHaveBeenCalled()
    expect(textSpy).not.toHaveBeenCalled()
    expect(cancelSpy).toHaveBeenCalledExactlyOnceWith()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    if (result.ok) {
      throw new Error('Expected an HTTP failure')
    }
    expect(result.error.cause).toBeUndefined()
    expect(result.error.message).not.toContain('private-')
  })

  // 境界：本文がない HTTP 応答でも，取得済みのステータスで失敗を返す．
  it(caseTitle(cases.httpFailureWithoutBody), async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }))

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, params: { httpStatus: 503 } },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    if (result.ok) {
      throw new Error('Expected an HTTP failure')
    }
    expect(result.error).not.toHaveProperty('cause')
  })

  // 回帰：実ストリームの後始末が拒否されても，HTTP 分類を保ち，完了を一度だけ記録する．
  it(caseTitle(cases.httpFailureCancellationRejected), async () => {
    const cleanupError = new Error('private-cleanup-error')
    const cancel = vi.fn(() => Promise.reject(cleanupError))
    const response = new Response(new ReadableStream<Uint8Array>({ cancel }), { status: 503 })
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, params: { httpStatus: 503 } },
    })
    if (result.ok) {
      throw new Error('Expected an HTTP failure')
    }
    expect(result.error.params).toEqual({ httpStatus: 503 })
    expect(result.error).not.toHaveProperty('cause')
    expect(result.error.message).not.toContain('private-cleanup-error')
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      [
        'youtube.request.completed',
        { outcome: 'failure', durationMs: expect.any(Number) as unknown },
      ],
    ])
  })

  // 異常：通信が TypeError で失敗した場合に，例外を失敗結果へ変換することを確認する．
  it(caseTitle(cases.networkFailure), async () => {
    const error = new TypeError('Network failure')
    fetchMock.mockRejectedValue(error)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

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
  it(caseTitle(cases.invalidJson), async () => {
    fetchMock.mockResolvedValue(new Response('not JSON'))

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatchObject({ name: 'YOUTUBE_BODY_ERROR', code: 3004, params: {} })
      expect(result.error.cause).toBeInstanceOf(SyntaxError)
    }
  })

  // 異常：通信中のキャンセルを再現し，タイムアウト設定と失敗結果を確認する．
  it(caseTitle(cases.requestTimeout), async () => {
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

    const promise = fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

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
  it(caseTitle(cases.bodyDecodeFailure), async () => {
    const response = new Response()
    const cause = new TypeError('Unable to decode the body')
    vi.spyOn(response, 'json').mockRejectedValue(cause)
    fetchMock.mockResolvedValue(response)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 失敗結果となり，本文の読み取りまたは JSON 解析の失敗を示すメッセージが返る．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.name).toBe('YOUTUBE_BODY_ERROR')
      expect(result.error.cause).toBe(cause)
    }
  })

  // 異常：応答受信後の本文読み取り中にも，タイムアウトを判別できることを確認する．
  it(caseTitle(cases.bodyTimeout), async () => {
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

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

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
  it.each(
    caseRows(cases.rejectionReason, {
      error: { reason: new Error('Unexpected failure') },
      string: { reason: 'Unexpected failure' },
      null: { reason: null },
      undefined: { reason: undefined },
      number: { reason: 42 },
      boolean: { reason: false },
    }),
  )('$name', async ({ data: { reason } }) => {
    fetchMock.mockRejectedValue(reason)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    // 拒否理由の型によらず，リクエストを完了できなかったことを示す失敗結果となる．
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.name).toBe('YOUTUBE_NETWORK_ERROR')
      expect(result.error.cause).toBe(reason)
    }
  })
})

// 原因は内部診断用に保持し，公開用の説明と params には転載しない．
it(caseTitle(cases.privateJsonError), async () => {
  const cause = new SyntaxError('private-body is not valid JSON')
  const originalStack = cause.stack
  const response = new Response()
  vi.spyOn(response, 'json').mockRejectedValue(cause)
  fetchMock.mockResolvedValue(response)

  const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

  if (result.ok) {
    throw new Error('Expected a body error')
  }
  expect(result.error.message).not.toContain('private-body')
  expect(result.error.params).toEqual({})
  expect(result.error.cause).toBe(cause)
  expect(cause.message).toBe('private-body is not valid JSON')
  expect(cause.stack).toBe(originalStack)
  expect(result.error.stack).toContain('fetchVideoResponseBody')
})

describe('fetchVideoResponseBody boundaries', () => {
  // 成功した JSON の構造検証は parseVideoInfo が担当する．
  it.each(
    caseRows(cases.unvalidatedJson, {
      null: null,
      boolean: false,
      number: 42,
      string: 'a JSON string',
      array: [] as const,
      object: { unexpected: 'field' },
    }),
  )('$name', async ({ data: body }) => {
    fetchMock.mockResolvedValue(Response.json(body))

    expect(await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)).toEqual({
      ok: true,
      data: body,
    })
  })

  // 特殊文字を含むキーでも，値を分割せず所定のクエリ項目へ送る．
  it(caseTitle(cases.apiKeyEncoding), async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [] }))
    const apiKey = 'dummy-key&part=private+value#fragment'

    await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, apiKey)

    const call = fetchMock.mock.calls[0]
    if (!call) {
      throw new Error('fetch was not called')
    }
    const url = new URL(new Request(call[0], call[1]).url)
    expect([...url.searchParams.keys()].sort()).toEqual(['id', 'key', 'part'])
    expect(url.searchParams.get('key')).toBe(apiKey)
    expect(url.searchParams.get('part')).toBe('snippet,contentDetails')
    expect(url.hash).toBe('')
  })

  // 例外の名前だけでタイムアウトと判断せず，実際の signal の状態を確認する．
  it.each(
    caseRows(cases.unabortedTimeout, {
      request: 'request',
      body: 'body',
    }),
  )('$name', async ({ data: stage }) => {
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

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    if (result.ok) {
      throw new Error('Expected a failure')
    }
    expect(result.error.name).toBe(
      stage === 'request' ? 'YOUTUBE_NETWORK_ERROR' : 'YOUTUBE_BODY_ERROR',
    )
    expect(result.error.cause).toBe(cause)
  })

  // 通信前の予期しない例外も原因を保って返し，完了を 1 回だけ記録する．
  it(caseTitle(cases.setupException), async () => {
    const cause = new Error('Failed to create timeout signal')
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      throw cause
    })
    vi.spyOn(performance, 'now').mockReturnValueOnce(200).mockReturnValueOnce(207)

    const result = await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'UNEXPECTED_ERROR', code: 9001, params: {} },
    })
    if (result.ok) {
      throw new Error('Expected an unexpected failure')
    }
    expect(result.error.cause).toBe(cause)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 7 }],
    ])
  })

  // API キー・URL・元例外は，下位の通信ログの引数へ渡さない．
  it(caseTitle(cases.privateCommunicationLogs), async () => {
    const cause = new Error('private-external-message')
    fetchMock.mockRejectedValue(cause)
    vi.spyOn(performance, 'now').mockReturnValueOnce(300).mockReturnValueOnce(305.5)

    await fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, 'private-api-key')

    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['youtube.request.started'],
      ['youtube.request.completed', { outcome: 'failure', durationMs: 5.5 }],
    ])
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../../src/logging/index.ts'
import { fetchVideoResponseBody } from '../../../src/youtube/fetchVideoResponseBody.ts'
import { fetchVideoResponseBodyCancellationSuite } from '../../cases/unit/youtube/fetchVideoResponseBodyCancellation.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'
import { YTF } from '../../fixtures/youtube.ts'

const cases = fetchVideoResponseBodyCancellationSuite.cases

vi.mock('../../../src/logging/index.ts', () => ({
  logger: { debug: vi.fn() },
}))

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

/**
 * 指定した段階を，中止されるまで待機させる．
 *
 * @remarks
 * 戻り値は，その段階で abort の監視を開始してから解決する．
 * テスト側はこの Promise を待つことで，sleep を使わず中止のタイミングを制御できる．
 *
 * @param phase - 応答ヘッダー待ち，または本文読み取り．
 * @returns 待機の準備ができた時点で，fetch に渡された signal を返す．
 */
const arrangePendingFetch = (phase: 'request' | 'body'): Promise<AbortSignal> =>
  new Promise((ready) => {
    fetchMock.mockImplementation((_input, options) => {
      const signal = options?.signal
      if (!signal) {
        return Promise.reject(new Error('Expected a fetch signal'))
      }

      const waitForAbort = (): Promise<never> =>
        new Promise((_resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => {
              // I/O が投げる例外と，要求の中止理由を意図的に別の値にする．
              // 製品コードが例外名だけで分類していないことも確認する．
              reject(new DOMException('I/O was aborted', 'AbortError'))
            },
            { once: true },
          )
          ready(signal)
        })

      if (phase === 'request') {
        return waitForAbort()
      }

      const response = new Response()

      // モックの Response は，fetch の signal と自動では連動しない．
      // 本文読み取りが中止される動作を，ここで明示的に再現する．
      vi.spyOn(response, 'json').mockImplementation(waitForAbort)
      return Promise.resolve(response)
    })
  })

/** 記録回数と項目を厳密に比較し，中止理由などが追加されていないことも確認する． */
const expectCancelled = (): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([
    ['youtube.request.started'],
    [
      'youtube.request.completed',
      {
        outcome: 'cancelled',
        durationMs: expect.any(Number) as unknown,
      },
    ],
  ])
}

describe('fetchVideoResponseBody cancellation', () => {
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    controller.abort(reason)

    await expect(
      fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY, controller.signal),
    ).rejects.toBe(reason)

    expect(fetchMock).not.toHaveBeenCalled()
    expectCancelled()
  })

  it.each(
    caseRows(cases.duringIo, {
      request: {
        phase: 'request' as const,
        reason: 'private-cancellation-reason',
      },
      body: {
        phase: 'body' as const,
        // 名前が TimeoutError でも，要求側の中止ならキャンセルとして扱う．
        reason: new DOMException('private-cancellation-reason', 'TimeoutError'),
      },
    }),
  )('$name', async ({ data: { phase, reason } }) => {
    const controller = new AbortController()
    const ready = arrangePendingFetch(phase)

    const pending = fetchVideoResponseBody(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      controller.signal,
    )

    // abort より先に拒否の検証を接続し，未処理の Promise rejection を避ける．
    const rejected = expect(pending).rejects.toBe(reason)
    const signal = await ready

    controller.abort(reason)

    await rejected
    expect(signal.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expectCancelled()
  })

  it.each(
    caseRows(cases.timeoutWithRequestSignal, {
      request: 'request' as const,
      body: 'body' as const,
    }),
  )('$name', async ({ data: phase }) => {
    const requestController = new AbortController()
    const timeoutController = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')

    // 10 秒を実際に待たず，タイムアウト用 signal だけを制御する．
    const timeoutMock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutController.signal)

    const ready = arrangePendingFetch(phase)
    const pending = fetchVideoResponseBody(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      requestController.signal,
    )

    await ready
    timeoutController.abort(timeoutError)

    const result = await pending

    expect(result).toMatchObject({
      ok: false,
      error: {
        name: 'YOUTUBE_TIMEOUT',
        code: 3001,
        params: { timeoutMs: 10_000 },
        cause: { name: 'AbortError' },
      },
    })
    expect(requestController.signal.aborted).toBe(false)
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it.each(
    caseRows(cases.cancellationRace, {
      timeoutFirst: true,
      cancellationFirst: false,
    }),
  )('$name', async ({ data: timeoutFirst }) => {
    const requestController = new AbortController()
    const timeoutController = new AbortController()
    const reason = 'private-cancellation-reason'

    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutController.signal)

    const ready = arrangePendingFetch('request')
    const pending = fetchVideoResponseBody(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      requestController.signal,
    )
    const rejected = expect(pending).rejects.toBe(reason)

    await ready

    // 同じ同期処理内で両方を中止する．
    // fetch の拒否を処理する段階では，両方の signal が中止済みとなる．
    if (timeoutFirst) {
      timeoutController.abort()
      requestController.abort(reason)
    } else {
      requestController.abort(reason)
      timeoutController.abort()
    }

    await rejected
    expectCancelled()
  })

  it(caseTitle(cases.duringHttpCleanup), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    const cancel = vi.fn(() => {
      controller.abort(reason)
      return Promise.reject(new Error('private-cleanup-error'))
    })
    const response = new Response(new ReadableStream<Uint8Array>({ cancel }), {
      status: 503,
    })
    fetchMock.mockResolvedValue(response)

    await expect(
      fetchVideoResponseBody(YTF.VIDEO_ID.DEFAULT, YTF.API_KEY.DUMMY, controller.signal),
    ).rejects.toBe(reason)

    expect(cancel).toHaveBeenCalledOnce()
    expectCancelled()
  })

  it(caseTitle(cases.timeoutDuringHttpCleanup), async () => {
    const requestController = new AbortController()
    const timeoutController = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutController.signal)

    const cancel = vi.fn(() => {
      timeoutController.abort()
      return Promise.reject(new Error('private-cleanup-error'))
    })
    fetchMock.mockResolvedValue(
      new Response(new ReadableStream<Uint8Array>({ cancel }), { status: 503 }),
    )

    const result = await fetchVideoResponseBody(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      requestController.signal,
    )

    expect(result).toMatchObject({
      ok: false,
      error: {
        name: 'YOUTUBE_HTTP_ERROR',
        code: 3003,
        params: { httpStatus: 503 },
      },
    })
    if (result.ok) throw new Error('Expected an HTTP failure')

    // HTTP ステータスは取得済みなので，後始末の事情では上書きしない．
    expect(result.error).not.toHaveProperty('cause')
    expect(requestController.signal.aborted).toBe(false)
    expect(cancel).toHaveBeenCalledOnce()
    expect(logger.debug).toHaveBeenLastCalledWith('youtube.request.completed', {
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it(caseTitle(cases.abortErrorWithoutCancellation), async () => {
    const controller = new AbortController()
    const cause = new DOMException('External operation aborted', 'AbortError')
    fetchMock.mockRejectedValue(cause)

    const result = await fetchVideoResponseBody(
      YTF.VIDEO_ID.DEFAULT,
      YTF.API_KEY.DUMMY,
      controller.signal,
    )

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_NETWORK_ERROR', code: 3002 },
    })
    if (result.ok) throw new Error('Expected a network failure')

    expect(result.error.cause).toBe(cause)
    expect(controller.signal.aborted).toBe(false)
  })
})

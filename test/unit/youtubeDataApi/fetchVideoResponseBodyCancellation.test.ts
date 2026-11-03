import { PassThrough, Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideoResponseBody } from '#src/youtubeDataApi/fetchVideoResponseBody'
import type { VideosRequest } from '#src/youtubeDataApi/videos/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchVideoResponseBodyCancellationSuite } from '#test/cases/unit/youtubeDataApi/fetchVideoResponseBodyCancellation'
import { YTF } from '#test/fixtures/youtube'

const cases = fetchVideoResponseBodyCancellationSuite.cases
const videosRequest: VideosRequest = {
  videoIds: [YTF.VIDEO_ID.DEFAULT],
  includeDescription: true,
  includeTags: false,
}

vi.mock('#src/logging/index', () => ({
  logger: { debug: vi.fn() },
}))

type StreamList = (
  params: youtube_v3.Params$Resource$Videos$List,
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

let youtubeClient: youtube_v3.Youtube
let listSpy: MockInstance<StreamList>
let timeoutController: AbortController
let timeoutSpy: MockInstance<typeof AbortSignal.timeout>
const responseBodies: Readable[] = []

beforeEach(() => {
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // 同じ実オブジェクトを stream 呼出し用の型で参照し，callback overload を対象外にする．
  const videos: { list: StreamList } = youtubeClient.videos
  // 応答を準備し忘れた場合も，実際の API へ通信しない．
  listSpy = vi.spyOn(videos, 'list').mockRejectedValue(new Error('Unexpected SDK request'))
  timeoutController = new AbortController()
  timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutController.signal)
  vi.mocked(logger.debug).mockReset()
})

afterEach(() => {
  // destroy の差し替えを戻してから，試験途中に残った I/O と本文を後始末する．
  vi.restoreAllMocks()
  timeoutController.abort()
  for (const body of responseBodies) {
    if (!body.destroyed) {
      body.destroy()
    }
  }
  responseBodies.length = 0
})

/**
 * SDK の応答待ち，または本文の読み取りを中止されるまで保留する．
 *
 * @remarks
 * request は signal の監視開始後，body は Readable の最初の read 後に準備完了を返す．
 * sleep を使わず，I/O の待機を確認してからテスト側が中止できる．
 *
 * @param phase - 応答ヘッダー待ち，または本文読み取り．
 * @param status - 本文読み取りの試験で返す HTTP ステータス．
 * @returns SDK に渡された signal，I/O の例外，本文がある場合はそのストリーム．
 */
const arrangePendingSdk = (
  phase: 'request' | 'body',
  status = 200,
): Promise<{ signal: AbortSignal; cause: DOMException; body: Readable | undefined }> =>
  new Promise((ready) => {
    listSpy.mockImplementation((_params, options) => {
      const signal = options.signal
      if (!signal) {
        return Promise.reject(new Error('Expected an SDK signal'))
      }
      // I/O の例外と要求の中止理由を分け，例外名からの誤分類を検出する．
      const cause = new DOMException('I/O was aborted', 'AbortError')

      if (phase === 'request') {
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(cause), { once: true })
          ready({ signal, cause, body: undefined })
        })
      }

      let reading = false
      const body = new Readable({
        read() {
          if (!reading) {
            reading = true
            this.push('{"items":[')
            ready({ signal, cause, body })
          }
        },
      })
      responseBodies.push(body)
      const abortBody = (): void => {
        body.destroy(cause)
      }
      signal.addEventListener('abort', abortBody, { once: true })
      body.once('close', () => signal.removeEventListener('abort', abortBody))
      // 試験が途中で失敗し，consumer が未接続でも後始末の error を未処理にしない．
      body.on('error', () => {})
      return Promise.resolve({ status, data: body })
    })
  })

/** finally の destroy を観測するため，自動破棄しない完了可能な本文を作る． */
const createCleanupBody = (): Readable => {
  const body = Readable.from(['{"items":[]}'], { autoDestroy: false })
  responseBodies.push(body)
  return body
}

/** 記録回数と項目を厳密に比較し，中止理由などが追加されていないことも確認する． */
const expectCompletion = (outcome: 'failure' | 'cancelled'): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([
    ['youtube.request.started'],
    ['youtube.request.completed', { outcome, durationMs: expect.any(Number) as unknown }],
  ])
}

describe('fetchVideoResponseBody cancellation', () => {
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    controller.abort(reason)

    await expect(
      fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal),
    ).rejects.toBe(reason)

    expect(listSpy).not.toHaveBeenCalled()
    expect(timeoutSpy).not.toHaveBeenCalled()
    expectCompletion('cancelled')
  })

  it.each(
    caseRows(cases.duringIo, {
      request: {
        phase: 'request' as const,
        reason: 'private-cancellation-reason',
      },
      body: {
        phase: 'body' as const,
        reason: new DOMException('private-cancellation-reason', 'TimeoutError'),
      },
    }),
  )('$name', async ({ data: { phase, reason } }) => {
    const controller = new AbortController()
    const ready = arrangePendingSdk(phase)
    const pending = fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal)
    // 同期点を待つ間の拒否も回収し，成否と理由は中止後の expect で検証する．
    void pending.catch(() => {})
    const { signal, body } = await ready

    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(signal.aborted).toBe(true)
    expect(signal.reason).toBe(reason)
    if (body) {
      expect(body.destroyed).toBe(true)
    }
    expect(listSpy).toHaveBeenCalledOnce()
    expectCompletion('cancelled')
  })

  it.each(
    caseRows(cases.timeoutWithRequestSignal, {
      request: 'request' as const,
      body: 'body' as const,
    }),
  )('$name', async ({ data: phase }) => {
    const requestController = new AbortController()
    const timeoutError = new DOMException('Request timed out', 'TimeoutError')
    const ready = arrangePendingSdk(phase)
    const pending = fetchVideoResponseBody(videosRequest, youtubeClient, requestController.signal)
    void pending.catch(() => {})

    const { signal, cause, body } = await ready
    timeoutController.abort(timeoutError)
    const result = await pending

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_TIMEOUT', code: 3001, params: { timeoutMs: 10_000 } },
    })
    if (result.ok) {
      throw new Error('Expected a timeout failure')
    }
    expect(result.error.cause).toBe(cause)
    expect(signal.reason).toBe(timeoutError)
    expect(requestController.signal.aborted).toBe(false)
    expect(timeoutSpy).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(listSpy).toHaveBeenCalledOnce()
    if (body) {
      expect(body.destroyed).toBe(true)
    }
    expectCompletion('failure')
  })

  it.each(
    caseRows(cases.cancellationRace, {
      timeoutFirst: true,
      cancellationFirst: false,
    }),
  )('$name', async ({ data: timeoutFirst }) => {
    const requestController = new AbortController()
    const reason = 'private-cancellation-reason'
    const ready = arrangePendingSdk('request')
    const pending = fetchVideoResponseBody(videosRequest, youtubeClient, requestController.signal)
    void pending.catch(() => {})
    await ready

    // 同じ同期処理内で両方を中止し，SDK の拒否を処理する前に両 signal を中止済みにする．
    if (timeoutFirst) {
      timeoutController.abort()
      requestController.abort(reason)
    } else {
      requestController.abort(reason)
      timeoutController.abort()
    }

    await expect(pending).rejects.toBe(reason)
    expect(listSpy).toHaveBeenCalledOnce()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.afterSdkResponse), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled after SDK response')
    const read = vi.fn()
    const body = new Readable({ read })
    responseBodies.push(body)
    const destroy = vi.spyOn(body, 'destroy')
    listSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolve({ status: 200, data: body })
          controller.abort(reason)
        }),
    )

    await expect(
      fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal),
    ).rejects.toBe(reason)

    expect(read).not.toHaveBeenCalled()
    expect(destroy).toHaveBeenCalledExactlyOnceWith()
    expect(body.destroyed).toBe(true)
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.afterBodyRead), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled after body read')
    const body = createCleanupBody()
    body.once('end', () => controller.abort(reason))
    listSpy.mockResolvedValue({ status: 200, data: body })

    await expect(
      fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal),
    ).rejects.toBe(reason)

    expect(body.readableEnded).toBe(true)
    expect(body.destroyed).toBe(true)
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.duringHttpBody), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during HTTP error body')
    const ready = arrangePendingSdk('body', 503)
    const pending = fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal)
    void pending.catch(() => {})
    const { body } = await ready

    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(body?.destroyed).toBe(true)
    expect(listSpy).toHaveBeenCalledOnce()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.timeoutDuringHttpBody), async () => {
    const requestController = new AbortController()
    const ready = arrangePendingSdk('body', 503)
    const pending = fetchVideoResponseBody(videosRequest, youtubeClient, requestController.signal)
    void pending.catch(() => {})
    const { body } = await ready

    timeoutController.abort(new DOMException('Request timed out', 'TimeoutError'))
    const result = await pending

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_API_ERROR', code: 3010, params: { httpStatus: 503 } },
    })
    if (result.ok) {
      throw new Error('Expected an HTTP failure')
    }
    expect(result.error).not.toHaveProperty('cause')
    expect(requestController.signal.aborted).toBe(false)
    expect(body?.destroyed).toBe(true)
    expect(timeoutSpy).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(listSpy).toHaveBeenCalledOnce()
    expectCompletion('failure')
  })

  it(caseTitle(cases.duringHttpCleanup), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    const body = createCleanupBody()
    const originalDestroy = body.destroy.bind(body)
    const destroy = vi.spyOn(body, 'destroy').mockImplementation((error) => {
      originalDestroy(error)
      controller.abort(reason)
      throw new Error('private-cleanup-error')
    })
    listSpy.mockResolvedValue({ status: 503, data: body })

    await expect(
      fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal),
    ).rejects.toBe(reason)

    expect(body.readableEnded).toBe(true)
    expect(destroy).toHaveBeenCalledExactlyOnceWith()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.timeoutDuringHttpCleanup), async () => {
    const requestController = new AbortController()
    const body = createCleanupBody()
    const originalDestroy = body.destroy.bind(body)
    const destroy = vi.spyOn(body, 'destroy').mockImplementation((error) => {
      originalDestroy(error)
      timeoutController.abort()
      throw new Error('private-cleanup-error')
    })
    listSpy.mockResolvedValue({ status: 503, data: body })

    const result = await fetchVideoResponseBody(
      videosRequest,
      youtubeClient,
      requestController.signal,
    )

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_API_ERROR', code: 3010, params: { httpStatus: 503 } },
    })
    if (result.ok) {
      throw new Error('Expected an HTTP failure')
    }
    expect(result.error).not.toHaveProperty('cause')
    expect(requestController.signal.aborted).toBe(false)
    expect(timeoutController.signal.aborted).toBe(true)
    expect(body.readableEnded).toBe(true)
    expect(destroy).toHaveBeenCalledExactlyOnceWith()
    expectCompletion('failure')
  })

  it(caseTitle(cases.duringSuccessCleanup), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during successful body cleanup')
    const body = createCleanupBody()
    const originalDestroy = body.destroy.bind(body)
    const destroy = vi.spyOn(body, 'destroy').mockImplementation((error) => {
      originalDestroy(error)
      controller.abort(reason)
      return body
    })
    listSpy.mockResolvedValue({ status: 200, data: body })

    await expect(
      fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal),
    ).rejects.toBe(reason)

    expect(body.readableEnded).toBe(true)
    expect(destroy).toHaveBeenCalledExactlyOnceWith()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.alreadyDestroyedBody), async () => {
    const body = new PassThrough()
    responseBodies.push(body)
    const closed = new Promise<void>((resolve) => body.once('close', resolve))
    body.destroy()
    await closed
    // 事前の破棄と close を終えてから，取得関数による追加の destroy だけを監視する．
    const destroy = vi.spyOn(body, 'destroy')
    listSpy.mockResolvedValue({ status: 200, data: body })

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_BODY_ERROR', code: 3004 },
    })
    expect(body.destroyed).toBe(true)
    expect(destroy).not.toHaveBeenCalled()
    expectCompletion('failure')
  })

  it(caseTitle(cases.abortErrorWithoutCancellation), async () => {
    const controller = new AbortController()
    const cause = new DOMException('External operation aborted', 'AbortError')
    listSpy.mockRejectedValue(cause)

    const result = await fetchVideoResponseBody(videosRequest, youtubeClient, controller.signal)

    expect(result).toMatchObject({
      ok: false,
      error: { name: 'YOUTUBE_NETWORK_ERROR', code: 3002 },
    })
    if (result.ok) {
      throw new Error('Expected a network failure')
    }
    expect(result.error.cause).toBe(cause)
    expect(controller.signal.aborted).toBe(false)
    expect(timeoutController.signal.aborted).toBe(false)
    expect(listSpy).toHaveBeenCalledOnce()
    expectCompletion('failure')
  })
})

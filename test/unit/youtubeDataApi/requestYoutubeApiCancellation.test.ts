import { PassThrough, Readable } from 'node:stream'

import type { StreamMethodOptions } from '@googleapis/youtube'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  type MockInstance,
  vi,
} from 'vitest'

import { logger } from '#src/logging/index'
import type { YoutubeApiStreamResponse } from '#src/youtubeDataApi/requestYoutubeApi'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { requestYoutubeApiCancellationSuite } from '#test/cases/unit/youtubeDataApi/requestYoutubeApiCancellation'

const cases = requestYoutubeApiCancellationSuite.cases

vi.mock('#src/logging/index', () => ({
  logger: { debug: vi.fn() },
}))

/**
 * Runtime return type of the API call. The SDK represents an HTTP 204 body as an empty string.
 *
 * @param options - Streaming and cancellation options supplied by the request wrapper.
 * @returns A promise resolving to the SDK response status and body.
 * @throws Rejects if the SDK call fails.
 */
type SdkCall = (
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

let callMock: Mock<SdkCall>
let timeoutController: AbortController
let timeoutSpy: MockInstance<typeof AbortSignal.timeout>
const responseBodies: Readable[] = []

/**
 * Pass the SDK call with only its body type widened to match runtime values.
 *
 * @param requestSignal - Optional request cancellation signal. Without it, only the timeout
 * applies.
 * @returns A promise resolving to the mocked request's JSON value or a classified failure.
 * @throws Rejects with the request signal's reason on cancellation.
 */
const request = (requestSignal?: AbortSignal): ReturnType<typeof requestYoutubeApi> =>
  requestYoutubeApi(
    (options) => callMock(options) as Promise<YoutubeApiStreamResponse>,
    requestSignal,
  )

beforeEach(() => {
  // Prevent real API traffic even if a test omitted its response setup.
  callMock = vi.fn<SdkCall>().mockRejectedValue(new Error('Unexpected SDK request'))
  timeoutController = new AbortController()
  timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutController.signal)
  vi.mocked(logger.debug).mockReset()
})

afterEach(() => {
  // Restore destroy before cleaning up pending I/O and bodies left by a failed test.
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
 * Hold response delivery or body reading until cancellation.
 *
 * @remarks
 * In the request phase report readiness after attaching the signal listener. For the body, wait for the first read.
 * Use this synchronization to cancel only when I/O is pending, independently of sleeps.
 *
 * @param phase - Whether to wait for response headers or body reads.
 * @param status - HTTP status to return for a body-read test.
 * @returns The SDK signal, I/O exception and body stream when one exists.
 */
const arrangePendingSdk = (
  phase: 'request' | 'body',
  status = 200,
): Promise<{ signal: AbortSignal; cause: DOMException; body: Readable | undefined }> =>
  new Promise((ready) => {
    callMock.mockImplementation((options) => {
      const signal = options.signal
      if (!signal) {
        return Promise.reject(new Error('Expected an SDK signal'))
      }
      // Distinguish the I/O exception from the cancellation reason to catch classification based only on error names.
      const cause = new DOMException('I/O was aborted', 'AbortError')

      if (phase === 'request') {
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(cause), { once: true })
          ready({ signal, cause, body: undefined })
        })
      }

      let reading = false
      const body = new Readable({
        /**
         * Starts an incomplete JSON body and signals that the read is pending.
         *
         * @returns No value.
         */
        read() {
          if (!reading) {
            reading = true
            this.push('{"items":[')
            ready({ signal, cause, body })
          }
        },
      })
      responseBodies.push(body)
      /**
       * Destroys the pending response stream with the arranged cause.
       *
       * @returns No value.
       */
      const abortBody = (): void => {
        body.destroy(cause)
      }
      signal.addEventListener('abort', abortBody, { once: true })
      body.once('close', () => signal.removeEventListener('abort', abortBody))
      // Handle cleanup errors even if a test fails before attaching the consumer.
      body.on('error', () => {})
      return Promise.resolve({ status, data: body })
    })
  })

/**
 * Create a body that can finish without automatic destruction so the test can observe destroy in
 * finally.
 *
 * @returns A tracked stream whose destruction the test can observe.
 */
const createCleanupBody = (): Readable => {
  const body = Readable.from(['{"items":[]}'], { autoDestroy: false })
  responseBodies.push(body)
  return body
}

/**
 * Compare log counts and fields exactly to detect accidental inclusion of cancellation reasons.
 *
 * @param outcome - Expected completion outcome.
 * @returns No value.
 * @throws Fails if the recorded completion events differ.
 */
const expectCompletion = (outcome: 'failure' | 'cancelled'): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([
    ['youtube.request.started'],
    ['youtube.request.completed', { outcome, durationMs: expect.any(Number) as unknown }],
  ])
}

describe('requestYoutubeApi cancellation', () => {
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    controller.abort(reason)

    await expect(request(controller.signal)).rejects.toBe(reason)

    expect(callMock).not.toHaveBeenCalled()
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
    const pending = request(controller.signal)
    // Handle rejections while awaiting synchronization and check the outcome and reason after cancellation.
    void pending.catch(() => {})
    const { signal, body } = await ready

    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(signal.aborted).toBe(true)
    expect(signal.reason).toBe(reason)
    if (body) {
      expect(body.destroyed).toBe(true)
    }
    expect(callMock).toHaveBeenCalledOnce()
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
    const pending = request(requestController.signal)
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
    expect(callMock).toHaveBeenCalledOnce()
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
    const pending = request(requestController.signal)
    void pending.catch(() => {})
    await ready

    // Cancel both signals synchronously before the SDK rejection is processed.
    if (timeoutFirst) {
      timeoutController.abort()
      requestController.abort(reason)
    } else {
      requestController.abort(reason)
      timeoutController.abort()
    }

    await expect(pending).rejects.toBe(reason)
    expect(callMock).toHaveBeenCalledOnce()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.afterSdkResponse), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled after SDK response')
    const read = vi.fn()
    const body = new Readable({ read })
    responseBodies.push(body)
    const destroy = vi.spyOn(body, 'destroy')
    callMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolve({ status: 200, data: body })
          controller.abort(reason)
        }),
    )

    await expect(request(controller.signal)).rejects.toBe(reason)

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
    callMock.mockResolvedValue({ status: 200, data: body })

    await expect(request(controller.signal)).rejects.toBe(reason)

    expect(body.readableEnded).toBe(true)
    expect(body.destroyed).toBe(true)
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.duringHttpBody), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during HTTP error body')
    const ready = arrangePendingSdk('body', 503)
    const pending = request(controller.signal)
    void pending.catch(() => {})
    const { body } = await ready

    controller.abort(reason)

    await expect(pending).rejects.toBe(reason)
    expect(body?.destroyed).toBe(true)
    expect(callMock).toHaveBeenCalledOnce()
    expectCompletion('cancelled')
  })

  it(caseTitle(cases.timeoutDuringHttpBody), async () => {
    const requestController = new AbortController()
    const ready = arrangePendingSdk('body', 503)
    const pending = request(requestController.signal)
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
    expect(callMock).toHaveBeenCalledOnce()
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
    callMock.mockResolvedValue({ status: 503, data: body })

    await expect(request(controller.signal)).rejects.toBe(reason)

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
    callMock.mockResolvedValue({ status: 503, data: body })

    const result = await request(requestController.signal)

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
    callMock.mockResolvedValue({ status: 200, data: body })

    await expect(request(controller.signal)).rejects.toBe(reason)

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
    // Finish the initial destroy and close before observing additional destroy calls from retrieval.
    const destroy = vi.spyOn(body, 'destroy')
    callMock.mockResolvedValue({ status: 200, data: body })

    const result = await request()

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
    callMock.mockRejectedValue(cause)

    const result = await request(controller.signal)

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
    expect(callMock).toHaveBeenCalledOnce()
    expectCompletion('failure')
  })
})

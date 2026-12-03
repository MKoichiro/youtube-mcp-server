import { Readable } from 'node:stream'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type {
  YoutubeApiCall,
  YoutubeApiStreamResponse,
} from '#src/youtubeDataApi/requestYoutubeApi'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { sendYoutubeApiRequestSuite } from '#test/cases/unit/youtubeDataApi/sendYoutubeApiRequest'

const cases = sendYoutubeApiRequestSuite.cases

afterEach(() => {
  vi.restoreAllMocks()
})

describe('sendYoutubeApiRequest', () => {
  it.each(
    caseRows(cases.jsonResponse, {
      success: { status: 200, json: 'null', body: null },
      rejected: { status: 403, json: '{"error":{"code":403}}', body: { error: { code: 403 } } },
    }),
  )('$name', async ({ data: { status, json, body } }) => {
    const stream = Readable.from([json], { autoDestroy: false })
    const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status, data: stream })
    const deadline = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)

    expect(await sendYoutubeApiRequest(call)).toStrictEqual({ kind: 'response', status, body })

    expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(call).toHaveBeenCalledExactlyOnceWith({
      signal: deadline.signal,
      retry: false,
      responseType: 'stream',
      validateStatus: expect.any(Function) as unknown,
    })
    const options = call.mock.calls[0]![0]
    expect(options.validateStatus?.(200)).toBe(true)
    expect(options.validateStatus?.(503)).toBe(true)
    expect(stream.destroyed).toBe(true)
  })

  it.each(caseRows(cases.requestError, { network: false, deadline: true }))(
    '$name',
    async ({ data: timedOut }) => {
      const deadline = new AbortController()
      vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      const cause = new DOMException('The SDK call failed', 'TimeoutError')
      const call = vi.fn<YoutubeApiCall>().mockImplementation(() => {
        if (timedOut) {
          deadline.abort()
        }
        return Promise.reject(cause)
      })

      const result = await sendYoutubeApiRequest(call)
      expect(result).toStrictEqual({ kind: 'requestError', cause, timedOut })
      expect(call).toHaveBeenCalledOnce()
    },
  )

  it.each(
    caseRows(cases.invalidJson, {
      success: { status: 200, body: 'broken' },
      rejected: { status: 503, body: 'broken' },
      empty: { status: 200, body: '' },
    }),
  )('$name', async ({ data: { status, body } }) => {
    const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status, data: Readable.from([body]) })
    expect(await sendYoutubeApiRequest(call)).toStrictEqual({
      kind: 'bodyError',
      status,
      cause: expect.any(SyntaxError) as unknown,
      timedOut: false,
    })
    expect(call).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.noContent), async () => {
    // The SDK declares a Readable but supplies an empty string at runtime for HTTP 204.
    const response = { status: 204, data: '' } as unknown as YoutubeApiStreamResponse
    const call = vi.fn<YoutubeApiCall>().mockResolvedValue(response)
    const parse = vi.spyOn(JSON, 'parse')

    const result = await sendYoutubeApiRequest(call)

    expect(parse).not.toHaveBeenCalled()
    expect(result).toStrictEqual({ kind: 'noContent', status: 204 })
    expect(call).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.noContentStream), async () => {
    const stream = Readable.from(['{}'])
    const read = vi.spyOn(stream, 'read')
    const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status: 204, data: stream })

    expect(await sendYoutubeApiRequest(call)).toStrictEqual({ kind: 'noContent', status: 204 })
    expect(read).not.toHaveBeenCalled()
    expect(stream.destroyed).toBe(true)
    expect(call).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.noContentDeadline), async () => {
    const deadline = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const reason = new DOMException('Request timed out', 'TimeoutError')
    const stream = Readable.from([])
    const call = vi.fn<YoutubeApiCall>().mockImplementation(() => {
      deadline.abort(reason)
      return Promise.resolve({ status: 204, data: stream })
    })

    expect(await sendYoutubeApiRequest(call)).toStrictEqual({
      kind: 'bodyError',
      status: 204,
      cause: reason,
      timedOut: true,
    })
    expect(stream.destroyed).toBe(true)
    expect(call).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.noContentCancelledDuringCleanup), async () => {
    const client = new AbortController()
    const reason = new Error('Client cancelled during cleanup')
    const stream = Readable.from([])
    const destroy = stream.destroy.bind(stream)
    vi.spyOn(stream, 'destroy').mockImplementationOnce(() => {
      client.abort(reason)
      return destroy()
    })
    const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status: 204, data: stream })

    await expect(sendYoutubeApiRequest(call, client.signal)).rejects.toBe(reason)
    expect(stream.destroyed).toBe(true)
    expect(call).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.bodyInterrupted, { connection: false, deadline: true }))(
    '$name',
    async ({ data: timedOut }) => {
      const deadline = new AbortController()
      const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      const cause = new Error('Response body interrupted')
      const stream = new Readable({
        /** Starts a partial JSON body and interrupts the read. @returns No value. */
        read() {
          this.push('{"error":')
          if (timedOut) {
            deadline.abort()
          }
          this.destroy(cause)
        },
      })
      const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status: 503, data: stream })

      expect(await sendYoutubeApiRequest(call)).toStrictEqual({
        kind: 'bodyError',
        status: 503,
        cause,
        timedOut,
      })
      expect(call).toHaveBeenCalledOnce()
      expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000)
      expect(stream.destroyed).toBe(true)
    },
  )

  it(caseTitle(cases.preCancelled), async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const call = vi.fn<YoutubeApiCall>()
    const reason = 'client cancelled before dispatch'

    await expect(sendYoutubeApiRequest(call, AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(call).not.toHaveBeenCalled()
    expect(timeout).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cancelledWithDeadline), async () => {
    const deadline = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const client = new AbortController()
    const reason = new Error('Client cancelled')
    const call = vi.fn<YoutubeApiCall>().mockImplementation(({ signal }) => {
      deadline.abort()
      expect(signal?.aborted).toBe(true)
      client.abort(reason)
      return Promise.reject(new Error('SDK rejected the request'))
    })

    await expect(sendYoutubeApiRequest(call, client.signal)).rejects.toBe(reason)
    expect(call).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.cancelledAfterHeaders), async () => {
    const client = new AbortController()
    const read = vi.fn()
    const stream = new Readable({ read })
    const call = vi.fn<YoutubeApiCall>().mockImplementation(() => {
      client.abort('cancelled after headers')
      return Promise.resolve({ status: 200, data: stream })
    })

    await expect(sendYoutubeApiRequest(call, client.signal)).rejects.toBe(client.signal.reason)
    expect(read).not.toHaveBeenCalled()
    expect(stream.destroyed).toBe(true)
  })

  it.each(caseRows(cases.cleanup, { deadline: 'deadline', client: 'client' } as const))(
    '$name',
    async ({ data: cancelled }) => {
      const deadline = new AbortController()
      vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      const client = new AbortController()
      const reason = new Error('Client cancelled during cleanup')
      const stream = Readable.from(['broken'], { autoDestroy: false })
      const destroy = stream.destroy.bind(stream)
      const cleanup = vi.spyOn(stream, 'destroy').mockImplementation(() => {
        destroy()
        if (cancelled === 'client') {
          client.abort(reason)
        } else {
          deadline.abort()
        }
        throw new Error('Cleanup failed')
      })
      const call = vi.fn<YoutubeApiCall>().mockResolvedValue({ status: 503, data: stream })

      const pending = sendYoutubeApiRequest(call, client.signal)
      if (cancelled === 'client') {
        await expect(pending).rejects.toBe(reason)
      } else {
        expect(await pending).toStrictEqual({
          kind: 'bodyError',
          status: 503,
          cause: expect.any(SyntaxError) as unknown,
          timedOut: false,
        })
      }
      expect(cleanup).toHaveBeenCalledExactlyOnceWith()
      expect(stream.destroyed).toBe(true)
    },
  )
})

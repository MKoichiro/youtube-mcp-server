import { setImmediate } from 'node:timers/promises'

import { assert, describe, expect, it, vi } from 'vitest'

import { trackLegacyHttpResponse } from '#src/transport/trackLegacyHttpResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { trackLegacyHttpResponseSuite } from '#test/cases/unit/transport/trackLegacyHttpResponse'

const cases = trackLegacyHttpResponseSuite.cases

describe('trackLegacyHttpResponse', () => {
  it(caseTitle(cases.empty), () => {
    const original = new Response(null, { status: 202 })
    const release = vi.fn()

    expect(trackLegacyHttpResponse(original, new AbortController().signal, release)).toBe(original)
    expect(release).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.transfer), async () => {
    const source = new TransformStream<Uint8Array, Uint8Array>()
    const writer = source.writable.getWriter()
    const original = new Response(source.readable, {
      status: 201,
      statusText: 'Created',
      headers: { 'mcp-session-id': 'test-session', 'content-type': 'text/event-stream' },
    })
    const release = vi.fn()
    const response = trackLegacyHttpResponse(original, new AbortController().signal, release)
    expect(response.status).toBe(original.status)
    expect(response.statusText).toBe(original.statusText)
    expect([...response.headers]).toEqual([...original.headers])
    assert.isNotNull(response.body)
    const reader = response.body.getReader()

    for (const chunk of [Uint8Array.of(1, 2), Uint8Array.of(3)]) {
      const [part] = await Promise.all([reader.read(), writer.write(chunk)])
      expect(part).toEqual({ value: chunk, done: false })
      expect(release).not.toHaveBeenCalled()
    }
    const [end] = await Promise.all([reader.read(), writer.close()])
    expect(end.done).toBe(true)
    await setImmediate()
    expect(release).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.failure), async () => {
    const source = new TransformStream<Uint8Array, Uint8Array>()
    const writer = source.writable.getWriter()
    const error = new Error('Response source failed')
    const release = vi.fn()
    const response = trackLegacyHttpResponse(
      new Response(source.readable),
      new AbortController().signal,
      release,
    )
    assert.isNotNull(response.body)
    const pending = expect(response.body.getReader().read()).rejects.toBe(error)
    await writer.abort(error)
    await pending
    await setImmediate()
    expect(release).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.cancel, {
      reader: 'reader',
      disconnect: 'disconnect',
      disconnectedBefore: 'disconnectedBefore',
    } as const),
  )('$name', async ({ data }) => {
    const cancel = vi.fn()
    const release = vi.fn()
    const source = new ReadableStream<Uint8Array>({ cancel })
    const controller = new AbortController()
    const reason = new Error('Connection closed')
    if (data === 'disconnectedBefore') {
      controller.abort(reason)
    }
    const response = trackLegacyHttpResponse(new Response(source), controller.signal, release)
    assert.isNotNull(response.body)
    const reader = response.body.getReader()

    if (data === 'reader') {
      await reader.cancel(reason)
    } else {
      const pending = expect(reader.read()).rejects.toBe(reason)
      if (data === 'disconnect') {
        expect(release).not.toHaveBeenCalled()
        controller.abort(reason)
      }
      await pending
    }
    await setImmediate()
    expect(cancel).toHaveBeenCalledExactlyOnceWith(reason)
    expect(release).toHaveBeenCalledOnce()
  })
})

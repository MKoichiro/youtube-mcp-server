import { setImmediate as nextTurn } from 'node:timers/promises'

import type { McpHttpHandler } from '@modelcontextprotocol/server'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import { createLegacyHttpSessionRegistry } from '#src/transport/createLegacyHttpSessionRegistry'
import { caseTitle } from '#test/cases/helpers'
import { createLegacyHttpSessionRegistrySuite } from '#test/cases/unit/transport/createLegacyHttpSessionRegistry'

const cases = createLegacyHttpSessionRegistrySuite.cases
const endpoint = 'http://localhost/mcp'
const idleMs = 30 * 60_000
type Registry = ReturnType<typeof createLegacyHttpSessionRegistry>
type Connect = Parameters<Registry['initialize']>[2]

/** @returns A gate for controlling when a connection or its cleanup finishes. */
const createGate = () => {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

/** @returns An independent SDK connection that acknowledges requests without a response body. */
const createConnection = () => ({
  fetch: vi.fn<McpHttpHandler['fetch']>().mockResolvedValue(new Response(null, { status: 202 })),
  close: vi.fn<McpHttpHandler['close']>().mockResolvedValue(undefined),
})

describe('createLegacyHttpSessionRegistry', () => {
  const reportError = vi.fn()
  let registry = createLegacyHttpSessionRegistry(reportError)

  afterEach(async () => {
    await registry.close()
    vi.useRealTimers()
    reportError.mockClear()
    registry = createLegacyHttpSessionRegistry(reportError)
  })

  it(caseTitle(cases.routing), async () => {
    const request = new Request(endpoint, { method: 'POST' })
    const options = { parsedBody: { method: 'initialize' } }
    const handshake = createGate()
    const session = createConnection()
    const connect = vi.fn<Connect>().mockImplementation((_id, publish) => {
      session.fetch.mockImplementationOnce(async () => {
        await handshake.promise
        publish()
        return new Response(null, { status: 200 })
      })
      return Promise.resolve(session)
    })

    const initial = registry.initialize(request, options, connect)
    await nextTurn()
    const call = connect.mock.calls[0]
    assert.isDefined(call)
    const [id, publish, retire] = call
    expect(session.fetch).toHaveBeenCalledExactlyOnceWith(request, options)
    try {
      expect(await registry.dispatch(id, request, {})).toBeUndefined()
      expect(await registry.dispatch('unknown', request, {})).toBeUndefined()
    } finally {
      handshake.release()
    }
    expect((await initial)?.status).toBe(200)

    const followup = new Request(endpoint)
    const nextOptions = { parsedBody: { method: 'tools/list' } }
    expect((await registry.dispatch(id, followup, nextOptions))?.status).toBe(202)
    expect(session.fetch).toHaveBeenLastCalledWith(followup, nextOptions)
    retire()
    publish()
    retire()
    expect(await registry.dispatch(id, followup, {})).toBeUndefined()
    await registry.close()
    expect(session.close).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.unsuccessfulHandshake), async () => {
    const session = createConnection()
    const error = { jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'Failed' } }
    const connect = vi.fn<Connect>().mockImplementation((id) => {
      session.fetch.mockResolvedValueOnce(
        Response.json(error, { headers: { 'mcp-session-id': id } }),
      )
      return Promise.resolve(session)
    })

    const result = await registry.initialize(new Request(endpoint), {}, connect)
    assert.isDefined(result)
    const id = result.headers.get('mcp-session-id')
    assert.isNotNull(id)
    expect(result.status).toBe(200)
    expect(await registry.dispatch(id, new Request(endpoint), {})).toBeUndefined()
    expect(session.close).not.toHaveBeenCalled()
    expect(await result.json()).toEqual(error)
    await nextTurn()
    expect(session.close).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.connectionFailure), async () => {
    const failure = new Error('Connection failed')
    const connect = vi.fn<Connect>().mockRejectedValue(failure)
    for (let index = 0; index < 65; index += 1) {
      await expect(registry.initialize(new Request(endpoint), {}, connect)).rejects.toBe(failure)
    }
    expect(connect).toHaveBeenCalledTimes(65)
    expect(reportError).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.cleanupFailure), async () => {
    const failure = new Error('Dispatch failed')
    const cleanup = new Error('Cleanup failed')
    const session = createConnection()
    session.fetch.mockRejectedValueOnce(failure)
    session.close.mockRejectedValueOnce(cleanup)
    await expect(
      registry.initialize(new Request(endpoint), {}, () => Promise.resolve(session)),
    ).rejects.toBe(failure)
    await registry.close()
    expect(session.close).toHaveBeenCalledOnce()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(cleanup)
  })

  it(caseTitle(cases.capacity), async () => {
    const starting = createGate()
    const closing = createGate()
    const first = createConnection()
    first.close.mockReturnValue(closing.promise)
    const firstConnect = vi.fn<Connect>().mockImplementation(async (_id, publish) => {
      await starting.promise
      publish()
      return first
    })
    const otherConnect = vi.fn<Connect>().mockImplementation(async (_id, publish) => {
      await starting.promise
      publish()
      return createConnection()
    })
    const request = new Request(endpoint)
    const firstInit = registry.initialize(request, {}, firstConnect)
    const others = Array.from({ length: 63 }, () => registry.initialize(request, {}, otherConnect))
    const extra = vi.fn<Connect>().mockResolvedValue(createConnection())
    try {
      expect(await registry.initialize(request, {}, extra)).toBeUndefined()
      expect(extra).not.toHaveBeenCalled()
      starting.release()
      expect((await firstInit)?.status).toBe(202)
      const responses = await Promise.all(others)
      expect(responses.every((response) => response?.status === 202)).toBe(true)
      const call = firstConnect.mock.calls[0]
      assert.isDefined(call)
      const [id, , retire] = call
      expect((await registry.dispatch(id, request, {}))?.status).toBe(202)
      retire()
      expect(await registry.dispatch(id, request, {})).toBeUndefined()
      expect(await registry.initialize(request, {}, extra)).toBeUndefined()
      expect(extra).not.toHaveBeenCalled()
      expect(first.close).toHaveBeenCalledOnce()
    } finally {
      starting.release()
      closing.release()
    }
    await nextTurn()
    expect((await registry.initialize(request, {}, extra))?.status).toBe(202)
    expect(extra).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.idle), async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const session = createConnection()
    const connect = vi.fn<Connect>().mockImplementation((_id, publish) => {
      publish()
      return Promise.resolve(session)
    })
    const request = new Request(endpoint)
    await registry.initialize(request, {}, connect)
    const call = connect.mock.calls[0]
    assert.isDefined(call)
    const [id] = call
    await vi.advanceTimersByTimeAsync(idleMs - 1)

    const dispatch = createGate()
    const stream = new TransformStream<Uint8Array, Uint8Array>()
    session.fetch.mockImplementationOnce(async () => {
      await dispatch.promise
      return new Response(stream.readable)
    })
    const pending = registry.dispatch(id, request, {})
    await vi.advanceTimersByTimeAsync(idleMs)
    expect(session.close).not.toHaveBeenCalled()
    dispatch.release()
    const streamed = await pending
    assert.isDefined(streamed)
    expect((await registry.dispatch(id, request, {}))?.status).toBe(202)
    await vi.advanceTimersByTimeAsync(idleMs * 2)
    expect(session.close).not.toHaveBeenCalled()
    await Promise.all([streamed.text(), stream.writable.close()])
    await nextTurn()
    await vi.advanceTimersByTimeAsync(idleMs - 1)
    expect(session.close).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(session.close).toHaveBeenCalledOnce()
    expect(await registry.dispatch(id, request, {})).toBeUndefined()
  })

  it(caseTitle(cases.stopBeforeConnect), async () => {
    const connect = vi.fn<Connect>().mockResolvedValue(createConnection())
    const first = registry.initialize(new Request(endpoint), {}, connect)
    const stop = registry.close()
    expect(registry.close()).toBe(stop)
    expect(await first).toBeUndefined()
    expect(await registry.initialize(new Request(endpoint), {}, connect)).toBeUndefined()
    await stop
    expect(connect).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.stopDuringConnect), async () => {
    const starting = createGate()
    const closing = createGate()
    const session = createConnection()
    session.close.mockReturnValueOnce(closing.promise)
    const connect = vi.fn<Connect>().mockImplementation(async (_id, publish) => {
      await starting.promise
      publish()
      return session
    })
    const request = new Request(endpoint)
    const initial = registry.initialize(request, {}, connect)
    await nextTurn()
    expect(connect).toHaveBeenCalledOnce()
    const stopped = vi.fn()
    const stop = registry.close()
    const observed = stop.then(stopped)
    expect(registry.close()).toBe(stop)
    try {
      starting.release()
      expect(await initial).toBeUndefined()
      expect(session.fetch).not.toHaveBeenCalled()
      const call = connect.mock.calls[0]
      assert.isDefined(call)
      expect(await registry.dispatch(call[0], request, {})).toBeUndefined()
      expect(session.close).toHaveBeenCalledOnce()
      expect(stopped).not.toHaveBeenCalled()
    } finally {
      closing.release()
    }
    await observed
    expect(stopped).toHaveBeenCalledOnce()
  })
})

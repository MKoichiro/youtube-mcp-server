import {
  McpServer,
  Server,
  WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/server'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import { connectLegacyHttpSession } from '#src/transport/connectLegacyHttpSession'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { connectLegacyHttpSessionSuite } from '#test/cases/integration/transport/connectLegacyHttpSession'

const cases = connectLegacyHttpSessionSuite.cases
const endpoint = 'http://localhost/mcp'
const version = '2025-11-25'
const identity = { name: 'test', version: '1.0.0' }
const sessionId = 'test-session'
const initializeId = 0
const headers = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
}
const sessionHeaders = { ...headers, 'mcp-session-id': sessionId, 'mcp-protocol-version': version }

/**
 * @param signal - Optional client disconnect signal.
 * @returns A legacy initialization request with a JSON-RPC ID of zero.
 */
const createInitialize = (signal?: AbortSignal) =>
  new Request(endpoint, {
    method: 'POST',
    headers,
    ...(signal && { signal }),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: initializeId,
      method: 'initialize',
      params: { protocolVersion: version, capabilities: {}, clientInfo: identity },
    }),
  })

/** @returns A reserved session with observable registry callbacks. */
const createOptions = () => ({
  sessionId,
  initializeId,
  maxRequestBodySize: 4096,
  publish: vi.fn(),
  retire: vi.fn(),
})

/**
 * @param response - Completed SDK response containing one JSON-RPC message.
 * @returns The message from its server-sent event.
 */
const readMessage = async (response: Response): Promise<unknown> => {
  expect(response.headers.get('content-type')).toContain('text/event-stream')
  const event = (await response.text()).split('\n').find((line) => line.startsWith('data: '))
  assert.isDefined(event)
  return JSON.parse(event.slice('data: '.length))
}

/** @returns A promise and a function that releases it for deterministic send ordering. */
const createGate = () => {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

describe('connectLegacyHttpSession', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it(caseTitle(cases.lifetime), async () => {
    const request = createInitialize()
    const server = new McpServer(identity)
    const factory = vi.fn(() => server)
    const authInfo = { token: 'test-token', clientId: 'test-client', scopes: [] }
    const options = { ...createOptions(), authInfo }
    const session = await connectLegacyHttpSession(factory, request, options)
    try {
      expect(factory).toHaveBeenCalledExactlyOnceWith({
        era: 'legacy',
        requestInfo: request,
        authInfo,
      })
      expect(options.publish).not.toHaveBeenCalled()
      const initialized = await session.fetch(request)
      expect(initialized.status).toBe(200)
      expect(initialized.headers.get('mcp-session-id')).toBe(sessionId)
      expect(await readMessage(initialized)).toMatchObject({
        id: initializeId,
        result: { protocolVersion: version },
      })
      expect(options.publish).toHaveBeenCalledOnce()

      const ping = await session.fetch(
        new Request(endpoint, {
          method: 'POST',
          headers: sessionHeaders,
          body: JSON.stringify({ jsonrpc: '2.0', id: initializeId, method: 'ping' }),
        }),
      )
      expect(await readMessage(ping)).toMatchObject({ id: initializeId, result: {} })
      expect(options.publish).toHaveBeenCalledOnce()

      const invalid = await session.fetch(
        new Request(endpoint, {
          method: 'DELETE',
          headers: { ...sessionHeaders, 'mcp-protocol-version': 'unsupported' },
        }),
      )
      expect(invalid.status).toBe(400)
      expect(options.retire).not.toHaveBeenCalled()
      const deleted = await session.fetch(
        new Request(endpoint, { method: 'DELETE', headers: sessionHeaders }),
      )
      expect(deleted.status).toBe(200)
      expect(options.retire).toHaveBeenCalled()
      expect(server.server.transport).toBeUndefined()
    } finally {
      await session.close()
    }
  })

  it(caseTitle(cases.initializeError), async () => {
    const server = new Server(identity)
    server.setRequestHandler('initialize', () => {
      throw new Error('test initialization failure')
    })
    const options = createOptions()
    const request = createInitialize()
    const session = await connectLegacyHttpSession(() => server, request, options)
    try {
      const response = await session.fetch(request)
      expect(response.status).toBe(200)
      expect(response.headers.get('mcp-session-id')).toBe(sessionId)
      expect(await readMessage(response)).toMatchObject({
        id: initializeId,
        error: { message: 'test initialization failure' },
      })
      expect(options.publish).not.toHaveBeenCalled()
      expect(options.retire).not.toHaveBeenCalled()
    } finally {
      await session.close()
    }
  })

  it(caseTitle(cases.disconnect), async () => {
    const entered = createGate()
    const delivery = createGate()
    const prototype = WebStandardStreamableHTTPServerTransport.prototype
    const send = vi.spyOn(prototype, 'send')
    send.mockImplementationOnce(async function (this: typeof prototype, message, sendOptions) {
      entered.release()
      await delivery.promise
      send.mockRestore()
      await prototype.send.call(this, message, sendOptions)
    })
    const controller = new AbortController()
    const request = createInitialize(controller.signal)
    const options = createOptions()
    const session = await connectLegacyHttpSession(() => new McpServer(identity), request, options)
    try {
      const response = session.fetch(request)
      await entered.promise
      expect(options.publish).not.toHaveBeenCalled()
      controller.abort()
      delivery.release()
      expect(await readMessage(await response)).toMatchObject({ id: initializeId, result: {} })
      expect(options.publish).not.toHaveBeenCalled()
    } finally {
      delivery.release()
      await session.close()
    }
  })

  it(caseTitle(cases.sendFailure), async () => {
    const server = new Server(identity)
    const options = createOptions()
    const session = await connectLegacyHttpSession(() => server, createInitialize(), options)
    try {
      const transport = server.transport
      assert.isDefined(transport)
      await expect(transport.send({ jsonrpc: '2.0', id: 1, result: {} })).rejects.toThrow(
        'request ID: 1',
      )
      expect(options.retire).not.toHaveBeenCalled()
      await expect(
        transport.send({ jsonrpc: '2.0', id: initializeId, result: {} }),
      ).rejects.toThrow('request ID: 0')
      expect(options.retire).toHaveBeenCalledOnce()
      expect(options.publish).not.toHaveBeenCalled()
    } finally {
      await session.close()
    }
  })

  it(caseTitle(cases.alreadyConnected), async () => {
    const server = new McpServer(identity)
    const original = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => 'original',
    })
    await server.connect(original)
    const close = vi.spyOn(server, 'close')
    try {
      await expect(
        connectLegacyHttpSession(() => server, createInitialize(), createOptions()),
      ).rejects.toThrow('already connected')
      expect(close).not.toHaveBeenCalled()
      expect(server.server.transport).toBe(original)
    } finally {
      await server.close()
    }
  })

  it.each(caseRows(cases.connectFailure, { cleaned: false, cleanupFailed: true }))(
    '$name',
    async ({ data: failCleanup }) => {
      const server = new Server(identity)
      const startError = new Error('transport start failed')
      const closeError = new Error('transport cleanup failed')
      vi.spyOn(WebStandardStreamableHTTPServerTransport.prototype, 'start').mockRejectedValueOnce(
        startError,
      )
      const realClose = server.close.bind(server)
      const close = vi.spyOn(server, 'close')
      if (failCleanup) {
        close.mockImplementationOnce(async () => {
          await realClose()
          throw closeError
        })
      }
      const connecting = connectLegacyHttpSession(() => server, createInitialize(), createOptions())
      if (failCleanup) {
        await expect(connecting).rejects.toBeInstanceOf(AggregateError)
        await expect(connecting).rejects.toMatchObject({
          errors: [startError, closeError],
          cause: startError,
        })
      } else {
        await expect(connecting).rejects.toBe(startError)
      }
      expect(close).toHaveBeenCalledOnce()
      expect(server.transport).toBeUndefined()
    },
  )
})
